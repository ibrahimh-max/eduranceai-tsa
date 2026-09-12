// Reading Practice content — Stage 1: letters A–Z.
// order 10..260, difficultyLevel 1 throughout (see types.ts).

import type { ReadingItem } from "../types";
import { readingSkillIdForItem } from "../../adaptive/skills.ts";

const LETTERS: Array<{ letter: string; accepted: string[] }> = [
  { letter: "A", accepted: ["a", "ay", "eh"] },
  { letter: "B", accepted: ["b", "bee", "be"] },
  { letter: "C", accepted: ["c", "see", "sea", "cee"] },
  { letter: "D", accepted: ["d", "dee"] },
  { letter: "E", accepted: ["e", "ee"] },
  { letter: "F", accepted: ["f", "eff", "ef"] },
  { letter: "G", accepted: ["g", "jee", "gee"] },
  { letter: "H", accepted: ["h", "aitch", "eitch"] },
  { letter: "I", accepted: ["i", "eye", "ai"] },
  { letter: "J", accepted: ["j", "jay"] },
  { letter: "K", accepted: ["k", "kay"] },
  { letter: "L", accepted: ["l", "el", "ell"] },
  { letter: "M", accepted: ["m", "em"] },
  { letter: "N", accepted: ["n", "en"] },
  { letter: "O", accepted: ["o", "oh"] },
  { letter: "P", accepted: ["p", "pee"] },
  { letter: "Q", accepted: ["q", "cue", "queue"] },
  { letter: "R", accepted: ["r", "are", "ar"] },
  { letter: "S", accepted: ["s", "es", "ess"] },
  { letter: "T", accepted: ["t", "tee"] },
  { letter: "U", accepted: ["u", "you", "yoo"] },
  { letter: "V", accepted: ["v", "vee"] },
  { letter: "W", accepted: ["w", "double u", "dubya"] },
  { letter: "X", accepted: ["x", "ex", "eks"] },
  { letter: "Y", accepted: ["y", "why", "wy"] },
  { letter: "Z", accepted: ["z", "zee", "zed"] },
];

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
