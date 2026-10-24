// T4 word mode (sweep configuration only; no learner UI): one fixed example
// word per letter, all in this one file. The sweep shows "Say: B ... ball" and
// accepts the letter's name, the word, or the letter followed by the word,
// each as the WHOLE answer only.
//
// Chosen to be common words a young child knows, that start with the letter's
// own name or sound, and that Whisper spells one way. None is a filler, a
// letter name, or on spokenForms.NEVER_LETTER_ANSWERS (tested).

import { matchesSpokenForm, isNeverLetterAnswer } from "@/data/speech/spokenForms";
import { normalizeForFiller } from "../heardCheck";

export const EXAMPLE_WORDS: Readonly<Record<string, readonly string[]>> = {
  // First entry is what the prompt shows; the rest are spellings of the same word.
  A: ["apple"],
  B: ["ball"],
  C: ["cat"],
  D: ["dog"],
  E: ["egg"],
  F: ["fish"],
  G: ["goat"],
  H: ["hat"],
  I: ["ink"],
  J: ["jug"],
  K: ["kite"],
  L: ["lion"],
  M: ["mango"],
  N: ["nest"],
  O: ["orange"],
  P: ["pen"],
  Q: ["queen"],
  R: ["rat"],
  S: ["sun"],
  T: ["tiger"],
  U: ["umbrella"],
  V: ["van"],
  W: ["watch"],
  X: ["x-ray", "x ray", "xray"],
  Y: ["yak"],
  Z: ["zebra"],
};

/** The word the prompt shows for a letter. */
export function exampleWordFor(letter: string): string {
  return EXAMPLE_WORDS[letter.toUpperCase()]?.[0] ?? "";
}

/** Words that may join the letter and the word ("B for ball"). */
const JOINERS = ["", "for"];

/**
 * Word mode's extra whole answers for `letter`: the word alone, or one of the
 * letter's own spoken forms followed by the word ("B ball", "bee, ball",
 * "B for ball"). The letter name alone is judged by the normal evaluator.
 */
export function matchesWordModeAnswer(letter: string, transcript: string | null | undefined): boolean {
  if (typeof transcript !== "string") return false;
  const said = normalizeForFiller(transcript);
  if (!said || isNeverLetterAnswer(said)) return false;
  const words = (EXAMPLE_WORDS[letter.toUpperCase()] ?? []).map(normalizeForFiller);
  for (const word of words) {
    if (said === word) return true;
    for (const joiner of JOINERS) {
      const tail = joiner ? ` ${joiner} ${word}` : ` ${word}`;
      if (said.endsWith(tail)) {
        const head = said.slice(0, said.length - tail.length);
        if (head && matchesSpokenForm("letter", letter, head)) return true;
      }
    }
  }
  return false;
}
