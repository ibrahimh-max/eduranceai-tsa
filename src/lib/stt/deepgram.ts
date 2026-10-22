// Deepgram pre-recorded transcription over its REST API (no SDK):
//   POST https://api.deepgram.com/v1/listen   Authorization: Token <key>
// with the raw audio as the body. Server-side only; the key never leaves it.
//
// Facts this relies on (Deepgram docs): `keywords=term:intensifier` (up to
// 100) boosts on Nova-2 and older and is NOT supported on Nova-3; `keyterm`
// (plain terms, the parameter repeated per term, no weights) is Nova-3 only.
// smart_format, punctuate and numerals default to false and are sent as
// false anyway. `endpointing` and `utterance_end_ms` are streaming-only and
// are not sent. `mip_opt_out=true` opts the request out of the Model
// Improvement Program (check the pricing impact; docs/STT_RELIABILITY.md).
// Deepgram returns no no_speech_prob / avg_logprob, so the Whisper-only
// guard is never applied to its results.

import { LETTER_SPOKEN_FORMS } from "@/data/speech/spokenForms";
import {
  MAX_PROVIDER_TRANSCRIPT,
  beforeDeadline,
  rateLimitHeaders,
  safeProviderMessage,
  type ReadingTranscriptionResult,
  type RetryLimits,
  type TranscriptionDiagnostics,
} from "./common";
import type { DeepgramSettings } from "./settings";

export const DEEPGRAM_LISTEN_URL = "https://api.deepgram.com/v1/listen";

/**
 * Boost terms: the SPOKEN FORMS of letter names, never bare single letters
 * (a lone "b" boosted at weight 2 would pull in any short sound) and never a
 * common word or filler that a recognizer invents on silence ("you", "oh",
 * "be", "are", "sea", "tea"): boosting those would raise false accepts.
 * Every term is one letter's own spoken form (tests/stt-deepgram.test.ts).
 * "double u" has two words, so it is a Nova-3 keyterm only.
 */
export const DEEPGRAM_BOOST_TERMS: readonly string[] = [
  "ay",
  "bee",
  "see",
  "dee",
  "ee",
  "eff",
  "gee",
  "aitch",
  "haitch",
  "eye",
  "jay",
  "kay",
  "el",
  "em",
  "en",
  "pee",
  "cue",
  "ar",
  "ess",
  "tee",
  "vee",
  "double u",
  "ex",
  "why",
  "zed",
  "zee",
];

/** The letter a boost term belongs to (for the tests and the docs). */
export function boostTermLetter(term: string): string | null {
  for (const [letter, forms] of Object.entries(LETTER_SPOKEN_FORMS)) if (forms.includes(term)) return letter;
  return null;
}

const isNova3 = (model: string) => model.startsWith("nova-3");

/** What a request boosts: keywords (nova-2 and older) or keyterm (nova-3),
 *  for letter items only, and only when boosting is on. */
export function boostFor(
  settings: DeepgramSettings,
  itemKind: string | undefined,
): { param: "keywords" | "keyterm"; terms: string[] } | null {
  if (!settings.boosting || itemKind !== "letter") return null;
  if (isNova3(settings.model)) return { param: "keyterm", terms: [...DEEPGRAM_BOOST_TERMS] };
  // keywords are single words.
  return { param: "keywords", terms: DEEPGRAM_BOOST_TERMS.filter((t) => !t.includes(" ")) };
}

/** The full request URL. Built by hand so every value is encoded the same
 *  way (a space is %20) and nothing but these parameters is ever sent. */
export function deepgramUrl(settings: DeepgramSettings, itemKind: string | undefined): string {
  const q = [
    `model=${encodeURIComponent(settings.model)}`,
    `language=${encodeURIComponent(settings.language)}`,
    "smart_format=false",
    "punctuate=false",
    "numerals=false",
    `mip_opt_out=${settings.mipOptOut ? "true" : "false"}`,
  ];
  const boost = boostFor(settings, itemKind);
  if (boost?.param === "keywords") {
    for (const t of boost.terms.slice(0, 100)) q.push(`keywords=${encodeURIComponent(`${t}:${settings.keywordWeight}`)}`);
  } else if (boost?.param === "keyterm") {
    for (const t of boost.terms.slice(0, 100)) q.push(`keyterm=${encodeURIComponent(t)}`);
  }
  return `${DEEPGRAM_LISTEN_URL}?${q.join("&")}`;
}

interface DeepgramWord {
  word?: unknown;
  confidence?: unknown;
}

/** transcript, confidence and per-word confidence from a /v1/listen body.
 *  Tolerant of any shape: anything unexpected gives an empty transcript. */
export function parseDeepgram(json: unknown): {
  transcript: string;
  confidence: number | null;
  wordConfidences: number[] | null;
} {
  const alt = (json as { results?: { channels?: { alternatives?: unknown[] }[] } })?.results?.channels?.[0]
    ?.alternatives?.[0] as { transcript?: unknown; confidence?: unknown; words?: unknown } | undefined;
  const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  const round = (n: number) => Math.round(n * 1000) / 1000;
  const words = Array.isArray(alt?.words) ? (alt!.words as DeepgramWord[]) : null;
  return {
    transcript: typeof alt?.transcript === "string" ? alt.transcript.trim() : "",
    confidence: finite(alt?.confidence) ? round(alt.confidence) : null,
    wordConfidences: words ? words.map((w) => w?.confidence).filter(finite).map(round) : null,
  };
}

/** D4: the first alternative's text exactly as Deepgram returned it
 *  (untrimmed), or null when the reply has none. */
export function deepgramRawTranscript(json: unknown): string | null {
  const t = (json as { results?: { channels?: { alternatives?: { transcript?: unknown }[] }[] } })?.results?.channels?.[0]
    ?.alternatives?.[0]?.transcript;
  return typeof t === "string" ? t : null;
}

/**
 * One Deepgram transcription with the shared retry rules: retry once, inside
 * `limits`, only for a timeout, a dropped connection, a 5xx or a 429 (Retry-
 * After honoured up to the cap). Never for 401/402/403 or any other 4xx.
 * Never logs; the caller writes the one log line per attempt.
 */
export async function transcribeWithDeepgram(args: {
  audio: Uint8Array;
  contentType: string;
  key: string;
  settings: DeepgramSettings;
  itemKind?: string;
  limits: RetryLimits;
  diagnostics: TranscriptionDiagnostics;
  fetchImpl?: typeof fetch;
}): Promise<ReadingTranscriptionResult> {
  const { audio, key, settings, limits } = args;
  const doFetch = args.fetchImpl ?? globalThis.fetch;
  const boost = boostFor(settings, args.itemKind);
  let diagnostics: TranscriptionDiagnostics = {
    ...args.diagnostics,
    provider: "deepgram",
    model: settings.model,
    language: settings.language,
    boosting: boost !== null,
    boostTermCount: boost ? Math.min(boost.terms.length, 100) : 0,
  };
  const url = deepgramUrl(settings, args.itemKind);
  // D4: the exact query string and Content-Type (the key is only in the header).
  diagnostics = { ...diagnostics, providerQuery: url.slice(url.indexOf("?") + 1), contentTypeSent: args.contentType };
  const startedAt = Date.now();
  const deadline = startedAt + limits.totalBudgetMs;
  try {
    let res: Response | null = null;
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const remaining = deadline - Date.now();
      if (attempt > 0 && remaining < limits.minAttemptMs) break;
      const timeoutMs = attempt === 0 ? Math.min(limits.firstAttemptMs, remaining) : remaining;
      diagnostics = { ...diagnostics, retryCount: attempt };
      res = null;
      lastError = null;
      const attemptStartedAt = Date.now();
      try {
        res = await doFetch(url, {
          method: "POST",
          headers: { Authorization: `Token ${key}`, "Content-Type": args.contentType },
          body: audio as unknown as BodyInit,
          signal: AbortSignal.timeout(Math.max(1, timeoutMs)),
        });
      } catch (error) {
        lastError = error;
      }
      diagnostics = { ...diagnostics, attemptMs: [...diagnostics.attemptMs, Date.now() - attemptStartedAt] };
      const retryable = res ? res.status === 429 || res.status >= 500 : lastError instanceof Error;
      if (!retryable || attempt === 1) break;
      const retryAfter = res?.status === 429 ? Number(res.headers.get("retry-after")) * 1000 : NaN;
      const backoff = Number.isFinite(retryAfter)
        ? Math.min(Math.max(retryAfter, limits.backoffMs), limits.maxRateLimitBackoffMs)
        : limits.backoffMs;
      if (deadline - Date.now() - backoff < limits.minAttemptMs) break;
      await new Promise((r) => setTimeout(r, backoff));
    }
    diagnostics = {
      ...diagnostics,
      providerStatus: res?.status ?? null,
      providerLatencyMs: Date.now() - startedAt,
      rateLimit: res ? rateLimitHeaders(res.headers) : null,
    };
    if (!res) throw lastError ?? new Error("request_failed");

    if (!res.ok) {
      // 401 bad key, 402 out of credit, 403 key without permission: all
      // technical (provider_rejected) and visible in telemetry.
      let providerError: string | null = `http_${res.status}`;
      let providerErrorMessage: string | null = null;
      try {
        const body = (await beforeDeadline(res.json(), deadline)) as { err_code?: unknown; err_msg?: unknown };
        if (typeof body?.err_code === "string" && body.err_code.length < 80) providerError = body.err_code;
        providerErrorMessage = safeProviderMessage(body?.err_msg, [key]);
      } catch {
        /* keep the status-only reason */
      }
      return {
        transcript: null,
        errorCategory: "upstream_rejected",
        diagnostics: { ...diagnostics, providerError, providerErrorMessage },
      };
    }

    const body = await beforeDeadline(res.json(), deadline);
    const parsed = parseDeepgram(body);
    const raw = deepgramRawTranscript(body);
    diagnostics = {
      ...diagnostics,
      confidence: parsed.confidence,
      wordConfidences: parsed.wordConfidences,
      providerTranscript: raw === null ? null : raw.slice(0, MAX_PROVIDER_TRANSCRIPT),
    };
    if (!parsed.transcript) return { transcript: null, errorCategory: "empty_transcript", diagnostics };
    return { transcript: parsed.transcript, errorCategory: null, diagnostics };
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "";
    const timedOut = errorName === "TimeoutError" || errorName === "AbortError";
    return {
      transcript: null,
      errorCategory: timedOut ? "timeout" : "request_failed",
      diagnostics: { ...diagnostics, providerLatencyMs: Date.now() - startedAt, providerError: errorName || "unknown_error" },
    };
  }
}
