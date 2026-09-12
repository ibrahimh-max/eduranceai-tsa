// Reading Practice content — Stage 2: numbers 0–9.
// order 270..360, difficultyLevel 2 throughout (see types.ts).
//
// `spokenText` is set explicitly here (unlike letters) because a bare
// digit is genuinely ambiguous for a TTS engine to read correctly on its
// own — "0" in particular is as likely to come out "oh" as "zero".

import type { ReadingItem } from "../types";
import { readingSkillIdForItem } from "../../adaptive/skills.ts";

const NUMBERS: Array<{ digit: string; word: string; accepted: string[] }> = [
  { digit: "0", word: "zero", accepted: ["0", "zero", "oh"] },
  { digit: "1", word: "one", accepted: ["1", "one", "won"] },
  { digit: "2", word: "two", accepted: ["2", "two", "too", "to"] },
  { digit: "3", word: "three", accepted: ["3", "three"] },
  { digit: "4", word: "four", accepted: ["4", "four", "for"] },
  { digit: "5", word: "five", accepted: ["5", "five"] },
  { digit: "6", word: "six", accepted: ["6", "six"] },
  { digit: "7", word: "seven", accepted: ["7", "seven"] },
  { digit: "8", word: "eight", accepted: ["8", "eight", "ate"] },
  { digit: "9", word: "nine", accepted: ["9", "nine"] },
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
  acceptedTranscripts: entry.accepted,
}));
