// Extracted from modules/reading/speechEvidence.ts — this half was already
// domain-agnostic (a generic promise-race timeout), unlike evaluateSpeech
// in that same file, which matches against a ReadingItem and stays put.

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
