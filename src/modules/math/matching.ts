// Number Recognition & Counting — spoken-response matching. Pure
// functions, no UI, no network — same shape as modules/reading/matching.ts
// (normalize, then exact match against the item's own spoken forms).
// Numerals, number words and homophones are all acceptable, e.g. "5" and
// "five", from the one table in data/speech/spokenForms.ts. There is no
// fuzzy fallback (see the note in matchMathTranscript).

import type { MathItem } from "./types";
import { matchesSpokenForm, type SpokenFormOptions } from "@/data/speech/spokenForms";

export function normalizeTranscript(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]/g, "");
}

export type MathMatchOutcome = "match" | "close" | "no_match";

/** Compares a transcript against one Math item's accepted answers. Never
 *  throws — a null/empty transcript is simply "no_match", same as a
 *  genuinely wrong answer; the caller decides what to do with that. */
export function matchMathTranscript(
  item: MathItem,
  transcript: string | null,
  options: SpokenFormOptions = {},
): MathMatchOutcome {
  if (!transcript) return "no_match";
  const t = normalizeTranscript(transcript);
  if (!t) return "no_match";

  // The spoken-form table, for THIS number only, on whole tokens.
  if (matchesSpokenForm("number", item.label, transcript, options)) return "match";

  const aliases = item.acceptedTranscripts.map(normalizeTranscript).filter(Boolean);
  if (aliases.includes(t)) return "match";

  // No fuzzy tolerance for numbers: number words sit within the old one- or
  // two-edit allowance of EACH OTHER ("seven" ~ "eleven", "fifteen" ~
  // "sixteen"), so it turned wrong numbers into "close" right ones. The
  // spoken-form table (data/speech/spokenForms.ts) lists the real variants.
  return "no_match";
}
