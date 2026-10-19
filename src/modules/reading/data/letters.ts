// Reading Practice content — Stage 1: letters A–Z.
// order 10..260, difficultyLevel 1 throughout (see types.ts).

import type { ReadingItem } from "../types";
import { readingSkillIdForItem } from "../../adaptive/skills.ts";
import { spokenFormsFor } from "@/data/speech/spokenForms";

// Spoken forms ("bee", "see", "double u") live in ONE table,
// data/speech/spokenForms.ts, shared with lowercase letters.
const LETTERS = Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ", (letter) => ({
  letter,
  accepted: [...spokenFormsFor("letter", letter)],
}));

export const letterItems: ReadingItem[] = LETTERS.map((entry, i) => ({
  id: `letter-${entry.letter.toLowerCase()}`,
  skillId: readingSkillIdForItem({ type: "letter", label: entry.letter }),
  level: "symbol_recognition",
  activityType: "speak_symbol",
  prompt: "What letter is this?",
  prerequisiteSkillIds: [],
  type: "letter",
  label: entry.letter,
  order: 10 + i * 10,
  difficultyLevel: 1,
  audio: {},
  acceptedTranscripts: entry.accepted,
}));
