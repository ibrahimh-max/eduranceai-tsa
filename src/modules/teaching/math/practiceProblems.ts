// Hardcoded Math practice content for the Teaching Screen scratchpad
// (EDURANCE.md Section 4.8 build step — "no content-library loading yet").
//
// Only `linear_equations` has authored content today. Every other Math
// concept in the roadmap has no practice set, so `hasMathTeachingContent`
// returns false for it and callers (roadmap/generator.ts, queue.tsx,
// teaching.tsx) fall back to a non-interactive card / redirect rather than
// inventing a "coming soon" placeholder.

import type { MathPracticeProblem } from "./stepClassifier";

const KEY_RULE = "Whatever you do to one side, do to the other.";
const HINT = "What's the first thing you need to undo on the side with x?";

const LINEAR_EQUATIONS_PROBLEMS: MathPracticeProblem[] = [
  {
    problemId: "lq_001",
    concept: "linear_equations",
    display: "3x + 6 = 15",
    intermediateSteps: ["3x = 9"],
    finalAnswer: "x = 3",
    keyRule: KEY_RULE,
    hint: HINT,
    errorTaxonomy: [
      {
        type: "sign_error",
        triggerPattern: "3x = 21",
        feedback: "Check what happens to the sign when a term crosses the equals sign.",
      },
      {
        type: "arithmetic_slip",
        triggerPattern: "3x = 10",
        feedback: "Your method is right — double-check that calculation.",
      },
      {
        type: "operation_confusion",
        triggerPattern: "x = 5",
        feedback: "You've changed the operation here — what are you trying to do to both sides?",
      },
    ],
  },
  {
    problemId: "lq_002",
    concept: "linear_equations",
    display: "2x - 4 = 10",
    intermediateSteps: ["2x = 14"],
    finalAnswer: "x = 7",
    keyRule: KEY_RULE,
    hint: HINT,
    errorTaxonomy: [
      {
        type: "sign_error",
        triggerPattern: "2x = 6",
        feedback: "Check what happens to the sign when a term crosses the equals sign.",
      },
      {
        type: "arithmetic_slip",
        triggerPattern: "2x = 13",
        feedback: "Your method is right — double-check that calculation.",
      },
      {
        type: "operation_confusion",
        triggerPattern: "x = 5",
        feedback: "You've changed the operation here — what are you trying to do to both sides?",
      },
    ],
  },
  {
    problemId: "lq_003",
    concept: "linear_equations",
    display: "5x + 3 = 28",
    intermediateSteps: ["5x = 25"],
    finalAnswer: "x = 5",
    keyRule: KEY_RULE,
    hint: HINT,
    errorTaxonomy: [
      {
        type: "sign_error",
        triggerPattern: "5x = 31",
        feedback: "Check what happens to the sign when a term crosses the equals sign.",
      },
      {
        type: "arithmetic_slip",
        triggerPattern: "5x = 24",
        feedback: "Your method is right — double-check that calculation.",
      },
      {
        type: "operation_confusion",
        triggerPattern: "x = 125",
        feedback: "You've changed the operation here — what are you trying to do to both sides?",
      },
    ],
  },
];

// Registry keyed by concept slug — the single source of truth for "does
// this concept have teaching content", read by roadmap/generator.ts,
// queue.tsx, and teaching.tsx alike.
const REGISTRY: Record<string, MathPracticeProblem[]> = {
  linear_equations: LINEAR_EQUATIONS_PROBLEMS,
};

export function hasMathTeachingContent(subject: string, concept: string): boolean {
  if (subject.toLowerCase() !== "mathematics") return false;
  return concept in REGISTRY;
}

export function getMathPracticeProblems(concept: string): MathPracticeProblem[] | null {
  return REGISTRY[concept] ?? null;
}

export type { MathPracticeProblem } from "./stepClassifier";
