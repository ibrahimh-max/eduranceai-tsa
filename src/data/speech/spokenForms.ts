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
//  - T3: the same form said up to 3 times ("Q! Q!", "T. T.") is that one
//    answer, but only with the acceptRepeats switch (off in production until
//    a configuration sets it; the sweep's "accept repeats" option scores it).
//    Without it the S4 rule holds: "A. A." is not A.
//  - T3: NEVER_LETTER_ANSWERS are never a letter, whatever else matches.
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
  P: ["p", "pee", "pea", "pe"],
  Q: ["q", "cue", "queue"],
  R: ["r", "are", "ar"],
  S: ["s", "es", "ess"],
  T: ["t", "tee", "tea"],
  U: ["u", "you", "yoo", "yew"],
  V: ["v", "vee", "ve"],
  W: ["w", "double u", "double you", "dubya"],
  X: ["x", "ex", "eks"],
  Y: ["y", "why", "wy", "wye"],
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

/** Spelling variants too open-ended to list, per letter. Whole token only. */
export const LETTER_SPOKEN_PATTERNS: Readonly<Record<string, readonly RegExp[]>> = {
  // The "zed" family as Whisper spells a drawn-out zed: zed, zad, zaad,
  // zaaaaad, zeed, zedd. Always z, then only a/e, then only d.
  Z: [/^z[ae]+d+$/],
};

/**
 * T3: what Whisper heard instead of a letter in the Round 2 sweep, or invents
 * on silence. Never accepted as ANY letter, by any form, pattern or repeat.
 * ("eight" is still the number 8; this list is for letters only.)
 */
export const NEVER_LETTER_ANSWERS: readonly string[] = [
  "okay",
  "ok",
  "hey",
  "hedge",
  "the",
  "eight",
  "yes",
  "bye",
  "thank you",
];

/** How many times one form may be repeated and still be that one answer. */
export const MAX_FORM_REPEATS = 3;
/** On a single-letter or single-number item, a transcript longer than this is
 *  someone else talking (or a whole sentence), never an answer: not heard. */
export const MAX_ANSWER_WORDS = 3;

/**
 * T3 additions after the Round 2 sweep, in one reviewed list (each tested in
 * tests/stt-matching-t3.test.ts, including what must NOT match).
 */
export const T3_TABLE_ADDITIONS: readonly { letter: string; adds: string; seen: string }[] = [
  { letter: "P", adds: 'form "pe"', seen: "PE" },
  { letter: "V", adds: 'form "ve"', seen: "VE" },
  { letter: "Z", adds: "pattern z[a|e]+d+ (zed, zad, zaad, zaaaaad, zeed, zedd)", seen: "Zaaaaad" },
  { letter: "any", adds: "the same form 2-3 times is one answer (acceptRepeats)", seen: "Q! Q! / T. T." },
  { letter: "any", adds: "more than 3 words on a letter/number item is not heard", seen: "background talk" },
  { letter: "any", adds: "never: " + "okay, ok, hey, hedge, the, eight, yes, bye, thank you", seen: "Okay / Hey / Hedge! / Bye" },
];

/** G3 review: genuine extra spellings of letter names (not recognition errors). */
export const G3_TABLE_ADDITIONS: readonly { letter: string; adds: string; why: string }[] = [
  { letter: "Y", adds: 'form "wye"', why: "the dictionary spelling of the letter's name" },
  { letter: "U", adds: 'form "yew"', why: "a homophone of the name, like sea/tea/pea already are" },
];

export interface SpokenFormOptions {
  /** Accept the same form said 2..MAX_FORM_REPEATS times ("q q"). */
  repeats?: boolean;
  /** T2: accept 2..MAX_ANSWER_WORDS words that are ALL forms of this one
   *  letter ("b bee", "ee ee", "double u w"). Letters only. */
  sameLetter?: boolean;
}

/**
 * G3: words a recognizer returned INSTEAD of a letter in a live Deepgram
 * test ("and" for N, "two" for O and Q, "d" for T). They are recognition
 * errors, not ways to say the letter, so they are NOT in LETTER_SPOKEN_FORMS
 * and are off by default. STT_EXPERIMENTAL_ALIASES=true (server) turns them
 * on; off, telemetry still records experimentalAliasMatched whenever one
 * would have matched the expected letter. Letter items only, whole answer
 * only; they deliberately overlap ("two" for both O and Q, "d" is D's own
 * form), which is why they can never join the main table.
 */
export const EXPERIMENTAL_LETTER_ALIASES: Readonly<Record<string, readonly string[]>> = {
  N: ["and", "an"],
  O: ["two", "to"],
  Q: ["two", "to"],
  T: ["d"],
};

/**
 * A1: accent spellings of letter names, heard on nova-3 (laptop and phone):
 * "hatch" / "hedge" for H, "raw" / "arr" for R ("are" and "ar" are already
 * R's forms), "hi" for I (heard on both devices; moved here from the
 * experimental list). Whole answer only, for that one letter only. Behind
 * STT_ACCENT_ALIASES (server, default on), sent with every result. "hedge"
 * is also on NEVER_LETTER_ANSWERS: with the switch on it is accepted for H
 * alone and stays never-accepted for every other letter; with it off the
 * never-list applies to H again. Never boosted (no keyterm/keywords).
 */
export const ACCENT_LETTER_ALIASES: Readonly<Record<string, readonly string[]>> = {
  H: ["hatch", "hedge"],
  R: ["raw", "arr"],
  I: ["hi"],
};

/** The accent alias the WHOLE transcript is for this letter, or null. */
export function accentAliasFor(letter: string, transcript: string | null | undefined): string | null {
  if (typeof transcript !== "string") return null;
  const said = normalizeForFiller(transcript);
  return (ACCENT_LETTER_ALIASES[letter.toUpperCase()] ?? []).find((a) => a === said) ?? null;
}

/** The experimental alias the WHOLE transcript is for this letter, or null. */
export function experimentalAliasFor(letter: string, transcript: string | null | undefined): string | null {
  if (typeof transcript !== "string") return null;
  const said = normalizeForFiller(transcript);
  return (EXPERIMENTAL_LETTER_ALIASES[letter.toUpperCase()] ?? []).find((a) => a === said) ?? null;
}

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
  options: SpokenFormOptions = {},
): boolean {
  if (typeof transcript !== "string") return false;
  const said = words(transcript);
  if (!said) return false;
  if (kind === "letter" && isNeverLetterAnswer(said)) return false;
  const isForm = (s: string) =>
    spokenFormsFor(kind, key).some((form) => words(form) === s) ||
    (kind === "letter" &&
      !s.includes(" ") &&
      (LETTER_SPOKEN_PATTERNS[key.toUpperCase()] ?? []).some((re) => re.test(s)));
  if (isForm(said)) return true;
  if (options.repeats === true && isRepeatedForm(said, isForm)) return true;
  return kind === "letter" && options.sameLetter === true && isSameLetterSequence(said, key, isForm);
}

/**
 * T2: "b bee", "ee ee": every word belongs to this one letter. The words are
 * read left to right as this letter's forms, longest form first ("double u"
 * is one form). Never a filler exception ("you"), never more than
 * MAX_ANSWER_WORDS words, and at least two forms. "b see" is not B.
 */
function isSameLetterSequence(said: string, key: string, isForm: (s: string) => boolean): boolean {
  const tokens = said.split(" ");
  if (tokens.length < 2 || tokens.length > MAX_ANSWER_WORDS) return false;
  const lengths = [...new Set(spokenFormsFor("letter", key).map((f) => words(f).split(" ").length))].sort((a, b) => b - a);
  let i = 0;
  let parts = 0;
  while (i < tokens.length) {
    const size = lengths.find((n) => {
      const part = tokens.slice(i, i + n).join(" ");
      return i + n <= tokens.length && isForm(part) && !(part in FILLER_FORM_EXCEPTIONS);
    });
    if (!size) return false;
    i += size;
    parts++;
  }
  return parts >= 2;
}

/** "q q" / "t t t": one form (never a filler like "you"), 2-3 times. */
function isRepeatedForm(said: string, isForm: (s: string) => boolean): boolean {
  const tokens = said.split(" ");
  for (let times = 2; times <= MAX_FORM_REPEATS; times++) {
    if (tokens.length % times !== 0) continue;
    const size = tokens.length / times;
    const first = tokens.slice(0, size).join(" ");
    let same = true;
    for (let k = 1; k < times && same; k++) {
      same = tokens.slice(k * size, (k + 1) * size).join(" ") === first;
    }
    if (same && isForm(first) && !(first in FILLER_FORM_EXCEPTIONS)) return true;
  }
  return false;
}

/** One of NEVER_LETTER_ANSWERS, alone or repeated, spaced or squashed. */
export function isNeverLetterAnswer(transcript: string | null | undefined): boolean {
  if (typeof transcript !== "string") return false;
  const said = words(transcript);
  if (!said) return false;
  const squashed = said.replace(/ /g, "");
  return NEVER_LETTER_ANSWERS.some((never) => {
    const n = words(never);
    const nSquashed = n.replace(/ /g, "");
    return (
      said === n ||
      new RegExp(`^(${n})( ${n})+$`).test(said) ||
      new RegExp(`^(${nSquashed})+$`).test(squashed)
    );
  });
}

/** More words than any letter or number answer has: someone else talking. */
export function isTooLongForOneAnswer(transcript: string | null | undefined): boolean {
  if (typeof transcript !== "string") return false;
  return words(transcript).split(" ").filter(Boolean).length > MAX_ANSWER_WORDS;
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
