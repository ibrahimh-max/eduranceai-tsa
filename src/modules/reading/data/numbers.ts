// Reading Practice content — Stage 2: numbers 0–9.
// order 270..360, difficultyLevel 2 throughout (see types.ts).
//
// `spokenText` is set explicitly here (unlike letters) because a bare
// digit is genuinely ambiguous for a TTS engine to read correctly on its
// own — "0" in particular is as likely to come out "oh" as "zero".

import type { ReadingItem } from "../types";
import { readingSkillIdForItem } from "../../adaptive/skills.ts";
import { spokenFormsFor } from "@/data/speech/spokenForms";

const NUMBERS: Array<{ digit: string; word: string }> = [
  { digit: "0", word: "zero" },
  { digit: "1", word: "one" },
  { digit: "2", word: "two" },
  { digit: "3", word: "three" },
  { digit: "4", word: "four" },
  { digit: "5", word: "five" },
  { digit: "6", word: "six" },
  { digit: "7", word: "seven" },
  { digit: "8", word: "eight" },
  { digit: "9", word: "nine" },
];

export const numberItems: ReadingItem[] = NUMBERS.map((entry, i) => ({
  id: `number-${entry.digit}`,
  skillId: readingSkillIdForItem({ type: "number", label: entry.digit }),
  level: "symbol_recognition",
  activityType: "speak_symbol",
  prompt: "What number is this?",
  prerequisiteSkillIds: [],
  type: "number",
  label: entry.digit,
  order: 530 + i * 10,
  difficultyLevel: 2,
  audio: {},
  spokenText: entry.word,
  acceptedTranscripts: [...spokenFormsFor("number", entry.digit)],
}));
