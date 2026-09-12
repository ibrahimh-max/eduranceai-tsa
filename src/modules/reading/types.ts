// Reading Practice — content registry types.
//
// Everything a young learner sees is DATA, not hardcoded in a component:
// adding a new letter, number, or word is a change to a file under
// modules/reading/data/, never to modules/reading/index.ts or the route.

import type { ReadingActivityType, ReadingSkillId } from "@/modules/adaptive/types";

export type ReadingItemType = "letter" | "number" | "sound" | "blend" | "word" | "sentence";
export type ReadingLearningLevel =
  "symbol_recognition" | "letter_sound" | "simple_blending" | "word_recognition" | "early_fluency";

export interface ReadingItemAudio {
  /** Optional pre-recorded pronunciation clip, e.g.
   *  "/audio/reading/letter-a.mp3". When absent, "Listen" falls back to the
   *  browser's speechSynthesis reading `spokenText` aloud — the same API
   *  modules/teaching/components/LessonPlayer.tsx already uses for
   *  narration. Audio is always optional; the screen must work without it. */
  src?: string;
}

export interface ReadingItem {
  /** Stable unique id, e.g. "letter-a", "number-7", "word-cat". This is the
   *  progress-tracking key (local + Supabase) — never reuse or repurpose
   *  an id once shipped, since a child's saved progress references it. */
  id: string;

  /** Canonical adaptive-learning identity. Unlike `id`, this is shared
   *  with mastery, attempt history, prerequisites, and future reporting. */
  skillId: ReadingSkillId;
  level: ReadingLearningLevel;
  activityType: Exclude<ReadingActivityType, "reading_discrimination">;
  prompt: string;
  prerequisiteSkillIds: ReadingSkillId[];

  type: ReadingItemType;

  /** The big text shown on the practice card — "A", "7", "cat". */
  label: string;

  /** Sort key for the whole A→Z→0–9→words progression (not just within a
   *  type). Left with gaps (10, 20, 30…) so new items can be inserted
   *  later without renumbering the file. */
  order: number;

  /** 1 = easiest. Descriptive only today — progression order is driven by
   *  `order`, not this — reserved for a future difficulty-aware view. */
  difficultyLevel: number;

  audio: ReadingItemAudio;

  /** What gets spoken aloud — defaults to `label` when omitted. Override
   *  when the spoken form should differ from the displayed form (e.g. "0"
   *  read as "zero" rather than left to the TTS engine's guess). */
  spokenText?: string;

  /** Lowercase transcripts that count as correct for this item: the
   *  primary expected one first, then known homophones or common
   *  child-voice mis-transcriptions (e.g. "A" -> ["a","ay","eh"]; "sun" ->
   *  ["sun","son"]). A small edit-distance fuzzy check also runs against
   *  these in code (modules/reading/matching.ts), so this list only needs
   *  genuinely different-looking alternates, not near-misses.
   *
   *  This list is a starting guess, not measured data — see
   *  modules/reading/transcriptLog.ts, which records every transcript
   *  that fails to match so real mis-transcriptions from children's voices
   *  can be added here later instead of invented ahead of time. */
  acceptedTranscripts: string[];
}
