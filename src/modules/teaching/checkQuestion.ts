// Shared "check question" shape — an Apply/Infer-level MCQ with per-wrong-
// option feedback, mirroring the question bank's own `wrong_answer_taxonomy`
// (Fix 1's resolveMisconception, evaluation.ts). Used by both the Science
// Teaching View's Zone 3 application question and the Social Studies
// Teaching View's Zone 3 inference question — the two are structurally
// identical, just named differently in EDURANCE.md Section 3.7.

export interface TeachingMCQOption {
  text: string;
  correct: boolean;
  /** Shown only when this WRONG option is picked. Unused when correct:true. */
  feedback?: string;
}

export interface TeachingCheckQuestion {
  prompt: string;
  options: TeachingMCQOption[];
  correctFeedback: string;
}
