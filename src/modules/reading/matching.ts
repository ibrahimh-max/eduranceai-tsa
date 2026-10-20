// Reading Practice — pronunciation matching. Pure functions, no UI, no
// network. Three outcomes only, per the feature spec: "match" and "close"
// are treated identically by the caller (both celebrate) — the caller
// only ever branches on outcome !== "no_match".

import type { ReadingItem } from "./types";
import {
  isNeverLetterAnswer,
  isOnlyFiller,
  matchesSpokenForm,
  type SpokenFormOptions,
} from "@/data/speech/spokenForms";

export function normalizeTranscript(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]/g, "");
}

/** Standard Levenshtein edit distance. */
function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row.push(Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost));
    }
    prev = row;
  }
  return prev[b.length];
}

/** "One or two characters off" only makes sense relative to the target's
 *  length — a 1-character target ("A") has no meaningful fuzzy tolerance
 *  (any edit distance ≥1 is a different letter entirely), while a longer
 *  word can genuinely tolerate a couple of misheard characters. */
function toleranceFor(target: string): number {
  if (target.length <= 2) return 0;
  if (target.length <= 5) return 1;
  return 2;
}

export type MatchOutcome = "match" | "close" | "no_match";

/** Compares a transcript against one reading item. Never throws — a null/
 *  empty transcript (missing API key, failed call, silence) is simply
 *  "no_match", same as a genuinely wrong answer; the caller decides what
 *  to do with that (retry once, then celebrate-and-advance regardless —
 *  this function has no opinion on attempts or advancing). */
export function matchTranscript(
  item: ReadingItem,
  transcript: string | null,
  options: SpokenFormOptions = {},
): MatchOutcome {
  if (!transcript) return "no_match";
  const t = normalizeTranscript(transcript);
  if (!t) return "no_match";
  // "okay", "hey", "hedge", ... are never a letter (spokenForms.NEVER_LETTER_ANSWERS).
  if (item.type === "letter" && isNeverLetterAnswer(transcript)) return "no_match";

  // Letters and numbers: the spoken-form table (data/speech/spokenForms.ts),
  // for THIS item only, on whole tokens ("A. Thank you." is A; "Okay." is not K).
  if (
    (item.type === "letter" || item.type === "number") &&
    matchesSpokenForm(item.type, item.label, transcript, options)
  ) {
    return "match";
  }

  const aliases = item.acceptedTranscripts.map(normalizeTranscript).filter(Boolean);
  if (aliases.includes(t)) return "match";

  // No fuzzy tolerance for letter names: they are one edit apart from each
  // other ("bee" / "see" / "dee" / "pee" / "tee" / "vee" / "zee"), so a
  // one-character allowance turned a wrong letter into a "close" right one.
  // Numbers likewise ("seven" ~ "eleven"); the spoken-form table covers them.
  if (item.type === "letter" || item.type === "number") return "no_match";
  // A filler is never fuzzy-matched into an answer ("okay" is one edit from "kay").
  if (isOnlyFiller(transcript)) return "no_match";
  for (const alias of aliases) {
    if (editDistance(t, alias) <= toleranceFor(alias)) return "close";
  }

  return "no_match";
}
