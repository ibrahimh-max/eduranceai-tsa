// Hardcoded Science teaching content (EDURANCE.md Section 3.7 "RIGHT PANEL
// — SCIENCE" build step — content authored as data, not hardcoded in
// components, same reasoning as math/practiceProblems.ts).
//
// Only `electricity` (Physical Science) and `life_processes` (Biological
// Science) have authored content today — both real SSC Grade 10 slugs with
// existing bank questions. Every other Science concept has no entry, so
// `hasScienceTeachingContent` returns false and callers fall back to a
// non-interactive roadmap card, same pattern as Math.

import type { TeachingCheckQuestion } from "../checkQuestion";

export interface ConceptVisualStep {
  label: string;
  caption: string;
}

export interface ConceptVisual {
  kind: "labeled_flow" | "comparison_table";
  title: string;
  /** labeled_flow: an ordered row of labeled boxes, connected by arrows —
   *  CSS flex, no image assets or SVG library. */
  steps?: ConceptVisualStep[];
  /** comparison_table: alternative visual for concepts framed as a compare. */
  columns?: string[];
  rows?: string[][];
}

export interface ScienceConceptContent {
  concept: string;
  subject: "physical_science" | "biological_science";
  title: string;
  /** Zone 1 — concept visual. */
  visual: ConceptVisual;
  /** Zone 2 — reveal statements, one at a time. Each short and standalone. */
  statements: string[];
  /** Zone 3 — application question (BTL Apply, not recall). */
  application: TeachingCheckQuestion;
}

const ELECTRICITY: ScienceConceptContent = {
  concept: "electricity",
  subject: "physical_science",
  title: "Ohm's Law",
  visual: {
    kind: "labeled_flow",
    title: "A simple circuit",
    steps: [
      { label: "🔋 Battery (V)", caption: "Pushes charge around the circuit" },
      { label: "🔌 Resistor (R)", caption: "Opposes the flow of current" },
      { label: "📟 Ammeter (I)", caption: "Measures the current flowing" },
    ],
  },
  statements: [
    "Electric current (I) is the flow of charge through a circuit, measured in amperes (A).",
    "Voltage (V) is what pushes that charge around the circuit — like pressure in a pipe.",
    "Resistance (R) is anything in the circuit that opposes the flow of current.",
    "Ohm's Law ties them together: V = I × R.",
  ],
  application: {
    prompt:
      "A circuit has a fixed resistance. If you double the voltage across it, what happens to the current?",
    options: [
      {
        text: "It doubles",
        correct: true,
      },
      {
        text: "It stays the same",
        correct: false,
        feedback:
          "If current stayed the same while voltage changed, resistance would have to change too — but the resistance here is fixed.",
      },
      {
        text: "It is halved",
        correct: false,
        feedback:
          "That would happen if voltage went down, not up. Try applying V = I × R again.",
      },
      {
        text: "It becomes zero",
        correct: false,
        feedback: "Current only drops to zero if the circuit is broken — increasing voltage doesn't do that.",
      },
    ],
    correctFeedback:
      "Right — Ohm's Law means current is directly proportional to voltage when resistance stays the same.",
  },
};

const LIFE_PROCESSES: ScienceConceptContent = {
  concept: "life_processes",
  subject: "biological_science",
  title: "How Your Body Moves Oxygen and Food",
  visual: {
    kind: "labeled_flow",
    title: "The circulation loop",
    steps: [
      { label: "🫁 Lungs", caption: "Oxygen enters the blood" },
      { label: "❤️ Heart", caption: "Pumps blood around the body" },
      { label: "💪 Body cells", caption: "Use oxygen, produce carbon dioxide" },
    ],
  },
  statements: [
    "Your heart is a pump that pushes blood all around your body, non-stop.",
    "Blood picks up oxygen in the lungs and carries it to every cell in your body.",
    "Cells use that oxygen to release energy from food — and produce carbon dioxide as waste.",
    "Blood carries that carbon dioxide back to the lungs, where you breathe it out.",
  ],
  application: {
    prompt:
      "When you exercise, your muscles work harder and need more energy. What would you expect to happen to your heart rate?",
    options: [
      { text: "It increases", correct: true },
      {
        text: "It decreases",
        correct: false,
        feedback: "A slower heart would deliver less oxygen — the opposite of what hard-working muscles need.",
      },
      {
        text: "It stays exactly the same",
        correct: false,
        feedback:
          "The body actually responds to demand — think about what your muscles need more of when they work harder.",
      },
      {
        text: "It stops until you rest",
        correct: false,
        feedback: "Your heart never stops while you're alive — it adjusts its speed instead.",
      },
    ],
    correctFeedback:
      "Right — working muscles need more oxygen to release more energy, so the heart pumps faster to deliver it.",
  },
};

const REGISTRY: Record<string, ScienceConceptContent> = {
  electricity: ELECTRICITY,
  life_processes: LIFE_PROCESSES,
};

export function hasScienceTeachingContent(subject: string, concept: string): boolean {
  const s = subject.toLowerCase();
  if (!s.includes("physical") && !s.includes("bio")) return false;
  return concept in REGISTRY;
}

export function getScienceContent(concept: string): ScienceConceptContent | null {
  return REGISTRY[concept] ?? null;
}
