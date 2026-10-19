// Speech transcription for Reading and Math (Number Recognition &
// Counting) — both domains reuse this single server function via
// useVoiceTutor().transcribe(), per modules/voiceTutor/'s design (it takes
// a transcribe function as a parameter rather than owning one, so any
// domain can plug in its own vendor call without Voice Tutor changing).
// Kept under its original "readingSpeech" name/export deliberately: this
// is a createServerFn, and relocating or renaming one risks changing its
// RPC identity for no benefit — see docs/VOICE_TUTOR_SYSTEM.md.
//
// Provider: Groq's hosted Whisper (whisper-large-v3-turbo), swapped in
// from Sarvam 2026-09-21. This is a provider swap only — the neutral-
// failure contract is unchanged: missing configuration, silence, network
// errors, and timeouts all return { transcript: null, errorCategory }.
// The UI must offer retry or explicit unmeasured progression; only a
// usable measured transcript can celebrate.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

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
});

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
    | null;
}

/** What the server saw and what the provider said. No secrets, no audio. */
export interface TranscriptionDiagnostics {
  /** HTTP status Groq answered with, or null if no response was received. */
  providerStatus: number | null;
  /** Server-measured time spent waiting for the provider. */
  providerLatencyMs: number | null;
  /** Size of the decoded audio the server received. */
  audioBytes: number;
  /** The mime type the client reported, and the file extension we sent. */
  mimeReceived: string;
  extensionSent: string;
  /** Short machine reason, e.g. a Groq error `type`/`code` when it rejected. */
  providerError: string | null;
  /** From Whisper's `verbose_json` segments. Diagnostics only: nothing decides
   *  on these. `noSpeechProb` is the HIGHEST per-segment probability that the
   *  segment contained no speech (high + a confident-looking transcript is the
   *  signature of Whisper hallucinating on silence or noise); `avgLogprob` is
   *  the LOWEST (least confident) segment's mean log-probability. Null when the
   *  provider returned no segments. */
  noSpeechProb: number | null;
  avgLogprob: number | null;
  segmentCount: number | null;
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
  const line = JSON.stringify({
    ok: category === null,
    category,
    httpStatus: diagnostics.providerStatus,
    transcriptLength,
    ...diagnostics,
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

export const transcribeReadingAttempt = createServerFn({ method: "POST" })
  .validator((data: unknown) => InputSchema.parse(data))
  .handler(({ data }) => runTranscription(data));

/** The handler body, as a plain function so it can be exercised without a
 *  Start request context. Exported for tests only. */
export async function runTranscription(
  data: z.infer<typeof InputSchema>,
): Promise<ReadingTranscriptionResult> {
  const extension = extensionFor(data.mimeType);
  const base: TranscriptionDiagnostics = {
    providerStatus: null,
    providerLatencyMs: null,
    audioBytes: 0,
    mimeReceived: data.mimeType,
    extensionSent: extension,
    providerError: null,
    noSpeechProb: null,
    avgLogprob: null,
    segmentCount: null,
  };
  const finish = (
    transcript: string | null,
    errorCategory: ReadingTranscriptionResult["errorCategory"],
    diagnostics: TranscriptionDiagnostics,
  ): ReadingTranscriptionResult => {
    logAttempt(errorCategory, diagnostics, transcript?.length ?? 0);
    return { transcript, errorCategory, diagnostics };
  };

  const key = process.env.GROQ_API_KEY;
  if (!key) return finish(null, "missing_configuration", base);

  let diagnostics = base;
  try {
    const binary = Buffer.from(data.audioBase64, "base64");
    diagnostics = { ...base, audioBytes: binary.byteLength };
    if (binary.byteLength === 0) return finish(null, "empty_audio", diagnostics);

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

    const startedAt = Date.now();
    const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
      signal: AbortSignal.timeout(12000),
    });
    diagnostics = {
      ...diagnostics,
      providerStatus: res.status,
      providerLatencyMs: Date.now() - startedAt,
    };

    if (!res.ok) {
      // Which kind of rejection (bad key / rate limit / bad format) is the
      // single most useful fact when this fails in production.
      let providerError: string | null = `http_${res.status}`;
      try {
        const body = (await res.json()) as { error?: { type?: unknown; code?: unknown } };
        const detail = body?.error?.code ?? body?.error?.type;
        if (typeof detail === "string" && detail.length < 80) providerError = detail;
      } catch {
        /* keep the status-only reason */
      }
      return finish(null, "upstream_rejected", { ...diagnostics, providerError });
    }

    const json = (await res.json()) as { text?: unknown; segments?: unknown };
    const transcript = typeof json.text === "string" ? json.text.trim() : "";
    diagnostics = { ...diagnostics, ...summarizeSegments(json.segments) };
    return transcript
      ? finish(transcript, null, diagnostics)
      : finish(null, "empty_transcript", diagnostics);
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
