// Speech transcription for Reading and Math (Number Recognition &
// Counting) — both domains reuse this single server function via
// useVoiceTutor().transcribe(), per modules/voiceTutor/'s design (it takes
// a transcribe function as a parameter rather than owning one, so any
// domain can plug in its own vendor call without Voice Tutor changing).
// Kept under its original "readingSpeech" name/export deliberately: this
// is a createServerFn, and relocating or renaming one risks changing its
// RPC identity for no benefit — see docs/VOICE_TUTOR_SYSTEM.md.
//
// Providers (lib/stt): Deepgram (the default when DEEPGRAM_API_KEY is set)
// and Groq's hosted Whisper (whisper-large-v3-turbo; the default before,
// and the fallback). STT_PROVIDER selects one; docs/STT_RELIABILITY.md lists
// every setting. Whatever the provider, the neutral-failure contract is
// unchanged: missing configuration, silence, network errors, and timeouts
// all return { transcript: null, errorCategory }. The UI must offer retry
// or explicit unmeasured progression; only a usable measured transcript
// can celebrate.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { HEARD_THRESHOLDS } from "@/modules/voiceTutor/heardCheck";
import {
  STT_RETRY,
  beforeDeadline,
  isFallbackWorthy,
  MAX_PROVIDER_TRANSCRIPT,
  rateLimitHeaders,
  safeProviderMessage,
  type ReadingTranscriptionResult,
  type RetryLimits,
  type TranscriptionDiagnostics,
} from "./stt/common";
import { transcribeWithDeepgram } from "./stt/deepgram";
import {
  DEEPGRAM_OVERRIDE_MODELS,
  STT_PROVIDERS,
  applyOverride,
  readSttSettings,
  type SttProviderName,
  type SttSettings,
} from "./stt/settings";
import { padWav, wavPeakRms } from "./stt/wav";

export {
  STT_RETRY,
  rateLimitHeaders,
  safeProviderMessage,
  type ReadingTranscriptionResult,
  type RetryLimits,
  type TranscriptionDiagnostics,
};

const InputSchema = z.object({
  /** Base64-encoded audio, no data: URL prefix. */
  audioBase64: z.string().min(1),
  /** The MediaRecorder mimeType the clip was actually recorded with. */
  mimeType: z.string().default("audio/webm"),
  /** Whisper `prompt` for THIS attempt (modules/voiceTutor/sttHint.ts). Optional;
   *  length-capped and cleaned again by cleanHint before use. */
  hint: z.string().max(500).optional(),
  /** Whisper model; only these two are allowed. Default: turbo. */
  model: z.enum(["whisper-large-v3-turbo", "whisper-large-v3"]).optional(),
  /** Hallucination-guard thresholds for experiments (the sweep); defaults
   *  are STT_GUARD. Bounded so a client cannot disable or invert it. */
  guard: z
    .object({
      maxNoSpeechProb: z.number().min(0.05).max(1),
      minAvgLogprob: z.number().min(-5).max(-0.05),
    })
    .optional(),
  /** What kind of item is answered ("letter", "number", "word", ...). Only
   *  "letter" turns on Deepgram's letter-name boosting. */
  itemKind: z.string().max(32).optional().catch(undefined),
  /** The recorder's raw loudest-frame level (0..1), before any gain: decides
   *  whether an empty transcript came from a clearly audible clip. Both are
   *  dropped (never a failed request) when malformed. */
  signalPeakRms: z.number().min(0).max(1).optional().catch(undefined),
  /** Diagnostics only: provider / Deepgram model / boosting for THIS request.
   *  Ignored unless the server has STT_ALLOW_OVERRIDE=true. */
  override: z
    .object({
      provider: z.enum(STT_PROVIDERS as unknown as [SttProviderName, ...SttProviderName[]]).optional(),
      model: z.enum(DEEPGRAM_OVERRIDE_MODELS).optional(),
      boosting: z.boolean().optional(),
    })
    .optional()
    .catch(undefined),
});

/** The server-side hallucination guard. A result whose highest per-segment
 *  no_speech_prob is ABOVE maxNoSpeechProb, or whose lowest avg_logprob is
 *  BELOW minAvgLogprob, is treated as "not heard" (never a technical failure,
 *  never a wrong answer). An extra guard only: it does NOT catch confident
 *  echoes of a prompt (no_speech 0.00, logprob -0.3 were seen on preview);
 *  those are caught by shape in voiceTutor/heardCheck.detectEcho. */
export const STT_GUARD = { maxNoSpeechProb: 0.6, minAvgLogprob: -1.2 } as const;

/** Longest prompt we forward (Whisper allows ~224 tokens; ours are a line). */
const MAX_HINT_CHARS = 120;

/** Control characters out, whitespace collapsed, length capped. The hint is
 *  client-supplied text going into a third-party request, so it is treated
 *  as untrusted. Returns undefined when nothing usable is left. */
export function cleanHint(hint: string | undefined): string | undefined {
  if (typeof hint !== "string") return undefined;
  const clean = hint
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_HINT_CHARS);
  return clean || undefined;
}

// Groq's Whisper endpoint validates the audio FORMAT by the multipart
// file part's FILENAME EXTENSION, not its Content-Type header — a
// different failure mode than Sarvam's exact-Content-Type matching (see
// the MIME bug this project already hit once with Sarvam). Confirmed
// against Groq's own docs and reported issues: an unrecognized or missing
// filename extension is rejected with `unsupported_audio_format`/
// `invalid_request_error` even when the Content-Type header is fine, and
// conversely a correct extension is accepted regardless of the header's
// exact string. Accepted extensions: flac, mp3, mp4, mpeg, mpga, m4a,
// ogg, opus, wav, webm — MediaRecorder's actual outputs (webm, mp4/m4a)
// are all covered, so extensionFor()'s existing mapping (unchanged from
// the Sarvam version) is already correct for Groq; no upload-content-type
// allow-list/fallback dance is needed here the way Sarvam required.
function extensionFor(mimeType: string): string {
  if (mimeType.includes("wav")) return "wav";
  if (mimeType.includes("ogg")) return "ogg";
  if (mimeType.includes("mp4") || mimeType.includes("m4a")) return "m4a";
  if (mimeType.includes("mpeg") || mimeType.includes("mp3")) return "mp3";
  return "webm";
}

/** Strips the `;codecs=...` parameter for a clean Content-Type header on
 *  the multipart part. Groq doesn't key format detection off this (see
 *  extensionFor's comment above), but a bare base type is still the
 *  correct thing to send. */
function baseContentType(mimeType: string): string {
  return mimeType.split(";")[0].trim().toLowerCase() || "audio/webm";
}

/** One structured line per attempt in the server logs (Vercel Logs). Carries
 *  the failure category, the provider's HTTP status and provider facts — never
 *  the key, the audio or the transcript text. Every failure goes to
 *  `console.error` under its own tag so it can be filtered on its own; a
 *  success is `console.log`. */
function logAttempt(
  category: ReadingTranscriptionResult["errorCategory"],
  diagnostics: TranscriptionDiagnostics,
  transcriptLength: number,
) {
  // The guarded transcript is words the child (or the room) produced: it is
  // returned to the client for telemetry but never written to the log.
  // providerTranscript is the same kind of text (D4): never logged either.
  const { guardedTranscript, providerTranscript, ...loggable } = diagnostics;
  const line = JSON.stringify({
    ok: category === null,
    category,
    httpStatus: diagnostics.providerStatus,
    transcriptLength: transcriptLength || guardedTranscript?.length || 0,
    ...loggable,
    at: new Date().toISOString(),
  });
  if (category === null) console.log("[voice-stt]", line);
  else console.error("[voice-stt-failure]", line);
}

type VerboseSegment = { no_speech_prob?: unknown; avg_logprob?: unknown };

/** Pulls the confidence signals out of a `verbose_json` body. Tolerant of any
 *  shape: anything unexpected yields nulls, never a throw. */
function summarizeSegments(segments: unknown): {
  noSpeechProb: number | null;
  avgLogprob: number | null;
  segmentCount: number | null;
} {
  if (!Array.isArray(segments)) return { noSpeechProb: null, avgLogprob: null, segmentCount: null };
  const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  const probs = (segments as VerboseSegment[]).map((x) => x?.no_speech_prob).filter(finite);
  const logprobs = (segments as VerboseSegment[]).map((x) => x?.avg_logprob).filter(finite);
  const round = (n: number) => Math.round(n * 10000) / 10000;
  return {
    noSpeechProb: probs.length ? round(Math.max(...probs)) : null,
    avgLogprob: logprobs.length ? round(Math.min(...logprobs)) : null,
    segmentCount: segments.length,
  };
}

/** The server function's input validation (exported for tests). */
export function parseTranscriptionInput(data: unknown) {
  return InputSchema.parse(data);
}

export const transcribeReadingAttempt = createServerFn({ method: "POST" })
  .validator((data: unknown) => parseTranscriptionInput(data))
  .handler(({ data }) => runTranscription(data));

type TranscriptionInput = z.infer<typeof InputSchema>;

function keyFor(provider: SttProviderName): string | undefined {
  const key = provider === "groq" ? process.env.GROQ_API_KEY : process.env.DEEPGRAM_API_KEY;
  return key && key.trim() ? key.trim() : undefined;
}

/** A clearly audible clip: the client's raw level when it sent one (the WAV
 *  may carry gain), else the WAV's own loudest frame. */
function strongSignal(data: TranscriptionInput, binary: Buffer<ArrayBuffer>): { peak: number | null; strong: boolean } {
  const peak = typeof data.signalPeakRms === "number" ? data.signalPeakRms : wavPeakRms(binary);
  return { peak, strong: peak !== null && peak >= HEARD_THRESHOLDS.weakPeakRms };
}

/** One provider call (no logging). */
async function callProvider(
  provider: SttProviderName,
  settings: SttSettings,
  data: TranscriptionInput,
  limits: RetryLimits,
  key: string,
  binary: Buffer<ArrayBuffer>,
  base: TranscriptionDiagnostics,
): Promise<ReadingTranscriptionResult> {
  if (provider === "groq") {
    return transcribeWithGroq(data, limits, key, binary, { ...base, provider: "groq", model: data.model ?? "whisper-large-v3-turbo" });
  }
  return transcribeWithDeepgram({
    audio: binary,
    contentType: baseContentType(data.mimeType),
    key,
    settings: settings.deepgram,
    itemKind: data.itemKind,
    limits,
    diagnostics: { ...base, provider: "deepgram" },
  });
}

/** Share of the budget kept for the fallback provider when one exists (3 s
 *  of 8 s), so a primary timeout can still fall back inside the client's
 *  limit (STT_CLIENT_TIMEOUT_MS). */
const FALLBACK_SHARE = 0.375;
/** Silence added on each side for the padded retry. */
const PAD_MS = 400;

const withBudget = (limits: RetryLimits, totalMs: number): RetryLimits => ({
  ...limits,
  totalBudgetMs: totalMs,
  firstAttemptMs: Math.min(limits.firstAttemptMs, totalMs),
});

/** The handler body, as a plain function so it can be exercised without a
 *  Start request context. Exported for tests only. */
export async function runTranscription(
  data: TranscriptionInput,
  limits: RetryLimits = STT_RETRY,
): Promise<ReadingTranscriptionResult> {
  const serverStartedAt = Date.now();
  const deadline = serverStartedAt + limits.totalBudgetMs;
  const { settings, applied } = applyOverride(readSttSettings(process.env), data.override);
  const provider = settings.provider;
  const base: TranscriptionDiagnostics = {
    providerStatus: null,
    providerLatencyMs: null,
    audioBytes: 0,
    mimeReceived: data.mimeType,
    extensionSent: extensionFor(data.mimeType),
    providerError: null,
    noSpeechProb: null,
    avgLogprob: null,
    segmentCount: null,
    retryCount: 0,
    guardedTranscript: null,
    model: provider === "groq" ? (data.model ?? "whisper-large-v3-turbo") : settings.deepgram.model,
    providerErrorMessage: null,
    rateLimit: null,
    attemptMs: [],
    serverTotalMs: null,
    provider,
    language: null,
    boosting: null,
    boostTermCount: null,
    confidence: null,
    wordConfidences: null,
    signalPeakRms: null,
    emptyOnStrongSignal: false,
    fallbackUsed: false,
    fallbackFrom: null,
    overrideRequested: data.override !== undefined,
    overrideApplied: applied,
    paddedRetry: null,
    experimentalAliases: settings.experimentalAliases,
    providerQuery: null,
    contentTypeSent: null,
    providerTranscript: null,
    sameLetterRepeats: settings.sameLetterRepeats,
    lenientVowelRetry: settings.lenientVowelRetry,
    confusionHints: settings.confusionHints,
    accentAliases: settings.accentAliases,
  };
  const finish = (result: ReadingTranscriptionResult): ReadingTranscriptionResult => {
    const done = { ...(result.diagnostics ?? base), serverTotalMs: Date.now() - serverStartedAt };
    logAttempt(result.errorCategory, done, result.transcript?.length ?? 0);
    return { ...result, diagnostics: done };
  };

  const key = keyFor(provider);
  const fallback = settings.fallback;
  if (!key && !fallback) {
    return finish({ transcript: null, errorCategory: "missing_configuration", diagnostics: base });
  }

  const binary = Buffer.from(data.audioBase64, "base64");
  const withAudio = { ...base, audioBytes: binary.byteLength };
  if (binary.byteLength === 0) return finish({ transcript: null, errorCategory: "empty_audio", diagnostics: withAudio });

  // The primary provider, leaving the fallback its share of the budget.
  const primaryBudget = fallback ? limits.totalBudgetMs - Math.round(limits.totalBudgetMs * FALLBACK_SHARE) : limits.totalBudgetMs;
  let result: ReadingTranscriptionResult = key
    ? await callProvider(provider, settings, data, withBudget(limits, primaryBudget), key, binary, withAudio)
    : { transcript: null, errorCategory: "missing_configuration", diagnostics: withAudio };

  // Still "not heard" for the child; counted so it can be seen.
  const signal = () => strongSignal(data, binary);
  const flagEmpty = (r: ReadingTranscriptionResult): ReadingTranscriptionResult => {
    if (r.errorCategory !== "empty_transcript" || !r.diagnostics) return r;
    const { peak, strong } = signal();
    return { ...r, diagnostics: { ...r.diagnostics, signalPeakRms: peak, emptyOnStrongSignal: strong } };
  };
  result = flagEmpty(result);

  // DEEPGRAM_RETRY_EMPTY_PADDED: an empty transcript from a clearly audible
  // clip is tried once more with ~400 ms of silence on each side.
  if (
    provider === "deepgram" &&
    key &&
    settings.deepgram.retryEmptyPadded &&
    result.diagnostics?.emptyOnStrongSignal
  ) {
    const padded = padWav(binary, PAD_MS);
    const remaining = deadline - Date.now();
    if (!padded || remaining < limits.minAttemptMs) {
      // Due, but not possible inside the budget (or not a WAV): not run.
      result = { ...result, diagnostics: { ...result.diagnostics, paddedRetry: "skipped" } };
    } else {
      const again = await callProvider(provider, settings, data, withBudget(limits, remaining), key, Buffer.from(padded), withAudio);
      const outcome = again.transcript ? "transcript" : again.errorCategory === "empty_transcript" ? "empty" : "failed";
      result =
        outcome === "transcript"
          ? { ...again, diagnostics: { ...again.diagnostics!, emptyOnStrongSignal: true, signalPeakRms: result.diagnostics.signalPeakRms, paddedRetry: outcome } }
          : { ...result, diagnostics: { ...result.diagnostics, paddedRetry: outcome } };
    }
  }

  // The fallback, once, and only after a technical failure (never for an
  // empty transcript, a guarded result or any answer, right or wrong).
  if (fallback && isFallbackWorthy(result)) {
    const fallbackKey = keyFor(fallback);
    const remaining = deadline - Date.now();
    if (fallbackKey && remaining >= limits.minAttemptMs) {
      const d = result.diagnostics;
      const from = `${provider}:${result.errorCategory}:${d?.providerStatus ?? "-"}`;
      const second = flagEmpty(
        await callProvider(fallback, settings, data, withBudget(limits, remaining), fallbackKey, binary, withAudio),
      );
      result = { ...second, diagnostics: { ...second.diagnostics!, fallbackUsed: true, fallbackFrom: from } };
    }
  }
  return finish(result);
}

/** Groq's hosted Whisper: the original provider, unchanged in behaviour (one
 *  retry inside the budget, the hallucination guard). Never logs; the caller
 *  writes the one log line per attempt. */
async function transcribeWithGroq(
  data: TranscriptionInput,
  limits: RetryLimits,
  key: string,
  binary: Buffer<ArrayBuffer>,
  base: TranscriptionDiagnostics,
): Promise<ReadingTranscriptionResult> {
  const extension = extensionFor(data.mimeType);
  const finish = (
    transcript: string | null,
    errorCategory: ReadingTranscriptionResult["errorCategory"],
    diagnostics: TranscriptionDiagnostics,
  ): ReadingTranscriptionResult => ({ transcript, errorCategory, diagnostics });

  let diagnostics: TranscriptionDiagnostics = { ...base, language: "en" };
  try {
    const form = new FormData();
    form.append(
      "file",
      new Blob([binary], { type: baseContentType(data.mimeType) }),
      `attempt.${extension}`,
    );
    form.append("model", data.model ?? "whisper-large-v3-turbo");
    // verbose_json is a superset of json (same `text`) and adds per-segment
    // no_speech_prob / avg_logprob. They are recorded, and used only to
    // recognise an invented filler as "not heard" (voiceTutor/heardCheck).
    form.append("response_format", "verbose_json");
    // Reading/Math content is English. Supplying the language avoids
    // unreliable auto-detection on very short, single-word clips.
    // Groq expects bare ISO-639-1 ("en"), unlike Sarvam's "en-IN".
    form.append("language", "en");
    // Deterministic decoding: no sampling, so a short clip cannot drift into a
    // made-up phrase at a higher temperature.
    form.append("temperature", "0");
    // This attempt's own hint (e.g. "A. B. C. The letter A."), if it has one.
    const hint = cleanHint(data.hint);
    if (hint) form.append("prompt", hint);
    // D4: what was asked (form fields; the key is in the Authorization header).
    diagnostics = {
      ...diagnostics,
      providerQuery: [
        `model=${data.model ?? "whisper-large-v3-turbo"}`,
        "response_format=verbose_json",
        "language=en",
        "temperature=0",
        // The prompt text itself is never logged (M2); only that one was sent.
        ...(hint ? [`prompt=<${hint.length} chars>`] : []),
      ].join("&"),
      contentTypeSent: `${baseContentType(data.mimeType)} (multipart file attempt.${extension})`,
    };

    const startedAt = Date.now();
    const deadline = startedAt + limits.totalBudgetMs;
    const guard = data.guard ?? STT_GUARD;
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
        res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}` },
          body: form,
          signal: AbortSignal.timeout(Math.max(1, timeoutMs)),
        });
      } catch (error) {
        lastError = error;
      }
      diagnostics = {
        ...diagnostics,
        attemptMs: [...diagnostics.attemptMs, Date.now() - attemptStartedAt],
      };
      // Retry once, only for what a retry can fix: a timeout, a dropped
      // connection, a 5xx or a 429. Never for a 4xx like a bad key or format.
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
      // Which kind of rejection (bad key / rate limit / bad format) is the
      // single most useful fact when this fails in production.
      let providerError: string | null = `http_${res.status}`;
      let providerErrorMessage: string | null = null;
      try {
        const body = (await beforeDeadline(res.json(), deadline)) as {
          error?: { type?: unknown; code?: unknown; message?: unknown };
        };
        const detail = body?.error?.code ?? body?.error?.type;
        if (typeof detail === "string" && detail.length < 80) providerError = detail;
        providerErrorMessage = safeProviderMessage(body?.error?.message);
      } catch {
        /* keep the status-only reason */
      }
      return finish(null, "upstream_rejected", {
        ...diagnostics,
        providerError,
        providerErrorMessage,
      });
    }

    // The body read is bounded by the same budget: a provider that sends
    // headers and then stalls cannot hold the attempt past it.
    const json = (await beforeDeadline(res.json(), deadline)) as {
      text?: unknown;
      segments?: unknown;
    };
    const transcript = typeof json.text === "string" ? json.text.trim() : "";
    diagnostics = {
      ...diagnostics,
      ...summarizeSegments(json.segments),
      providerTranscript: typeof json.text === "string" ? json.text.slice(0, MAX_PROVIDER_TRANSCRIPT) : null,
    };
    if (!transcript) return finish(null, "empty_transcript", diagnostics);
    // Hallucination guard: Whisper doubts there was speech, or doubts its own
    // words. "Not heard" -- the child is asked again, nothing is scored.
    const { noSpeechProb, avgLogprob } = diagnostics;
    if (
      (noSpeechProb !== null && noSpeechProb > guard.maxNoSpeechProb) ||
      (avgLogprob !== null && avgLogprob < guard.minAvgLogprob)
    ) {
      return finish(null, "no_speech_guard", {
        ...diagnostics,
        guardedTranscript: transcript.slice(0, 120),
      });
    }
    return finish(transcript, null, diagnostics);
  } catch (error) {
    // Network error, Groq outage, malformed response — all degrade the
    // same way. Nothing here is worth surfacing to the child.
    const errorName = error instanceof Error ? error.name : "";
    const timedOut = errorName === "TimeoutError" || errorName === "AbortError";
    return finish(null, timedOut ? "timeout" : "request_failed", {
      ...diagnostics,
      providerError: errorName || "unknown_error",
    });
  }
}
