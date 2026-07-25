// Evaluation Engine — diagnostic adapter.
//
// Bridges the existing diagnostic evaluation output into the new engine's
// neutral input shape.
//
// This adapter is the whole reason the redesign required no change to the
// diagnostic module: the old engine keeps producing exactly what it always
// produced, and the translation to the new engine lives here. A second
// assessment type is added by writing a sibling of this file, not by
// widening anything upstream.

import type { AnsweredItem, ScoreAnalysisInput } from "../modules/score-analysis";
import type { AnswerEvaluation, DiagnosticEvaluation } from "@/modules/diagnostic/evaluation";

/**
 * Answers for questions no longer present in the bank are recorded by the
 * legacy engine with status "unknown". They carry no subject/concept
 * context that can be trusted, so they are excluded here rather than
 * polluting subject and concept aggregates.
 */
function toItem(answer: AnswerEvaluation): AnsweredItem | null {
  if (answer.status === "unknown") return null;
  return {
    questionId: answer.question_id,
    subjectId: answer.subject,
    conceptId: answer.concept,
    conceptName: answer.concept,
    status: answer.status,
  };
}

export function fromDiagnosticEvaluation(evaluation: DiagnosticEvaluation): ScoreAnalysisInput {
  const items: AnsweredItem[] = [];
  for (const answer of evaluation.answers) {
    const item = toItem(answer);
    if (item) items.push(item);
  }

  return {
    studentId: evaluation.student?.student_id ?? null,
    board: evaluation.student?.board ?? null,
    grade: evaluation.student?.grade ?? null,
    items,
    totalQuestions: evaluation.totalQuestions,
    completionTimeSec: evaluation.completionTimeSec,
  };
}
