// Writing Practice content — Stage 2: digits 0–9.
// order 270..360, coordinates in the shared 0–100 viewBox (see types.ts).
// Same "reasonable starting shapes, refine from real attempt data" note
// as data/letters.ts.

import type { WritingItem } from "../types";
import { writingSkillIdForItem } from "../../adaptive/skills.ts";

const NUMBERS: Array<{ digit: string; strokes: string[] }> = [
  // Zero is a NARROWER oval than the letter O (it used to be O's exact path),
  // counter-clockwise from the top.
  { digit: "0", strokes: ["M50,10 Q24,10 24,50 Q24,90 50,90 Q76,90 76,50 Q76,10 50,10"] },
  { digit: "1", strokes: ["M35,25 L50,10 L50,90"] },
  {
    digit: "2",
    strokes: ["M20,25 Q20,10 50,10 Q80,10 80,30 Q80,50 50,65 L20,90 L80,90"],
  },
  {
    digit: "3",
    strokes: ["M25,15 Q75,10 75,30 Q75,48 45,50 Q75,52 75,70 Q75,90 25,85"],
  },
  { digit: "4", strokes: ["M60,10 L20,60 L80,60", "M60,10 L60,90"] },
  // Down, round the belly, then the flat top ("hat") last.
  {
    digit: "5",
    strokes: ["M28,10 L26,45 Q76,40 74,68 Q72,92 30,86", "M28,10 L74,10"],
  },
  {
    digit: "6",
    strokes: ["M65,10 Q30,15 22,50 Q18,90 50,90 Q80,90 78,68 Q75,48 50,48 Q30,48 25,60"],
  },
  { digit: "7", strokes: ["M20,10 L80,10 L40,90"] },
  {
    digit: "8",
    strokes: [
      // Starts at the top like an S, then back up to close.
      "M72,22 Q66,10 50,10 Q28,10 28,29 Q28,46 50,50 Q74,54 74,71 Q74,90 50,90 Q26,90 26,71 Q26,54 50,50 Q72,46 72,29 L72,22",
    ],
  },
  {
    digit: "9",
    // Circle back from the top right, close the loop, then pull straight
    // down the RIGHT side (the stem used to drop from the loop's middle).
    strokes: ["M76,24 Q70,10 52,10 Q28,10 28,31 Q28,52 52,52 Q76,52 76,30 L76,90"],
  },
];

export const numberItems: WritingItem[] = NUMBERS.map((entry, i) => ({
  id: `number-${entry.digit}`,
  skillId: writingSkillIdForItem({ kind: "number", label: entry.digit }),
  kind: "number",
  label: entry.digit,
  order: 270 + i * 10,
  strokes: entry.strokes.map((path) => ({ path })),
}));
