import type { ReadingItem } from "../types";

export const BLEND_WORDS = [
  "cat",
  "sun",
  "dog",
  "hat",
  "pig",
  "bus",
  "cup",
  "box",
  "red",
  "hen",
  "log",
  "mat",
  "run",
  "bag",
  "fan",
] as const;

export const blendItems: ReadingItem[] = BLEND_WORDS.map((word, i) => ({
  id: `blend-${word}`,
  skillId: `reading.blend.${word}`,
  level: "simple_blending",
  activityType: "blend_word",
  type: "blend",
  label: word.split("").join(" · "),
  spokenText: word,
  prompt: "Blend the sounds together",
  prerequisiteSkillIds: [...new Set([...word].map((letter) => `reading.sound.${letter}` as const))],
  order: 900 + i * 10,
  difficultyLevel: 4,
  audio: {},
  acceptedTranscripts: [word],
}));
