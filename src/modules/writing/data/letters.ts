// Writing Practice content — Stage 1: uppercase letters A–Z.
// order 10..260, coordinates in the shared 0–100 viewBox (see types.ts).
//
// Stroke breakdowns follow common children's-handwriting teaching order
// where one exists (e.g. "A" = left diagonal, right diagonal, crossbar).
// Every stroke starts at the top and circles go counter-clockwise (left
// first), as in standard school print (checked against the preview sheet,
// docs/launch-checks/writing-traces.png; scripts/writing-trace-sheet.ts).
// This is a first-pass authored set, not a typographically exact one —
// good enough to trace and recognize, not calligraphy. Treat it the same
// way as the /reading word list: a reasonable starting point a handwriting
// curriculum designer can refine later, informed by
// writing_failed_attempt_log once there's real attempt data (see
// docs/phase-12-writing-practice.md).

import type { WritingItem } from "../types";
import { writingSkillIdForItem } from "../../adaptive/skills.ts";

const LETTERS: Array<{ letter: string; strokes: string[] }> = [
  { letter: "A", strokes: ["M50,10 L20,90", "M50,10 L80,90", "M32,58 L68,58"] },
  {
    letter: "B",
    strokes: [
      "M25,10 L25,90",
      "M25,10 Q65,10 65,28 Q65,46 25,46",
      "M25,46 Q68,46 68,68 Q68,90 25,90",
    ],
  },
  { letter: "C", strokes: ["M75,20 Q30,10 20,50 Q30,90 75,80"] },
  { letter: "D", strokes: ["M25,10 L25,90", "M25,10 Q75,10 75,50 Q75,90 25,90"] },
  {
    letter: "E",
    strokes: ["M25,10 L25,90", "M25,10 L75,10", "M25,50 L65,50", "M25,90 L75,90"],
  },
  { letter: "F", strokes: ["M25,10 L25,90", "M25,10 L75,10", "M25,50 L65,50"] },
  { letter: "G", strokes: ["M75,25 Q30,10 20,50 Q30,90 78,80 L78,55 L55,55"] },
  { letter: "H", strokes: ["M25,10 L25,90", "M75,10 L75,90", "M25,50 L75,50"] },
  { letter: "I", strokes: ["M50,10 L50,90"] },
  { letter: "J", strokes: ["M60,10 L60,70 Q60,90 40,90 Q22,90 22,72"] },
  { letter: "K", strokes: ["M25,10 L25,90", "M75,10 L25,50", "M25,50 L75,90"] },
  { letter: "L", strokes: ["M25,10 L25,90", "M25,90 L75,90"] },
  // M and N: the first line is pulled DOWN from the top, then from the top
  // again (they used to start at the bottom).
  { letter: "M", strokes: ["M20,10 L20,90", "M20,10 L50,55 L80,10 L80,90"] },
  { letter: "N", strokes: ["M20,10 L20,90", "M20,10 L80,90 L80,10"] },
  // Counter-clockwise from the top (it used to go clockwise).
  {
    letter: "O",
    strokes: ["M50,10 Q10,10 10,50 Q10,90 50,90 Q90,90 90,50 Q90,10 50,10"],
  },
  { letter: "P", strokes: ["M25,10 L25,90", "M25,10 Q70,10 70,30 Q70,50 25,50"] },
  {
    letter: "Q",
    strokes: ["M50,10 Q10,10 10,50 Q10,90 50,90 Q90,90 90,50 Q90,10 50,10", "M60,65 L85,90"],
  },
  {
    letter: "R",
    strokes: ["M25,10 L25,90", "M25,10 Q70,10 70,30 Q70,50 25,50", "M45,50 L80,90"],
  },
  {
    letter: "S",
    strokes: [
      "M75,20 Q75,10 50,10 Q25,10 25,28 Q25,45 50,50 Q75,55 75,72 Q75,90 50,90 Q25,90 25,80",
    ],
  },
  { letter: "T", strokes: ["M20,10 L80,10", "M50,10 L50,90"] },
  { letter: "U", strokes: ["M25,10 L25,65 Q25,90 50,90 Q75,90 75,65 L75,10"] },
  { letter: "V", strokes: ["M20,10 L50,90 L80,10"] },
  { letter: "W", strokes: ["M15,10 L32,90 L50,45 L68,90 L85,10"] },
  { letter: "X", strokes: ["M20,10 L80,90", "M80,10 L20,90"] },
  // Both arms slant DOWN to the middle, then the stem.
  { letter: "Y", strokes: ["M20,10 L50,50", "M80,10 L50,50 L50,90"] },
  { letter: "Z", strokes: ["M20,10 L80,10 L20,90 L80,90"] },
];

export const letterItems: WritingItem[] = LETTERS.map((entry, i) => ({
  id: `letter-${entry.letter.toLowerCase()}`,
  skillId: writingSkillIdForItem({ kind: "letter", label: entry.letter }),
  kind: "letter",
  label: entry.letter,
  order: 10 + i * 10,
  strokes: entry.strokes.map((path) => ({ path })),
}));
