// Diagnostic Question Bank — architecture only.
//
// The real question bank will be connected later (Supabase table or JSON
// import). Until then `loadQuestionBank()` returns an empty array so the
// engine renders its "Question Bank Coming Soon" empty state.
//
// The schema below matches the future backend contract exactly — the
// engine, renderer, progress tracker and submission pipeline all consume
// this shape today with zero content.

export type DiagnosticBoard = string;
export type DiagnosticGrade = number;
export type DiagnosticSubjectId = string;
export type DiagnosticTier = 1 | 2 | 3;

export type DiagnosticQuestionType = "mcq" | "fill_blank" | "one_word";

export type BloomLevel =
  | "remember"
  | "understand"
  | "apply"
  | "analyze"
  | "evaluate"
  | "create";

export type Difficulty = "easy" | "medium" | "hard";

export interface DiagnosticQuestion {
  question_id: string;
  board: DiagnosticBoard;
  grade: DiagnosticGrade;
  subject: DiagnosticSubjectId;
  tier: DiagnosticTier;
  concept: string;
  grade_band: string;
  bloom_level: BloomLevel;
  difficulty: Difficulty;
  question_type: DiagnosticQuestionType;
  question: string;
  /** MCQ only. */
  options?: string[];
  correct_answer: string;
  misconception_taxonomy?: string;
}

export interface DiagnosticSubject {
  id: DiagnosticSubjectId;
  name: string;
}

export interface QuestionBankQuery {
  board: DiagnosticBoard;
  grade: DiagnosticGrade;
}

export interface QuestionBank {
  subjects: DiagnosticSubject[];
  questions: DiagnosticQuestion[];
}

/**
 * Returns the question bank for a given board + grade.
 *
 * Empty by design — the real bank is wired in later. When the returned
 * `questions` array is empty, the diagnostic UI shows a graceful
 * "Question Bank Coming Soon" state and disables submission.
 */
export function loadQuestionBank(_q: QuestionBankQuery): QuestionBank {
  return {
    subjects: [],
    questions: [],
  };
}

export const DIAGNOSTIC_TIERS: readonly DiagnosticTier[] = [1, 2, 3] as const;

export function groupBySubjectAndTier(
  questions: DiagnosticQuestion[],
): Map<DiagnosticSubjectId, Map<DiagnosticTier, DiagnosticQuestion[]>> {
  const bySubject = new Map<
    DiagnosticSubjectId,
    Map<DiagnosticTier, DiagnosticQuestion[]>
  >();
  for (const q of questions) {
    let tierMap = bySubject.get(q.subject);
    if (!tierMap) {
      tierMap = new Map();
      bySubject.set(q.subject, tierMap);
    }
    const bucket = tierMap.get(q.tier) ?? [];
    bucket.push(q);
    tierMap.set(q.tier, bucket);
  }
  return bySubject;
}
