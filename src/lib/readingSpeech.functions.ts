// Reading speech transcription. Missing configuration, silence, network errors
// and timeouts return null. The UI must offer retry or explicit unmeasured
// progression; only usable measured transcripts can celebrate pronunciation.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const InputSchema = z.object({
  /** Base64-encoded audio, no data: URL prefix. */
  audioBase64: z.string().min(1),
  /** The MediaRecorder mimeType the clip was actually recorded with —
   *  used only to pick a sane filename extension for the multipart upload
   *  and to pass through as the Blob's content type; Sarvam infers format
   *  from the file itself. */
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

function extensionFor(mimeType: string): string {
  if (mimeType.includes("wav")) return "wav";
  if (mimeType.includes("ogg")) return "ogg";
  if (mimeType.includes("mp4") || mimeType.includes("m4a")) return "m4a";
  if (mimeType.includes("mpeg") || mimeType.includes("mp3")) return "mp3";
  return "webm";
}

/** Content types Sarvam accepts, verbatim from its own 400 response. It matches
 *  the upload's content type against this list by exact string, so the
 *  `;codecs=...` parameter MediaRecorder always appends — Chromium reports
 *  "audio/mp4;codecs=opus" — is rejected outright even though the bare
 *  "audio/mp4" is allowed and the bytes decode fine. */
const SARVAM_ACCEPTED_CONTENT_TYPES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/mpeg3",
  "audio/x-mpeg-3",
  "audio/x-mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/pcm_s16le",
  "audio/l16",
  "audio/raw",
  "application/octet-stream",
  "audio/aac",
  "audio/x-aac",
  "audio/aiff",
  "audio/x-aiff",
  "audio/ogg",
  "audio/opus",
  "audio/flac",
  "audio/x-flac",
  "audio/mp4",
  "audio/x-m4a",
  "audio/amr",
  "audio/x-ms-wma",
  "audio/webm",
  "video/webm",
]);

/** Drops the codec parameter and falls back to the generic type — itself on
 *  Sarvam's list — for anything it would not recognise. Sarvam infers the real
 *  format from the file contents, so the generic type stays safe. */
function uploadContentType(mimeType: string): string {
  const base = mimeType.split(";")[0].trim().toLowerCase();
  return SARVAM_ACCEPTED_CONTENT_TYPES.has(base) ? base : "application/octet-stream";
}

export const transcribeReadingAttempt = createServerFn({ method: "POST" })
  .validator((data: unknown) => InputSchema.parse(data))
  .handler(async ({ data }): Promise<ReadingTranscriptionResult> => {
    const key = process.env.SARVAM_API_KEY;
    if (!key) return { transcript: null, errorCategory: "missing_configuration" };

    try {
      const binary = Buffer.from(data.audioBase64, "base64");
      if (binary.byteLength === 0) return { transcript: null, errorCategory: "empty_audio" };

      const form = new FormData();
      form.append(
        "file",
        new Blob([binary], { type: uploadContentType(data.mimeType) }),
        `attempt.${extensionFor(data.mimeType)}`,
      );
      form.append("model", "saaras:v3");
      form.append("mode", "transcribe");
      // Reading content is English. Supplying the language avoids unreliable
      // auto-detection on very short, single-letter clips.
      form.append("language_code", "en-IN");

      const res = await fetch("https://api.sarvam.ai/speech-to-text", {
        method: "POST",
        headers: { "api-subscription-key": key },
        body: form,
        signal: AbortSignal.timeout(12000),
      });

      if (!res.ok) return { transcript: null, errorCategory: "upstream_rejected" };

      const json = (await res.json()) as { transcript?: unknown };
      const transcript = typeof json.transcript === "string" ? json.transcript.trim() : "";
      return transcript
        ? { transcript, errorCategory: null }
        : { transcript: null, errorCategory: "empty_transcript" };
    } catch (error) {
      // Network error, Sarvam outage, malformed response — all degrade the
      // same way. Nothing here is worth surfacing to the child.
      const errorName = error instanceof Error ? error.name : "";
      return {
        transcript: null,
        errorCategory:
          errorName === "TimeoutError" || errorName === "AbortError" ? "timeout" : "request_failed",
      };
    }
  });
