// Number Recognition & Counting — spoken-response matching. Pure
// functions, no UI, no network — same shape as modules/reading/matching.ts
// (normalize, exact-match against accepted transcripts, then a bounded
// fuzzy fallback). Numerals and number-words are both acceptable, e.g.
// "5" and "five", because MathItem.acceptedTranscripts already lists both
// (see modules/math/data/numbers.ts).

import type { MathItem } from "./types";

export function normalizeTranscript(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]/g, "");
}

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

/** Same length-relative tolerance rule as modules/reading/matching.ts —
 *  a bare digit ("6") has no meaningful fuzzy tolerance, a number-word
 *  ("seventeen") can tolerate one misheard character. */
function toleranceFor(target: string): number {
  if (target.length <= 2) return 0;
  if (target.length <= 5) return 1;
  return 2;
}

export type MathMatchOutcome = "match" | "close" | "no_match";

/** Compares a transcript against one Math item's accepted answers. Never
 *  throws — a null/empty transcript is simply "no_match", same as a
 *  genuinely wrong answer; the caller decides what to do with that. */
export function matchMathTranscript(item: MathItem, transcript: string | null): MathMatchOutcome {
  if (!transcript) return "no_match";
  const t = normalizeTranscript(transcript);
  if (!t) return "no_match";

  const aliases = item.acceptedTranscripts.map(normalizeTranscript).filter(Boolean);
  if (aliases.includes(t)) return "match";

  for (const alias of aliases) {
    if (editDistance(t, alias) <= toleranceFor(alias)) return "close";
  }

  return "no_match";
}
