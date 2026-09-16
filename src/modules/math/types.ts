// Number Recognition & Counting — content registry types.
//
// Same architecture as modules/reading/types.ts and modules/writing/types.ts:
// everything a young learner sees is DATA, not hardcoded in a component.
// Adding another number or response option is a change to a file under
// modules/math/data/, never to modules/math/index.ts or the route.

import type { MathActivityType, MathSkillId } from "@/modules/adaptive/types";

export type MathItemKind = "recognize" | "count";
export type MathResponseMode = "spoken" | "tap";

export interface MathQuantityVisual {
  /** How many dot/object glyphs to render for a counting item. */
  count: number;
}

export interface MathItem {
  /** Stable unique id, e.g. "number-7-recognize", "number-7-count-tap" —
   *  the progress-tracking key (local + Supabase). Never reuse or
   *  repurpose an id once shipped. */
  id: string;

  /** Canonical adaptive-learning identity, shared with mastery, attempt
   *  history, prerequisites, and confusion detection. */
  skillId: MathSkillId;

  kind: MathItemKind;
  responseMode: MathResponseMode;
  activityType: MathActivityType;

  /** e.g. "What number is this?" / "How many are there?" */
  prompt: string;

  /** The big numeral shown on the card, e.g. "7". For a "count" item this
   *  is the correct answer, not shown to the child until after they
   *  respond — the point is to count `quantity`, not read a numeral. */
  label: string;

  /** Present only for "count" items — the dot/object array to count. */
  quantity?: MathQuantityVisual;

  /** Present only for tap-mode items — the small fixed set of numeral
   *  choices shown, including the correct answer (`label`). */
  choices?: string[];

  order: number;
  difficultyLevel: number;

  /** What gets spoken aloud for "Listen" and for the target in spoken-
   *  response matching — same role as ReadingItem.spokenText. */
  spokenText: string;

  /** Accepted transcripts for spoken-mode items — numeral and word forms,
   *  same convention as modules/reading/data/numbers.ts. Unused for
   *  tap-mode items (empty array). */
  acceptedTranscripts: string[];
}
