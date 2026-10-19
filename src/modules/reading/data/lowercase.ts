import type { ReadingItem } from "../types";
import { spokenFormsFor } from "@/data/speech/spokenForms";

export const lowercaseItems: ReadingItem[] = Array.from(
  "abcdefghijklmnopqrstuvwxyz",
  (letter, i) => ({
    id: `lowercase-${letter}`,
    skillId: `reading.letter.lowercase.${letter}`,
    level: "symbol_recognition",
    activityType: "speak_symbol",
    type: "letter",
    label: letter,
    prompt: "What letter is this?",
    prerequisiteSkillIds: [`reading.letter.uppercase.${letter.toUpperCase()}`],
    order: 270 + i * 10,
    difficultyLevel: 2,
    audio: {},
    acceptedTranscripts: [...spokenFormsFor("letter", letter)],
  }),
);
