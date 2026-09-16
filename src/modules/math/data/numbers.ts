// Number Recognition & Counting content — numbers 0-20.
//
// Each number generates a "recognize" item (spoken response: "What number
// is this?") for the full 0-20 range, and a "count" item (both spoken and
// tap response: "How many are there?") for 1-10 — dot arrays past 10 stop
// being quickly sub-itemizable for an early learner, so counting content
// is deliberately capped there this round; recognition covers the full
// range asked for.
//
// tapDistractors is authored directly (not derived), same "reasonable
// starting point, refine later" philosophy as modules/reading/data and
// modules/writing/data. For 6 and 9 specifically, the other is
// deliberately included as a distractor — the visual digit-shape
// confusion this pair represents can only be exercised through a tap
// choice, not a spoken transcript (see modules/adaptive/confusion.ts's
// KNOWN_MATH_CONFUSION_PAIRS and docs/MATH_NUMBER_DOMAIN.md).

import type { MathItem } from "../types";
import { mathSkillIdForItem } from "../../adaptive/skills.ts";

interface NumberEntry {
  value: number;
  word: string;
  accepted: string[];
  countable: boolean;
  tapDistractors?: [number, number];
}

const NUMBERS: NumberEntry[] = [
  { value: 0, word: "zero", accepted: ["0", "zero", "oh"], countable: false },
  { value: 1, word: "one", accepted: ["1", "one", "won"], countable: true, tapDistractors: [2, 3] },
  {
    value: 2,
    word: "two",
    accepted: ["2", "two", "too", "to"],
    countable: true,
    tapDistractors: [1, 3],
  },
  { value: 3, word: "three", accepted: ["3", "three"], countable: true, tapDistractors: [2, 4] },
  {
    value: 4,
    word: "four",
    accepted: ["4", "four", "for"],
    countable: true,
    tapDistractors: [3, 5],
  },
  { value: 5, word: "five", accepted: ["5", "five"], countable: true, tapDistractors: [4, 6] },
  // Visual confusion partner (9) deliberately included as a distractor.
  { value: 6, word: "six", accepted: ["6", "six"], countable: true, tapDistractors: [9, 5] },
  { value: 7, word: "seven", accepted: ["7", "seven"], countable: true, tapDistractors: [8, 6] },
  {
    value: 8,
    word: "eight",
    accepted: ["8", "eight", "ate"],
    countable: true,
    tapDistractors: [7, 9],
  },
  // Visual confusion partner (6) deliberately included as a distractor.
  { value: 9, word: "nine", accepted: ["9", "nine"], countable: true, tapDistractors: [6, 8] },
  { value: 10, word: "ten", accepted: ["10", "ten"], countable: true, tapDistractors: [9, 8] },
  { value: 11, word: "eleven", accepted: ["11", "eleven"], countable: false },
  { value: 12, word: "twelve", accepted: ["12", "twelve"], countable: false },
  { value: 13, word: "thirteen", accepted: ["13", "thirteen"], countable: false },
  { value: 14, word: "fourteen", accepted: ["14", "fourteen"], countable: false },
  { value: 15, word: "fifteen", accepted: ["15", "fifteen"], countable: false },
  { value: 16, word: "sixteen", accepted: ["16", "sixteen"], countable: false },
  // Verbal confusion partner of 7 ("seven"/"seventeen") — see
  // KNOWN_MATH_CONFUSION_PAIRS; caught via the same sibling-transcript
  // match Reading already uses, not new content here.
  { value: 17, word: "seventeen", accepted: ["17", "seventeen"], countable: false },
  { value: 18, word: "eighteen", accepted: ["18", "eighteen"], countable: false },
  { value: 19, word: "nineteen", accepted: ["19", "nineteen"], countable: false },
  { value: 20, word: "twenty", accepted: ["20", "twenty"], countable: false },
];

function recognizeItem(entry: NumberEntry, order: number): MathItem {
  return {
    id: `number-${entry.value}-recognize`,
    skillId: mathSkillIdForItem({ value: entry.value }),
    kind: "recognize",
    responseMode: "spoken",
    activityType: "math_speak_number",
    prompt: "What number is this?",
    label: String(entry.value),
    order,
    difficultyLevel: entry.value <= 10 ? 1 : 2,
    spokenText: entry.word,
    acceptedTranscripts: entry.accepted,
  };
}

function countSpokenItem(entry: NumberEntry, order: number): MathItem {
  return {
    id: `number-${entry.value}-count-spoken`,
    skillId: mathSkillIdForItem({ value: entry.value }),
    kind: "count",
    responseMode: "spoken",
    activityType: "math_count_quantity",
    prompt: "How many are there?",
    label: String(entry.value),
    quantity: { count: entry.value },
    order,
    difficultyLevel: 2,
    spokenText: entry.word,
    acceptedTranscripts: entry.accepted,
  };
}

function countTapItem(entry: NumberEntry, order: number): MathItem {
  const distractors = entry.tapDistractors ?? [entry.value - 1, entry.value + 1];
  // Fixed, authored order — no runtime shuffling, same as every other
  // registry's choice/option lists in this app.
  const choices = [...new Set([entry.value, ...distractors])].filter((n) => n >= 0).map(String);
  return {
    id: `number-${entry.value}-count-tap`,
    skillId: mathSkillIdForItem({ value: entry.value }),
    kind: "count",
    responseMode: "tap",
    activityType: "math_count_quantity",
    prompt: "How many are there? Tap the number.",
    label: String(entry.value),
    quantity: { count: entry.value },
    choices,
    order,
    difficultyLevel: 2,
    spokenText: entry.word,
    acceptedTranscripts: [],
  };
}

export const numberItems: MathItem[] = NUMBERS.flatMap((entry, i) => {
  const base = i * 30;
  const items = [recognizeItem(entry, base + 10)];
  if (entry.countable) {
    items.push(countSpokenItem(entry, base + 20), countTapItem(entry, base + 30));
  }
  return items;
});
