// Improvement engine — Diagnostic (Before) vs Assessment (After).
// Pure computation over already-stored placeholder data.

import { getConcept, questions as allQuestions } from "@/modules/content";
import type { BloomLevel, Question } from "@/modules/content/types";
import type { DiagnosticAnswer } from "@/modules/diagnostic";
import { generateReport } from "@/modules/reports";
import type { AssessmentAnswer, AssessmentResult } from "./engine";
import { gradeAnswer } from "./engine";

export interface ConceptComparison {
  conceptId: string;
  conceptName: string;
  beforePct: number;
  afterPct: number;
  deltaPct: number;
  mastered: boolean;
}

export interface BloomComparison {
  level: BloomLevel;
  label: string;
  beforePct: number;
  afterPct: number;
  deltaPct: number;
}

export interface ImprovementReport {
  hasDiagnostic: boolean;
  hasAssessment: boolean;
  beforePct: number;
  afterPct: number;
  overallImprovementPct: number;
  totalLearningTimeSec: number;
  diagnosticTimeSec: number;
  teachingTimeSec: number;
  assessmentTimeSec: number;
  concepts: ConceptComparison[];
  strongestImprovement: ConceptComparison | null;
  needsMorePractice: ConceptComparison[];
  conceptsMastered: ConceptComparison[];
  remainingConcepts: ConceptComparison[];
  bloom: BloomComparison[];
}

const BLOOM_LABEL: Record<BloomLevel, string> = {
  remember: "Remember",
  understand: "Understand",
  apply: "Apply",
  analyze: "Analyze",
  evaluate: "Evaluate",
  create: "Create",
};

function pct(correct: number, total: number): number {
  return total ? Math.round((correct / total) * 100) : 0;
}

/**
 * Build a Before-vs-After improvement report. Inputs come straight from the
 * placeholder stores — diagnostic answers and the graded assessment result.
 * The assessment questions are needed to re-derive per-concept and Bloom
 * splits since the AssessmentResult only carries per-concept totals.
 */
export function buildImprovementReport(args: {
  diagnosticAnswers: DiagnosticAnswer[];
  assessmentQuestions: Question[];
  assessmentAnswers: AssessmentAnswer[];
  assessment: AssessmentResult;
  /** Placeholder — minutes spent on the teaching lesson (mock). */
  teachingTimeSec?: number;
}): ImprovementReport {
  const {
    diagnosticAnswers,
    assessmentQuestions,
    assessmentAnswers,
    assessment,
    teachingTimeSec = 0,
  } = args;

  const hasDiagnostic = diagnosticAnswers.length > 0;
  const hasAssessment = assessment.total > 0;

  const diagnosticReport = hasDiagnostic
    ? generateReport(diagnosticAnswers)
    : null;

  const beforePct = diagnosticReport?.overallScore ?? 0;
  const afterPct = assessment.scorePct;
  const overallImprovementPct = afterPct - beforePct;

  // ---- Per-concept ----
  // Before: from diagnostic answers grouped by concept.
  const beforeByConcept = new Map<string, { correct: number; total: number }>();
  diagnosticAnswers.forEach((a) => {
    const b = beforeByConcept.get(a.conceptId) ?? { correct: 0, total: 0 };
    b.total += 1;
    if (a.correct) b.correct += 1;
    beforeByConcept.set(a.conceptId, b);
  });

  // After: from the assessment questions + answers.
  const afterByConcept = new Map<string, { correct: number; total: number }>();
  assessmentQuestions.forEach((q) => {
    const ans = assessmentAnswers.find((r) => r.questionId === q.id);
    const correct = ans && ans.response !== null && gradeAnswer(q, ans.response);
    const b = afterByConcept.get(q.conceptId) ?? { correct: 0, total: 0 };
    b.total += 1;
    if (correct) b.correct += 1;
    afterByConcept.set(q.conceptId, b);
  });

  const allConceptIds = new Set<string>([
    ...beforeByConcept.keys(),
    ...afterByConcept.keys(),
  ]);
  const concepts: ConceptComparison[] = Array.from(allConceptIds).map((id) => {
    const before = beforeByConcept.get(id);
    const after = afterByConcept.get(id);
    const beforePct = before ? pct(before.correct, before.total) : 0;
    const afterPct = after ? pct(after.correct, after.total) : beforePct;
    return {
      conceptId: id,
      // FIXME: mock catalog namespace mismatch — `id` comes from
      // DiagnosticAnswer.conceptId, a real question-bank slug, but
      // getConcept() resolves against @/modules/content's mock catalog, a
      // disjoint ID space — this always falls back to the raw id (`?? id`).
      conceptName: getConcept(id)?.name ?? id,
      beforePct,
      afterPct,
      deltaPct: afterPct - beforePct,
      mastered: afterPct >= 80,
    };
  });

  const strongestImprovement =
    [...concepts].sort((a, b) => b.deltaPct - a.deltaPct)[0] ?? null;

  const needsMorePractice = concepts
    .filter((c) => c.afterPct < 60 || c.deltaPct < 0)
    .sort((a, b) => a.afterPct - b.afterPct);

  const conceptsMastered = concepts.filter((c) => c.mastered);
  const remainingConcepts = concepts.filter((c) => !c.mastered);

  // ---- Bloom ----
  const bloomLevels: BloomLevel[] = ["remember", "understand", "apply"];
  const bloom: BloomComparison[] = bloomLevels.map((level) => {
    const beforeList = diagnosticAnswers.filter((a) => a.bloom === level);
    const beforeCorrect = beforeList.filter((a) => a.correct).length;
    const afterQs = assessmentQuestions.filter((q) => q.bloom === level);
    const afterCorrect = afterQs.filter((q) => {
      const ans = assessmentAnswers.find((r) => r.questionId === q.id);
      return ans && ans.response !== null && gradeAnswer(q, ans.response);
    }).length;
    const bPct = pct(beforeCorrect, beforeList.length);
    const aPct = pct(afterCorrect, afterQs.length);
    return {
      level,
      label: BLOOM_LABEL[level],
      beforePct: bPct,
      afterPct: aPct,
      deltaPct: aPct - bPct,
    };
  });

  // ---- Time ----
  const diagnosticTimeSec = diagnosticAnswers.reduce(
    (s, a) => s + a.timeTakenSec,
    0,
  );
  const assessmentTimeSec = assessment.timeTakenSec;
  const totalLearningTimeSec =
    diagnosticTimeSec + teachingTimeSec + assessmentTimeSec;

  return {
    hasDiagnostic,
    hasAssessment,
    beforePct,
    afterPct,
    overallImprovementPct,
    totalLearningTimeSec,
    diagnosticTimeSec,
    teachingTimeSec,
    assessmentTimeSec,
    concepts,
    strongestImprovement,
    needsMorePractice,
    conceptsMastered,
    remainingConcepts,
    bloom,
  };
}

// Silence unused-import if allQuestions ever becomes needed downstream.
export const _ASSESSMENT_QUESTION_POOL = allQuestions;
