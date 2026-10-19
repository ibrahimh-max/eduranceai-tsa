// THE table of spoken forms for letters and numbers: every way a child's
// correct answer is likely to come back from speech-to-text. One file, so it
// can be reviewed in one place (docs/STT_RELIABILITY.md lists it in full).
//
// Rules (each enforced by tests/stt-spoken-forms.test.ts):
//  - A form is applied ONLY to the item being asked. "see" is C's, never B's.
//  - No form belongs to two letters, and no form belongs to two numbers.
//  - No filler word is a form ("okay", "yes", "thank you", "bye", "um", ...).
//    The one deliberate exception is "you" for U: it IS the letter's name.
//    It is only reached on a strong recording, because a weak-signal "you"
//    is classed not_heard first (voiceTutor/heardCheck), and it can be
//    switched off per configuration (SttConfig.acceptYouForU) if the silent
//    and noise sweep rounds show "you" being accepted as U.
//  - Whole-answer matching only: the entire transcript must be one form.
//    A transcript never matches because it contains the letter: "okay" is
//    not K, "thank you" is not U, "okay K" is not K, "B is for ball" is not B.
//
// Forms are written lower case; spaces are allowed ("double u").

import { fillerIn, normalizeForFiller } from "@/modules/voiceTutor/heardCheck";

export const LETTER_SPOKEN_FORMS: Readonly<Record<string, readonly string[]>> = {
  A: ["a", "ay", "eh", "ey"],
  B: ["b", "bee", "be"],
  C: ["c", "see", "sea", "cee"],
  D: ["d", "dee"],
  E: ["e", "ee"],
  F: ["f", "eff", "ef"],
  G: ["g", "gee", "jee"],
  H: ["h", "aitch", "eitch", "haitch"],
  I: ["i", "eye", "ai", "aye"],
  J: ["j", "jay"],
  K: ["k", "kay"],
  L: ["l", "el", "ell", "elle"],
  M: ["m", "em"],
  N: ["n", "en"],
  O: ["o", "oh", "owe"],
  P: ["p", "pee", "pea"],
  Q: ["q", "cue", "queue"],
  R: ["r", "are", "ar"],
  S: ["s", "es", "ess"],
  T: ["t", "tee", "tea"],
  U: ["u", "you", "yoo"],
  V: ["v", "vee"],
  W: ["w", "double u", "double you", "dubya"],
  X: ["x", "ex", "eks"],
  Y: ["y", "why", "wy"],
  Z: ["z", "zee", "zed"],
};

/** Digits and number words, 0-20 (Reading covers 0-9, Math 0-20). */
export const NUMBER_SPOKEN_FORMS: Readonly<Record<string, readonly string[]>> = {
  "0": ["0", "zero", "oh"],
  "1": ["1", "one", "won"],
  "2": ["2", "two", "too", "to"],
  "3": ["3", "three", "tree"],
  "4": ["4", "four", "for", "fore"],
  "5": ["5", "five"],
  "6": ["6", "six"],
  "7": ["7", "seven"],
  "8": ["8", "eight", "ate"],
  "9": ["9", "nine"],
  "10": ["10", "ten"],
  "11": ["11", "eleven"],
  "12": ["12", "twelve"],
  "13": ["13", "thirteen"],
  "14": ["14", "fourteen"],
  "15": ["15", "fifteen"],
  "16": ["16", "sixteen"],
  "17": ["17", "seventeen"],
  "18": ["18", "eighteen"],
  "19": ["19", "nineteen"],
  "20": ["20", "twenty"],
};

/** The forms that are fillers on purpose (see the header). */
export const FILLER_FORM_EXCEPTIONS: Readonly<Record<string, string>> = { you: "U" };

export type SpokenFormKind = "letter" | "number";

export function spokenFormsFor(kind: SpokenFormKind, key: string): readonly string[] {
  const table = kind === "letter" ? LETTER_SPOKEN_FORMS : NUMBER_SPOKEN_FORMS;
  return table[kind === "letter" ? key.toUpperCase() : key] ?? [];
}

/** Lower case, letters/digits only, single spaces: "Double-U!" -> "double u". */
const words = (s: string) => normalizeForFiller(s);

/**
 * Does `transcript` say the item's letter/number? WHOLE-ANSWER match against
 * that item's own forms only: the entire transcript, word for word, must be one
 * of its forms ("bee" for B, "double u" for W, "you" for U). Nothing is ever
 * accepted because it merely contains the answer: "okay K", "A. Thank you.",
 * "B is for ball" and even "A. A." are not matches (see containsSpokenForm).
 */
export function matchesSpokenForm(
  kind: SpokenFormKind,
  key: string,
  transcript: string | null | undefined,
): boolean {
  if (typeof transcript !== "string") return false;
  const said = words(transcript);
  if (!said) return false;
  return spokenFormsFor(kind, key).some((form) => words(form) === said);
}

/**
 * Does a LONGER transcript contain one of the item's forms as whole words
 * ("A. Thank you." contains "a"; "okay K" contains "k")? Such a transcript is
 * never accepted; the evaluators treat it as "not heard" (ask again) rather
 * than wrong, because it is often Whisper adding a filler to a real answer.
 */
export function containsSpokenForm(
  kind: SpokenFormKind,
  key: string,
  transcript: string | null | undefined,
): boolean {
  if (typeof transcript !== "string") return false;
  const tokens = words(transcript).split(" ").filter(Boolean);
  if (tokens.length < 2) return false;
  return spokenFormsFor(kind, key).some((form) => {
    const f = words(form).split(" ").filter(Boolean);
    if (!f.length || f.length >= tokens.length) return false;
    for (let i = 0; i + f.length <= tokens.length; i++) {
      if (f.every((w, k) => tokens[i + k] === w)) return true;
    }
    return false;
  });
}

/** True when the transcript is entirely filler: such a transcript must never
 *  reach a fuzzy matcher (the "okay" ~ "kay" trap). */
export function isOnlyFiller(transcript: string | null | undefined): boolean {
  return fillerIn(transcript) !== null;
}
