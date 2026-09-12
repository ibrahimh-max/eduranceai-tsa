import type { ReadingItem } from "../types";

const SENTENCES = [
  ["i-see-a-cat", "I see a cat.", "cat"],
  ["the-dog-can-run", "The dog can run.", "dog"],
  ["the-sun-is-up", "The sun is up.", "sun"],
  ["a-pig-is-big", "A pig is big.", "pig"],
] as const;

export const sentenceItems: ReadingItem[] = SENTENCES.map(([slug, sentence, focus], i) => ({
  id: `sentence-${slug}`,
  skillId: `reading.fluency.${slug}`,
  level: "early_fluency",
  activityType: "simple_sentence_reading",
  type: "sentence",
  label: sentence,
  prompt: "Read the little sentence",
  prerequisiteSkillIds: [`reading.word.cvc.${focus}`],
  order: 1200 + i * 10,
  difficultyLevel: 6,
  audio: {},
  acceptedTranscripts: [sentence],
}));
