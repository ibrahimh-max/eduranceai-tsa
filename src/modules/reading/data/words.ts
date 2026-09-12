// Reading Practice content — Stage 3: simple three-letter (CVC) words.
// order 370.., difficultyLevel 3 throughout (see types.ts).
//
// `acceptedTranscripts` is deliberately lean here — just the word itself
// plus a genuine, obvious homophone where one exists. This is a starting
// guess, not measured data; modules/reading/transcriptLog.ts records every
// transcript that fails to match so real variants from children's voices
// get added later instead of invented ahead of time (see types.ts).

import type { ReadingItem } from "../types";
import { readingSkillIdForItem } from "../../adaptive/skills.ts";

const WORDS: Array<{ word: string; accepted?: string[] }> = [
  { word: "cat" },
  { word: "sun", accepted: ["sun", "son"] },
  { word: "dog" },
  { word: "hat" },
  { word: "pig" },
  { word: "bus" },
  { word: "cup" },
  { word: "box" },
  { word: "red" },
  { word: "hen" },
  { word: "log" },
  { word: "mat" },
  { word: "run" },
  { word: "bag" },
  { word: "fan" },
];

export const wordItems: ReadingItem[] = WORDS.map((entry, i) => ({
  id: `word-${entry.word}`,
  skillId: readingSkillIdForItem({ type: "word", label: entry.word }),
  level: "word_recognition",
  activityType: "speak_word",
  prompt: "Read this word",
  prerequisiteSkillIds: [`reading.blend.${entry.word}`],
  type: "word",
  label: entry.word,
  order: 1050 + i * 10,
  difficultyLevel: 3,
  audio: {},
  acceptedTranscripts: entry.accepted ?? [entry.word],
}));
