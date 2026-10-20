// The Whisper `prompt` hint sent with one attempt. Whisper treats the prompt
// as the text that came just before the clip, so a short line that says "this
// is a single letter" steers it toward letter names instead of the stock
// phrases it invents on short clips ("Thank you.", "Okay.").
//
// Configured per item type in STT_HINT_TEMPLATES. `null` sends no hint for
// that type. The hint is built fresh for every attempt from that attempt's own
// item and passed as a request field; nothing is stored between calls, so one
// item's hint cannot reach another item's request.
//
// Bias warning (docs/STT_RELIABILITY.md, M2): the hint names the expected
// answer, as specified. A prompt can pull Whisper toward the words in it, so a
// wrong answer could come back as the right one. The leading run of neighbours
// ("A. B. C.") is there so the hint primes the KIND of answer, not only the one
// answer; if false passes show up in telemetry, drop `${answer}` from the
// template first.

export type HintItemType =
  "letter" | "number" | "sound" | "blend" | "word" | "sentence" | "math-number";

/** Whisper's prompt limit is 224 tokens; ours stay far below. Also enforced on
 *  the server, which never trusts the client's length. */
export const MAX_HINT_CHARS = 120;

export const STT_HINT_TEMPLATES: Record<HintItemType, ((answer: string) => string) | null> = {
  letter: (answer) => `A. B. C. The letter ${answer.toUpperCase()}.`,
  number: (answer) => `1. 2. 3. The number ${answer}.`,
  "math-number": (answer) => `1. 2. 3. The number ${answer}.`,
  word: (answer) => `Cat. Dog. Sun. The word ${answer.toLowerCase()}.`,
  // Phonics sounds ("ah"), blends ("c · a · t") and sentences: no hint. A
  // phoneme or a whole sentence in the prompt is close to dictating the answer.
  sound: null,
  blend: null,
  sentence: null,
};

/** T2: a fixed prompt that primes "a letter name" without naming the expected
 *  letter. Exactly this text; it must never contain the answer on its own. */
export const ALPHABET_PROMPT =
  "A, B, C, D, E, F, G, H, I, J, K, L, M, N, O, P, Q, R, S, T, U, V, W, X, Y, Z.";

/** The prompt one attempt sends, from its configuration. A configuration's
 *  fixed letter prompt applies to letter items only (never numbers or words);
 *  otherwise the per-item hint, when the configuration sends hints. */
export function sttPromptFor(
  config: { sendHint: boolean; letterPrompt?: string },
  type: HintItemType,
  answer: string,
): string | undefined {
  if (type === "letter" && config.letterPrompt) return config.letterPrompt;
  return config.sendHint ? sttHintFor(type, answer) : undefined;
}

/** The hint for one item, or undefined when its type sends none. */
export function sttHintFor(type: HintItemType, answer: string): string | undefined {
  const template = STT_HINT_TEMPLATES[type];
  const clean = answer.replace(/\s+/g, " ").trim();
  if (!template || !clean) return undefined;
  return template(clean).slice(0, MAX_HINT_CHARS);
}
