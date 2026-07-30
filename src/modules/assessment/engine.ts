// Assessment engine — placeholder-only. Grades a student's answer for each
// supported QuestionType and computes overall + concept-wise performance.

import {
  concepts,
  getConcept,
  getQuestionsForConcept,
  questions as allQuestions,
} from "@/modules/content";
import type { Question } from "@/modules/content/types";

export interface AssessmentAnswer {
  questionId: string;
  /** Shape mirrors Question.correctAnswer for the given type. */
  response: string | string[] | Record<string, string> | null;
  timeSpentSec: number;
}

export interface ConceptPerformance {
  conceptId: string;
  conceptName: string;
  total: number;
  correct: number;
  accuracyPct: number;
}

export interface AssessmentResult {
  total: number;
  correct: number;
  incorrect: number;
  skipped: number;
  scorePct: number;
  accuracyPct: number;
  timeTakenSec: number;
  xpEarned: number;
  coinsEarned: number;
  perConcept: ConceptPerformance[];
  breakdown: {
    questionId: string;
    correct: boolean;
    skipped: boolean;
  }[];
}

/**
 * Pick questions for a lesson's assessment. We prefer questions tagged to
 * the concept itself, then fall back to sibling concepts in the same
 * chapter, then to any placeholder question. All placeholder data.
 */
export function pickAssessmentQuestions(
  conceptId: string | undefined,
  limit = 6,
): Question[] {
  // FIXME: mock catalog namespace mismatch — conceptId here may be a real
  // question-bank slug (e.g. "linear_equations"), but getConcept/concepts
  // resolve against @/modules/content's mock catalog, a disjoint ID space.
  // getConcept(realSlug) silently returns undefined; do not re-enable a
  // caller of this function against real data without fixing the source.
  const primary = conceptId ? getQuestionsForConcept(conceptId) : [];
  const chapterId = conceptId ? getConcept(conceptId)?.chapterId : undefined;
  const chapterConceptIds = new Set(
    concepts.filter((c) => c.chapterId === chapterId).map((c) => c.id),
  );
  const sibling = allQuestions.filter(
    (q) => chapterConceptIds.has(q.conceptId) && !primary.includes(q),
  );
  const fallback = allQuestions.filter(
    (q) => !primary.includes(q) && !sibling.includes(q),
  );
  const merged = [...primary, ...sibling, ...fallback];
  // Dedupe (safety) and cap.
  const seen = new Set<string>();
  const out: Question[] = [];
  for (const q of merged) {
    if (seen.has(q.id)) continue;
    seen.add(q.id);
    out.push(q);
    if (out.length >= limit) break;
  }
  return out;
}

/** True if the student's response exactly matches the correct answer. */
export function gradeAnswer(q: Question, response: AssessmentAnswer["response"]): boolean {
  if (response === null || response === undefined) return false;
  const correct = q.correctAnswer;
  if (typeof correct === "string") {
    return typeof response === "string" && response === correct;
  }
  if (Array.isArray(correct)) {
    if (!Array.isArray(response) || response.length !== correct.length) return false;
    // For drag_drop treat as unordered set; for sort/order treat as ordered.
    if (q.type === "drag_drop") {
      const a = new Set(correct);
      const b = new Set(response);
      if (a.size !== b.size) return false;
      for (const v of a) if (!b.has(v)) return false;
      return true;
    }
    return correct.every((v, i) => response[i] === v);
  }
  // Record<string, string> — match
  if (typeof response !== "object" || Array.isArray(response)) return false;
  const keys = Object.keys(correct);
  return keys.every((k) => (response as Record<string, string>)[k] === correct[k]);
}

export function gradeAssessment(
  qs: Question[],
  answers: AssessmentAnswer[],
  totalTimeSec: number,
): AssessmentResult {
  const breakdown = qs.map((q) => {
    const ans = answers.find((a) => a.questionId === q.id);
    const skipped = !ans || ans.response === null;
    const correct = !skipped && gradeAnswer(q, ans!.response);
    return { questionId: q.id, correct, skipped };
  });

  const total = qs.length;
  const correct = breakdown.filter((b) => b.correct).length;
  const skipped = breakdown.filter((b) => b.skipped).length;
  const incorrect = total - correct - skipped;
  const attempted = total - skipped;
  const scorePct = total ? Math.round((correct / total) * 100) : 0;
  const accuracyPct = attempted ? Math.round((correct / attempted) * 100) : 0;

  // Per-concept aggregation.
  const conceptMap = new Map<string, { total: number; correct: number }>();
  qs.forEach((q, i) => {
    const bucket = conceptMap.get(q.conceptId) ?? { total: 0, correct: 0 };
    bucket.total += 1;
    if (breakdown[i].correct) bucket.correct += 1;
    conceptMap.set(q.conceptId, bucket);
  });
  const perConcept: ConceptPerformance[] = Array.from(conceptMap.entries()).map(
    ([conceptId, v]) => ({
      conceptId,
      // FIXME: mock catalog namespace mismatch — see note above. For a real
      // bank slug this always falls back to the raw id (`?? conceptId`).
      conceptName: getConcept(conceptId)?.name ?? conceptId,
      total: v.total,
      correct: v.correct,
      accuracyPct: v.total ? Math.round((v.correct / v.total) * 100) : 0,
    }),
  );

  // Placeholder XP/coins rules.
  const xpEarned = correct * 20 + (scorePct >= 80 ? 30 : 0);
  const coinsEarned = correct * 5;

  return {
    total,
    correct,
    incorrect,
    skipped,
    scorePct,
    accuracyPct,
    timeTakenSec: totalTimeSec,
    xpEarned,
    coinsEarned,
    perConcept,
    breakdown,
  };
}
