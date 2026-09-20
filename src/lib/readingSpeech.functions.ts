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
});

export interface ReadingTranscriptionResult {
  transcript: string | null;
  errorCategory:
    | "missing_configuration"
    | "empty_audio"
    | "upstream_rejected"
    | "empty_transcript"
    | "timeout"
    | "request_failed"
    | null;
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

export const transcribeReadingAttempt = createServerFn({ method: "POST" })
  .validator((data: unknown) => InputSchema.parse(data))
  .handler(async ({ data }): Promise<ReadingTranscriptionResult> => {
    const key = process.env.GROQ_API_KEY;
    if (!key) return { transcript: null, errorCategory: "missing_configuration" };

    try {
      const binary = Buffer.from(data.audioBase64, "base64");
      if (binary.byteLength === 0) return { transcript: null, errorCategory: "empty_audio" };

      const form = new FormData();
      form.append(
        "file",
        new Blob([binary], { type: baseContentType(data.mimeType) }),
        `attempt.${extensionFor(data.mimeType)}`,
      );
      form.append("model", "whisper-large-v3-turbo");
      form.append("response_format", "json");
      // Reading/Math content is English. Supplying the language avoids
      // unreliable auto-detection on very short, single-word clips.
      // Groq expects bare ISO-639-1 ("en"), unlike Sarvam's "en-IN".
      form.append("language", "en");

      const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}` },
        body: form,
        signal: AbortSignal.timeout(12000),
      });

      if (!res.ok) return { transcript: null, errorCategory: "upstream_rejected" };

      const json = (await res.json()) as { text?: unknown };
      const transcript = typeof json.text === "string" ? json.text.trim() : "";
      return transcript
        ? { transcript, errorCategory: null }
        : { transcript: null, errorCategory: "empty_transcript" };
    } catch (error) {
      // Network error, Groq outage, malformed response — all degrade the
      // same way. Nothing here is worth surfacing to the child.
      const errorName = error instanceof Error ? error.name : "";
      return {
        transcript: null,
        errorCategory:
          errorName === "TimeoutError" || errorName === "AbortError" ? "timeout" : "request_failed",
      };
    }
  });
