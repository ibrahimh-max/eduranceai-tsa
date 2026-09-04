// Writing Practice content — Stage 2: digits 0–9.
// order 270..360, coordinates in the shared 0–100 viewBox (see types.ts).
// Same "reasonable starting shapes, refine from real attempt data" note
// as data/letters.ts.

import type { WritingItem } from "../types";
import { writingSkillIdForItem } from "../../adaptive/skills.ts";

const NUMBERS: Array<{ digit: string; strokes: string[] }> = [
  { digit: "0", strokes: ["M50,10 Q90,10 90,50 Q90,90 50,90 Q10,90 10,50 Q10,10 50,10"] },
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
  {
    digit: "5",
    strokes: ["M75,10 L25,10 L25,45 Q75,45 75,68 Q75,90 30,88"],
  },
  {
    digit: "6",
    strokes: ["M65,10 Q30,15 22,50 Q18,90 50,90 Q80,90 78,68 Q75,48 50,48 Q30,48 25,60"],
  },
  { digit: "7", strokes: ["M20,10 L80,10 L40,90"] },
  {
    digit: "8",
    strokes: [
      "M50,50 Q25,50 25,30 Q25,10 50,10 Q75,10 75,30 Q75,50 50,50 Q25,50 25,70 Q25,90 50,90 Q75,90 75,70 Q75,50 50,50",
    ],
  },
  {
    digit: "9",
    strokes: ["M55,50 Q30,50 30,30 Q30,10 55,10 Q80,10 80,32 Q80,50 55,50 L55,90"],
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
