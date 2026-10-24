// Shared by every speech-to-text provider (Groq, Deepgram): the result
// contract the client already understands, the retry budget, and the small
// helpers that keep secrets out of what is returned or logged.
// Re-exported from lib/readingSpeech.functions.ts, where they first lived.

import type { SttProviderName } from "./settings";

/** One automatic retry, all inside a total budget. */
export const STT_RETRY = {
  /** Everything (both attempts and the backoff) finishes within this. */
  totalBudgetMs: 8000,
  /** The first attempt gets at most this, leaving room for a retry. */
  firstAttemptMs: 5000,
  /** Do not start a retry with less time than this left. */
  minAttemptMs: 1000,
  backoffMs: 250,
  /** For 429: honour Retry-After, but never wait longer than this. */
  maxRateLimitBackoffMs: 1000,
} as const;

export type RetryLimits = { [K in keyof typeof STT_RETRY]: number };

export interface ReadingTranscriptionResult {
  transcript: string | null;
  /** Diagnostics only — never used for learning decisions. All optional so
   *  every existing caller and test double keeps working. */
  diagnostics?: TranscriptionDiagnostics;
  errorCategory:
    | "missing_configuration"
    | "empty_audio"
    | "upstream_rejected"
    | "empty_transcript"
    | "timeout"
    | "request_failed"
    /** The guard judged the result as not heard (see STT_GUARD). */
    | "no_speech_guard"
    | null;
}

/** What the server saw and what the provider said. No secrets, no audio. */
export interface TranscriptionDiagnostics {
  /** HTTP status the provider answered with, or null if no response was received. */
  providerStatus: number | null;
  /** Server-measured time spent waiting for the provider. */
  providerLatencyMs: number | null;
  /** Size of the decoded audio the server received. */
  audioBytes: number;
  /** The mime type the client reported, and the file extension we sent. */
  mimeReceived: string;
  extensionSent: string;
  /** Short machine reason, e.g. a Groq error `type`/`code` or a Deepgram
   *  `err_code` when it rejected. */
  providerError: string | null;
  /** From Whisper's `verbose_json` segments (Groq only; always null for
   *  Deepgram, which has no such signals). Diagnostics only: nothing decides
   *  on these. `noSpeechProb` is the HIGHEST per-segment probability that the
   *  segment contained no speech (high + a confident-looking transcript is the
   *  signature of Whisper hallucinating on silence or noise); `avgLogprob` is
   *  the LOWEST (least confident) segment's mean log-probability. Null when the
   *  provider returned no segments. */
  noSpeechProb: number | null;
  avgLogprob: number | null;
  segmentCount: number | null;
  /** Provider calls beyond the first (0 or 1). */
  retryCount: number;
  /** When the guard fired: what Whisper returned (for telemetry, never scored). */
  guardedTranscript: string | null;
  /** The model asked for (a Whisper model on Groq, e.g. nova-2 on Deepgram). */
  model: string;
  /** The provider's own error message when it rejected (key-shaped text redacted). */
  providerErrorMessage: string | null;
  /** The provider's rate-limit headers on the last response (x-ratelimit-*, retry-after). */
  rateLimit: Record<string, string> | null;
  /** How long each provider attempt took, in order. */
  attemptMs: number[];
  /** Time spent inside this server function, start to finish. The client's
   *  round trip minus this is network + platform (e.g. a cold start). */
  serverTotalMs: number | null;
  /** Which provider produced this result. */
  provider: SttProviderName;
  /** Deepgram: the language asked for (e.g. en-IN). Groq: "en". */
  language: string | null;
  /** Deepgram: keywords/keyterm boosting on this request. Groq: null. */
  boosting: boolean | null;
  /** Deepgram: how many boost terms were sent (0 when boosting is off). */
  boostTermCount: number | null;
  /** Deepgram: the transcript's confidence, and each word's. Diagnostics only:
   *  wrong answers came back at 0.73-0.99 in a live test, so nothing decides on it. */
  confidence: number | null;
  wordConfidences: number[] | null;
  /** The recording's loudest-frame level the decision below used (the
   *  client's raw level when it sent one, else measured from the WAV). */
  signalPeakRms: number | null;
  /** The provider returned no words although the clip was clearly audible.
   *  The child still sees "not heard"; this makes it countable. */
  emptyOnStrongSignal: boolean;
  /** The first provider failed technically and the fallback answered. */
  fallbackUsed: boolean;
  /** What failed first, e.g. "deepgram:upstream_rejected:401". */
  fallbackFrom: string | null;
  /** A diagnostics override was sent / was applied (STT_ALLOW_OVERRIDE). */
  overrideRequested: boolean;
  overrideApplied: boolean;
  /** DEEPGRAM_RETRY_EMPTY_PADDED: what the padded retry produced, or
   *  "skipped" when it was due but no time was left in the budget (or the
   *  clip was not a WAV it could pad). null = not due. */
  paddedRetry: "transcript" | "empty" | "failed" | "skipped" | null;
  /** STT_EXPERIMENTAL_ALIASES, passed to the client's scorer with every
   *  result so it can be switched in Vercel without a rebuild. */
  experimentalAliases: boolean;
  /** D4 (diagnostics): exactly what was asked of the provider - Deepgram's
   *  query string (the key travels in a header, never here) or Groq's form
   *  fields - and the Content-Type of the audio sent. */
  providerQuery: string | null;
  contentTypeSent: string | null;
  /** D4: the provider's own text, before any guard or scoring (capped at
   *  200 characters). Returned to the client for telemetry; never written
   *  to the server log. */
  providerTranscript: string | null;
  /** Scoring kill switches (STT_SAME_LETTER_REPEATS, STT_LENIENT_VOWEL_RETRY,
   *  STT_CONFUSION_HINTS), passed to the client's scorer with every result. */
  sameLetterRepeats: boolean;
  lenientVowelRetry: boolean;
  confusionHints: boolean;
  /** STT_ACCENT_ALIASES, for the client's scorer. */
  accentAliases: boolean;
}

/** Longest provider text kept in the diagnostics. */
export const MAX_PROVIDER_TRANSCRIPT = 200;

/** Rate-limit headers worth keeping (all small strings, none sensitive). */
export function rateLimitHeaders(headers: Headers): Record<string, string> | null {
  const out: Record<string, string> = {};
  headers.forEach((value, name) => {
    const n = name.toLowerCase();
    if (n.startsWith("x-ratelimit-") || n === "retry-after") out[n] = value.slice(0, 40);
  });
  return Object.keys(out).length ? out : null;
}

/** A provider error message, short and with anything key-shaped removed:
 *  Groq/OpenAI-style keys, JWTs, long hex strings (Deepgram keys are 40 hex
 *  characters), and the given secrets themselves. */
export function safeProviderMessage(message: unknown, secrets: readonly string[] = []): string | null {
  if (typeof message !== "string" || !message) return null;
  let out = message;
  for (const s of secrets) if (s && s.length >= 8) out = out.split(s).join("[redacted]");
  return out
    .replace(/\b(gsk_|sk-|sb_[a-z]+_)[\w-]+/gi, "[redacted]")
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[redacted]")
    .replace(/\b[0-9a-f]{32,}\b/gi, "[redacted]")
    .slice(0, 160);
}

/** Rejects with a TimeoutError once `deadline` (epoch ms) has passed. */
export function beforeDeadline<T>(promise: Promise<T>, deadline: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(Object.assign(new Error("budget exceeded"), { name: "TimeoutError" })),
        Math.max(0, deadline - Date.now()),
      );
    }),
  ]).finally(() => clearTimeout(timer));
}

/** Technical failures: our side or the provider could not produce an
 *  answer. These may use the fallback provider; an empty transcript, the
 *  hallucination guard or any transcript (right or wrong) never do. */
export function isFallbackWorthy(result: ReadingTranscriptionResult): boolean {
  const status = result.diagnostics?.providerStatus ?? null;
  switch (result.errorCategory) {
    case "timeout":
    case "request_failed":
    case "missing_configuration":
      return true;
    case "upstream_rejected":
      return status === 401 || status === 402 || status === 429 || (status !== null && status >= 500);
    default:
      return false;
  }
}
