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
        new Blob([binary], { type: data.mimeType }),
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
