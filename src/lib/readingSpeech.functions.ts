// Reading Practice — pronunciation check via Sarvam's speech-to-text API.
//
// This integration is an ENHANCEMENT LAYERED ON TOP, never a dependency —
// per the feature spec, a child must never be stuck on a letter because
// this API is unreachable or unconfigured. Every path through this
// handler resolves to `{ transcript: null }` rather than throwing:
// missing SARVAM_API_KEY, a network failure, a non-OK response, or a
// response shape that doesn't parse all degrade to the same "no usable
// transcript" result. The caller (the /reading route) treats that
// identically to "no API key configured" — replay the audio, celebrate,
// advance anyway. This deliberately does NOT follow doubt.functions.ts's
// hard-fail-on-missing-key pattern; it follows lesson.functions.ts's
// always-degrade-gracefully one, because unlike a doubt answer, there is
// no case where "show the child nothing" is an acceptable outcome here.
//
// API contract (docs.sarvam.ai/api/api-guides-tutorials/speech-to-text):
// POST https://api.sarvam.ai/speech-to-text, multipart/form-data with
// `file` + `model`, auth via `api-subscription-key` header, response
// `{ request_id, transcript, language_code }`. Synchronous endpoint caps
// audio at 30s — a single spoken letter/word is a couple of seconds, well
// under that.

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
    if (!key) return { transcript: null };

    try {
      const binary = Buffer.from(data.audioBase64, "base64");
      if (binary.byteLength === 0) return { transcript: null };

      const form = new FormData();
      form.append(
        "file",
        new Blob([binary], { type: data.mimeType }),
        `attempt.${extensionFor(data.mimeType)}`,
      );
      form.append("model", "saaras:v3");
      form.append("mode", "transcribe");

      const res = await fetch("https://api.sarvam.ai/speech-to-text", {
        method: "POST",
        headers: { "api-subscription-key": key },
        body: form,
      });

      if (!res.ok) return { transcript: null };

      const json = (await res.json()) as { transcript?: unknown };
      const transcript = typeof json.transcript === "string" ? json.transcript.trim() : "";
      return { transcript: transcript || null };
    } catch {
      // Network error, Sarvam outage, malformed response — all degrade the
      // same way. Nothing here is worth surfacing to the child.
      return { transcript: null };
    }
  });
