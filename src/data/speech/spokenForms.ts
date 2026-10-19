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
//    is classed not_heard first (voiceTutor/heardCheck).
//  - A transcript never matches because a filler happened to contain the
//    letter: "okay" is not K, "thank you" is not U, "bye" is not B. Matching
//    is on whole normalised tokens, never on substrings.
//
// Forms are written lower case; spaces are allowed ("double u").

import { FILLER_PHRASES, fillerIn, normalizeForFiller } from "@/modules/voiceTutor/heardCheck";

export const LETTER_SPOKEN_FORMS: Readonly<Record<string, readonly string[]>> = {
  A: ["a", "ay", "eh"],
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

const squash = (s: string) => normalizeForFiller(s).replace(/ /g, "");

const FILLER_TOKENS = [...FILLER_PHRASES]
  .map((p) => p.split(" "))
  .sort((a, b) => b.length - a.length);

/** Drop whole filler phrases from the start and the end: "A. Thank you." -> ["a"]. */
function stripEdgeFillers(tokens: string[]): string[] {
  let start = 0;
  let end = tokens.length;
  let changed = true;
  while (changed && start < end) {
    changed = false;
    for (const phrase of FILLER_TOKENS) {
      if (phrase.every((w, k) => tokens[start + k] === w) && start + phrase.length <= end) {
        start += phrase.length;
        changed = true;
        break;
      }
      if (
        end - phrase.length >= start &&
        phrase.every((w, k) => tokens[end - phrase.length + k] === w)
      ) {
        end -= phrase.length;
        changed = true;
        break;
      }
    }
  }
  return tokens.slice(start, end);
}

/**
 * Does `transcript` say the item's letter/number? Exact, whole-token match
 * against that item's own forms only:
 *   1. the whole transcript is a form ("you" for U, "double u" for W), or
 *   2. what is left after removing fillers at the edges is a form
 *      ("A. Thank you." -> "a"), or the same form repeated ("A. A.").
 * Nothing left after removing fillers ("Thank you." for U) is never a match.
 */
export function matchesSpokenForm(
  kind: SpokenFormKind,
  key: string,
  transcript: string | null | undefined,
): boolean {
  if (typeof transcript !== "string") return false;
  const forms = new Set(spokenFormsFor(kind, key).map(squash));
  if (forms.size === 0) return false;
  const tokens = normalizeForFiller(transcript).split(" ").filter(Boolean);
  if (tokens.length === 0) return false;
  if (forms.has(tokens.join(""))) return true;
  if (allSameForm(tokens, forms)) return true;
  const core = stripEdgeFillers(tokens);
  if (core.length === 0 || core.length === tokens.length) {
    return core.length > 0 && allSameForm(core, forms);
  }
  return forms.has(core.join("")) || allSameForm(core, forms);
}

/** "a a" / "bee bee": the same form said more than once. */
function allSameForm(tokens: string[], forms: Set<string>): boolean {
  return tokens.length > 1 && tokens.every((t) => t === tokens[0]) && forms.has(tokens[0]);
}

/** True when the transcript is entirely filler: such a transcript must never
 *  reach a fuzzy matcher (the "okay" ~ "kay" trap). */
export function isOnlyFiller(transcript: string | null | undefined): boolean {
  return fillerIn(transcript) !== null;
}
