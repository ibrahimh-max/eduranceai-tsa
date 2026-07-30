// Math scratchpad step classifier — pure, UI-free logic for evaluating one
// line a student types while solving a linear equation. Mirrors the
// `errorTaxonomy` / `validStepSequences` shape from EDURANCE.md Section 4.8.
//
// Deliberately literal-match based (normalized-whitespace string compare),
// not a symbolic algebra engine — acceptable because content is hardcoded
// for exactly 3 problems today (EDURANCE.md Section 3.7/4.8 build step).
// Extending this to arbitrary teacher-authored problems would need a real
// equation parser; out of scope here.

export type StepErrorType =
  | "sign_error"
  | "operation_confusion"
  | "arithmetic_slip"
  | "unrecognised_step";

export interface ErrorTrigger {
  type: StepErrorType;
  /** Normalized (whitespace-stripped) form this trigger matches. */
  triggerPattern: string;
  feedback: string;
}

export interface MathPracticeProblem {
  problemId: string;
  concept: string;
  display: string;
  /** Ordered intermediate steps, NOT including the final answer. */
  intermediateSteps: string[];
  finalAnswer: string;
  errorTaxonomy: ErrorTrigger[];
  keyRule: string;
  hint: string;
}

export function normalizeStep(input: string): string {
  return input.replace(/\s+/g, "").toLowerCase();
}

export type StepClassification =
  | { kind: "correct_step" }
  | { kind: "correct_final" }
  | { kind: "skipped_working" }
  | { kind: "error"; errorType: StepErrorType; feedback: string };

const UNRECOGNISED_FEEDBACK =
  "I'm not sure what transformation you made — can you explain what you did to both sides?";

/**
 * Classifies one submitted line against the problem's next expected
 * intermediate step (`stepIndex`) and its final answer.
 *
 * `stepIndex` is how many intermediate steps the student has already
 * gotten right for this problem (0 = nothing correct yet).
 */
export function classifyStep(
  problem: MathPracticeProblem,
  rawInput: string,
  stepIndex: number,
): StepClassification {
  const input = normalizeStep(rawInput);

  if (input === normalizeStep(problem.finalAnswer)) {
    // Reached the answer without ever landing an intermediate step —
    // right answer, but the working wasn't shown.
    if (stepIndex === 0 && problem.intermediateSteps.length > 0) {
      return { kind: "skipped_working" };
    }
    return { kind: "correct_final" };
  }

  const expected = problem.intermediateSteps[stepIndex];
  if (expected && input === normalizeStep(expected)) {
    return { kind: "correct_step" };
  }

  const trigger = problem.errorTaxonomy.find(
    (t) => normalizeStep(t.triggerPattern) === input,
  );
  if (trigger) {
    return { kind: "error", errorType: trigger.type, feedback: trigger.feedback };
  }

  return { kind: "error", errorType: "unrecognised_step", feedback: UNRECOGNISED_FEEDBACK };
}
