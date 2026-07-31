// Shared "moderate a generated sentence, log + fall back on rejection"
// helper — originally inline in report.tsx's buildSubjectSummary (Phase 8
// hallucinated-concept fix), extracted so the Weekly Pulse Check's summary
// sentence (modules/pulse/merge.ts) can route through the exact same gate
// rather than a second copy of the same three lines.

import { moderateTextDetailed } from "./moderation";
import { recordModerationEvent } from "./moderationLog";

const BLOCKED = /(?:\bfuck|shit|bitch|damn|<script|https?:\/\/)/i;

/** Very small pre-filter before the full moderation gate — sentences here
 *  are template-generated from real data, not LLM output, but this still
 *  guards against accidental unsafe strings before rendering. */
export function sanitize(sentence: string): string | null {
  const s = sentence.replace(/\s+/g, " ").trim();
  if (!s || s.length > 240) return null;
  if (BLOCKED.test(s)) return null;
  return s;
}

/** Runs the sanitized sentence through moderation; on rejection, logs the
 *  rejection (reason + concept slug) to the moderation log so a fallback is
 *  never silent, then returns the fallback text. `expectedPercentages`
 *  is optional — pass the real numbers a generated sentence cites (e.g.
 *  a pulse's before/after accuracy) so a stray typo can't silently ship
 *  a fabricated-looking stat either. */
export function moderateOrFallback(
  raw: string | null,
  conceptName: string,
  conceptSlug: string,
  fallback: string,
  expectedPercentages?: number[],
): string {
  const s = raw ? sanitize(raw) : null;
  const check = s
    ? moderateTextDetailed(s, { conceptName, expectedPercentages })
    : { safe: false, reason: "empty" as const };
  if (check.safe) return s!;
  void recordModerationEvent({
    source: "report_sentence",
    reason: check.reason ?? "empty",
    priority: "normal",
    conceptId: conceptSlug,
    rawOutput: raw ?? null,
  });
  return fallback;
}
