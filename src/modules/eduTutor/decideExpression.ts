// Edu Tutor Interaction System — the one place that decides which Edu
// expression an interaction state maps to. Screens report what happened
// (a right/wrong answer, an overall standing); this module says what Edu
// should show. Screens never invent this mapping themselves anymore — see
// docs/EDU_TUTOR_SYSTEM.md for the before/after map.
//
// Edu is never sad or disappointed, everywhere in this app — there is no
// "sad" pose in EduAvatar's registry at all, on purpose. Nothing in this
// module may ever select one.

import type { EduExpression } from "@/components/EduAvatar";

export type PracticeOutcome = "correct" | "incorrect" | "celebrate";

/** What Edu shows in reaction to a single practice event — a right or
 *  wrong answer during interactive practice (Reading, Math/Science/Social
 *  scratchpads), or a "you finished this" celebration (Writing's item
 *  completion, a lesson's overall "understood" moment). Confirmed
 *  identical across every one of those call sites before this
 *  consolidation. "incorrect" maps to "confused" — curious, not upset. */
export function expressionForOutcome(outcome: PracticeOutcome): EduExpression {
  switch (outcome) {
    case "correct":
      return "excited";
    case "incorrect":
      return "confused";
    case "celebrate":
      return "greatjob";
  }
}

export type StandingLevel = "confident" | "needs_practice";

/** The shared "how is the child doing overall" mapping used by both the
 *  Parent Dashboard summary and the Learning Roadmap. Confident wins over
 *  needs_practice; anything else falls back to a caller-supplied neutral
 *  expression, since that fallback is screen-specific framing (the
 *  roadmap's "here's a plan" vs. the parent summary's "a quiet week"),
 *  not shared decision logic. */
export function expressionForStanding(
  levels: readonly StandingLevel[],
  neutralFallback: EduExpression,
): EduExpression {
  if (levels.includes("confident")) return "greatjob";
  if (levels.includes("needs_practice")) return "focused";
  return neutralFallback;
}
