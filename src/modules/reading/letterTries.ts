// Letter lessons: what to do with a near miss. Pure; used by the scorer
// (speechEvidence), the Reading screen and the tests.
//
// T4 "close" tries. A live A-Z run returned only the vowel for letters whose
// name is consonant + vowel: "ee" for G, T and V; "ay" for J and K. That
// looks like a dropped consonant onset, not a different letter. So a BARE
// vowel for a letter in that vowel's family is not wrong: it is "close". The
// child is shown how to say the whole letter and tries again, without it
// counting as a wrong attempt. If the very next try on the same item is
// again a bare vowel of the same family, it is accepted (leniently) and
// recorded as such. Never general phonetic similarity: only these two
// families, only a transcript that is nothing but the vowel.
//
// T5 hints for real confusions (F heard as S, P as B, U as Q). Still wrong;
// only the on-screen text changes.

import { normalizeForFiller } from "@/modules/voiceTutor/heardCheck";
import { matchesSpokenForm } from "@/data/speech/spokenForms";

export type VowelFamily = "ee" | "ay";

/** The bare vowel forms (E's and A's own names) and the letters whose name
 *  ends in that vowel after a consonant. */
export const VOWEL_FAMILIES: Readonly<Record<VowelFamily, { vowelForms: readonly string[]; letters: readonly string[] }>> = {
  ee: { vowelForms: ["ee", "e"], letters: ["B", "C", "D", "G", "P", "T", "V", "Z"] },
  ay: { vowelForms: ["ay", "a", "ey", "eh"], letters: ["J", "K"] },
};

/** How to say each family letter in full, for the on-screen line. */
export const LETTER_SAY_AS: Readonly<Record<string, string>> = {
  B: "bee",
  C: "see",
  D: "dee",
  G: "gee",
  P: "pee",
  T: "tee",
  V: "vee",
  Z: "zed",
  J: "jay",
  K: "kay",
};

/** The family when `transcript` is ONLY a bare vowel of a family the letter
 *  belongs to; otherwise null. E with "ee" and A with "ay" never get here:
 *  those are their own names and pass normally. */
export function vowelFamilyFor(letter: string, transcript: string | null | undefined): VowelFamily | null {
  if (typeof transcript !== "string") return null;
  const said = normalizeForFiller(transcript);
  const upper = letter.toUpperCase();
  for (const family of Object.keys(VOWEL_FAMILIES) as VowelFamily[]) {
    const f = VOWEL_FAMILIES[family];
    if (f.letters.includes(upper) && f.vowelForms.includes(said)) return family;
  }
  return null;
}

export function closeTryText(letter: string): string {
  return `Very close! Say the whole letter: ${LETTER_SAY_AS[letter.toUpperCase()] ?? letter.toUpperCase()}`;
}

/** The close try that is waiting for its second attempt, if any. */
export interface PendingCloseTry {
  itemId: string;
  family: VowelFamily;
}

/** The family a second try may be accepted for: only the immediately
 *  previous attempt, only on the same item. */
export function pendingFamily(pending: PendingCloseTry | null, itemId: string): VowelFamily | null {
  return pending && pending.itemId === itemId ? pending.family : null;
}

// ---------------------------------------------------------------------------
// T5: targeted hints for real confusions. One small table; text only.

export interface ConfusionHint {
  expected: string;
  /** The letter the child was heard as. */
  heardAs: string;
  text: string;
}

export const CONFUSION_HINTS: readonly ConfusionHint[] = [
  { expected: "F", heardAs: "S", text: "Close! F starts with a soft 'ff' sound. Try 'eff'." },
  { expected: "P", heardAs: "B", text: "P starts with a puff of air: 'puh-pee'." },
  { expected: "U", heardAs: "Q", text: "U starts with 'y': 'yoo'." },
];

/** The hint when the WHOLE transcript is the confused letter's own name
 *  ("ess" for F, "bee" for P, "cue" for U); otherwise null. */
export function confusionHintFor(expected: string, transcript: string | null | undefined): ConfusionHint | null {
  if (typeof transcript !== "string") return null;
  const upper = expected.toUpperCase();
  return (
    CONFUSION_HINTS.find((h) => h.expected === upper && matchesSpokenForm("letter", h.heardAs, transcript)) ?? null
  );
}
