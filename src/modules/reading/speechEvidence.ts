import { matchTranscript } from "./matching";
import type { ReadingItem } from "./types";
export function evaluateSpeech(item: ReadingItem, transcript: unknown) {
  if (typeof transcript !== "string" || !/[\p{L}\p{N}]/u.test(transcript))
    return { kind: "technical_failure" as const, transcript: null };
  const match = matchTranscript(item, transcript.trim());
  return {
    kind: match === "no_match" ? ("incorrect" as const) : ("success" as const),
    match,
    transcript: transcript.trim(),
  };
}
export async function withSpeechTimeout<T>(
  operation: Promise<T>,
  milliseconds = 15000,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Speech timeout")), milliseconds);
      }),
    ]);
  } finally {
    clearTimeout(timer!);
  }
}
