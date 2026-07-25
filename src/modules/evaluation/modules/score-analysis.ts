// Evaluation Engine — Score Analysis.
//
// Single responsibility: turn a set of answered items into a normalised
// score picture. It knows nothing about classes, boards or careers.
//
// The input is deliberately NOT the diagnostic module's own evaluation
// shape. Keeping a neutral input means a future assessment type (unit test,
// mock board paper, adaptive retest) can feed the same engine by writing a
// small adapter, without the engine growing a dependency on the diagnostic
// module or the diagnostic module being modified.

import { round } from "../types";
import type {
  BoardId,
  ConceptId,
  GradeId,
  Percentage,
  SubjectId,
} from "../types";

export type ItemStatus = "correct" | "incorrect" | "skipped";

/** One evaluated question, stripped of everything the score doesn't need. */
export interface AnsweredItem {
  readonly questionId: string;
  readonly subjectId: SubjectId;
  readonly conceptId: ConceptId | null;
  readonly conceptName?: string | null;
  readonly status: ItemStatus;
}

export interface ScoreAnalysisInput {
  readonly studentId: string | null;
  readonly board: BoardId | null;
  readonly grade: GradeId | null;
  readonly items: readonly AnsweredItem[];
  /**
   * Total questions served. Defaults to `items.length`; supply explicitly
   * when a diagnostic was abandoned and unserved questions must still count
   * against the denominator.
   */
  readonly totalQuestions?: number;
  readonly completionTimeSec?: number;
}

export interface SubjectScore {
  readonly subjectId: SubjectId;
  readonly total: number;
  readonly attempted: number;
  readonly correct: number;
  readonly incorrect: number;
  readonly skipped: number;
  /** correct / total. */
  readonly percentage: Percentage;
  /** correct / attempted. */
  readonly accuracy: Percentage;
}

export interface ConceptScore {
  readonly conceptId: ConceptId;
  readonly conceptName: string;
  readonly subjectId: SubjectId;
  readonly attempted: number;
  readonly correct: number;
  readonly incorrect: number;
  readonly accuracy: Percentage;
}

export interface ScoreAnalysis {
  readonly studentId: string | null;
  readonly board: BoardId | null;
  readonly grade: GradeId | null;

  readonly totalQuestions: number;
  readonly answeredQuestions: number;
  readonly unansweredQuestions: number;
  readonly correctAnswers: number;
  readonly incorrectAnswers: number;

  /** correct / total. The canonical figure every other dimension compares. */
  readonly overallPercentage: Percentage;
  /** correct / attempted. */
  readonly accuracy: Percentage;
  readonly completionTimeSec: number;

  readonly subjects: readonly SubjectScore[];
  readonly concepts: readonly ConceptScore[];
}

function percentage(numerator: number, denominator: number, decimals: number): Percentage {
  if (denominator <= 0) return 0;
  return round((numerator / denominator) * 100, decimals);
}

export const EMPTY_SCORE_ANALYSIS: ScoreAnalysis = {
  studentId: null,
  board: null,
  grade: null,
  totalQuestions: 0,
  answeredQuestions: 0,
  unansweredQuestions: 0,
  correctAnswers: 0,
  incorrectAnswers: 0,
  overallPercentage: 0,
  accuracy: 0,
  completionTimeSec: 0,
  subjects: [],
  concepts: [],
};

/**
 * Pure, total function: any input — including an empty one — yields a valid
 * ScoreAnalysis. Never throws, never returns partial objects.
 */
export function analyzeScore(
  input: ScoreAnalysisInput,
  options?: { decimals?: number },
): ScoreAnalysis {
  const decimals = options?.decimals ?? 2;
  const items = input.items ?? [];

  const totalQuestions = Math.max(input.totalQuestions ?? items.length, 0);

  let correctAnswers = 0;
  let incorrectAnswers = 0;
  for (const item of items) {
    if (item.status === "correct") correctAnswers += 1;
    else if (item.status === "incorrect") incorrectAnswers += 1;
  }
  const answeredQuestions = correctAnswers + incorrectAnswers;

  return {
    studentId: input.studentId ?? null,
    board: input.board ?? null,
    grade: input.grade ?? null,
    totalQuestions,
    answeredQuestions,
    unansweredQuestions: Math.max(0, totalQuestions - answeredQuestions),
    correctAnswers,
    incorrectAnswers,
    overallPercentage: percentage(correctAnswers, totalQuestions, decimals),
    accuracy: percentage(correctAnswers, answeredQuestions, decimals),
    completionTimeSec: Math.max(0, input.completionTimeSec ?? 0),
    subjects: aggregateSubjects(items, decimals),
    concepts: aggregateConcepts(items, decimals),
  };
}

interface SubjectAccumulator {
  total: number;
  correct: number;
  incorrect: number;
  skipped: number;
}

function aggregateSubjects(
  items: readonly AnsweredItem[],
  decimals: number,
): SubjectScore[] {
  const bySubject = new Map<SubjectId, SubjectAccumulator>();

  for (const item of items) {
    const acc = bySubject.get(item.subjectId) ?? {
      total: 0,
      correct: 0,
      incorrect: 0,
      skipped: 0,
    };
    acc.total += 1;
    if (item.status === "correct") acc.correct += 1;
    else if (item.status === "incorrect") acc.incorrect += 1;
    else acc.skipped += 1;
    bySubject.set(item.subjectId, acc);
  }

  const out: SubjectScore[] = [];
  for (const [subjectId, acc] of bySubject) {
    const attempted = acc.correct + acc.incorrect;
    out.push({
      subjectId,
      total: acc.total,
      attempted,
      correct: acc.correct,
      incorrect: acc.incorrect,
      skipped: acc.skipped,
      percentage: percentage(acc.correct, acc.total, decimals),
      accuracy: percentage(acc.correct, attempted, decimals),
    });
  }
  return out.sort((a, b) => a.subjectId.localeCompare(b.subjectId));
}

interface ConceptAccumulator {
  conceptName: string;
  subjectId: SubjectId;
  correct: number;
  incorrect: number;
}

function aggregateConcepts(
  items: readonly AnsweredItem[],
  decimals: number,
): ConceptScore[] {
  const byConcept = new Map<ConceptId, ConceptAccumulator>();

  for (const item of items) {
    if (!item.conceptId) continue;
    // Skips carry no evidence about mastery either way, so they are
    // excluded from concept accuracy rather than counted as failures.
    if (item.status === "skipped") continue;

    const acc = byConcept.get(item.conceptId) ?? {
      conceptName: item.conceptName ?? item.conceptId,
      subjectId: item.subjectId,
      correct: 0,
      incorrect: 0,
    };
    if (item.status === "correct") acc.correct += 1;
    else acc.incorrect += 1;
    byConcept.set(item.conceptId, acc);
  }

  const out: ConceptScore[] = [];
  for (const [conceptId, acc] of byConcept) {
    const attempted = acc.correct + acc.incorrect;
    out.push({
      conceptId,
      conceptName: acc.conceptName,
      subjectId: acc.subjectId,
      attempted,
      correct: acc.correct,
      incorrect: acc.incorrect,
      accuracy: percentage(acc.correct, attempted, decimals),
    });
  }
  return out.sort((a, b) => a.conceptId.localeCompare(b.conceptId));
}
