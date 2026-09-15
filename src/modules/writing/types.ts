// Writing Practice — content registry types.
//
// Everything a young learner traces is DATA, not hardcoded in a component:
// adding lowercase, another script, or refining a letterform is a change
// to a file under modules/writing/data/, never to the sampler, matcher,
// canvas component, or route.

import type { WritingActivityType, WritingSkillId } from "@/modules/adaptive/types";

export type CharacterKind = "letter" | "number" | "word";
export type WritingSupportLevel = "trace" | "faded" | "guided" | "independent" | "word_copy";

export interface WritingStroke {
  /** Restricted SVG path `d`-string syntax — only M (move), L (line), Q
   *  (quadratic curve), C (cubic curve), absolute coordinates only (no
   *  relative lowercase commands, no arcs). That's enough to draw any
   *  letterform while staying small enough to hand-parse without a
   *  library (see modules/writing/strokeSampling.ts).
   *
   *  Coordinates live in a fixed 0–100 viewBox, independent of the actual
   *  canvas pixel size the child draws on — scaled at render time. */
  path: string;
}

export interface WritingItem {
  /** Stable unique id, e.g. "letter-a", "number-7" — same convention as
   *  modules/reading. This is the progress-tracking key (local +
   *  Supabase) — never reuse or repurpose an id once shipped. */
  id: string;

  /** Canonical adaptive-learning identity used by attempts and mastery. */
  skillId: WritingSkillId;
  prerequisiteSkillIds?: WritingSkillId[];

  kind: CharacterKind;

  /** The solid reference glyph shown above the tracing canvas — "A", "7". */
  label: string;

  /** Sort key for the whole A→Z→0–9 progression. Left with gaps (10, 20,
   *  30…) so new items can be inserted later without renumbering. */
  order: number;

  /** One or more strokes, in the order a child is TAUGHT to draw them —
   *  this order is what "Show me" animates. It is never used to grade a
   *  trace: matching (strokeMatching.ts) is deliberately order-independent,
   *  because a child who draws the crossbar of "A" first has still formed
   *  the letter correctly. Stroke order is a teaching detail, not a
   *  correctness requirement. */
  strokes: WritingStroke[];
  supportLevel?: WritingSupportLevel;
  activityType?: WritingActivityType;
  difficultyLevel?: number;
  guideOpacity?: number;
  showStartHint?: boolean;
}
