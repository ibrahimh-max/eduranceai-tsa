// Evaluation Engine — diagnostic adapter.
//
// Bridges the existing diagnostic output into the new engine's neutral input
// shape. This adapter is the whole reason the redesign required no change to
// the diagnostic module: the old engine keeps producing exactly what it
// always produced, and the translation lives here. A second assessment type
// is added by writing a sibling of this file, not by widening anything
// upstream.
//
// Taxonomy metadata on questions (conceptId, chapterId, skillId, …) is
// OPTIONAL everywhere below. When present it is used; when absent the
// adapter falls back to the legacy `concept` string, which is exactly the
// behaviour that shipped before. A partially tagged question bank is valid.

import type { AnsweredItem, ScoreAnalysisInput } from "../modules/score-analysis";
import type { ConceptGraph, ConceptNode, SkillNode } from "../ports";
import type { AnswerEvaluation, DiagnosticEvaluation } from "@/modules/diagnostic/evaluation";
import type { DiagnosticQuestion } from "@/modules/diagnostic/bank";
import type { LearningMRI } from "@/modules/diagnostic/mri";

/** Index questions by id so per-answer enrichment stays O(1). */
function indexQuestions(
  questions: readonly DiagnosticQuestion[] | undefined,
): ReadonlyMap<string, DiagnosticQuestion> {
  const map = new Map<string, DiagnosticQuestion>();
  for (const q of questions ?? []) map.set(q.question_id, q);
  return map;
}

/**
 * Resolve the concept identity for one answer.
 *
 * Priority: tagged `conceptId` → the legacy `concept` string → null. The
 * legacy path is what every currently shipped question uses, so untagged
 * banks behave precisely as before.
 */
function resolveConcept(
  answer: AnswerEvaluation,
  question: DiagnosticQuestion | undefined,
): { conceptId: string | null; conceptName: string | null } {
  const conceptId = question?.conceptId ?? answer.concept ?? question?.concept ?? null;
  if (!conceptId) return { conceptId: null, conceptName: null };

  const conceptName = question?.conceptName ?? question?.concept ?? answer.concept ?? conceptId;
  return { conceptId, conceptName };
}

/**
 * Answers for questions no longer present in the bank are recorded by the
 * legacy engine with status "unknown". They carry no subject/concept context
 * that can be trusted, so they are excluded rather than polluting subject
 * and concept aggregates.
 */
function toItem(
  answer: AnswerEvaluation,
  byId: ReadonlyMap<string, DiagnosticQuestion>,
): AnsweredItem | null {
  if (answer.status === "unknown") return null;

  const question = byId.get(answer.question_id);
  const { conceptId, conceptName } = resolveConcept(answer, question);

  return {
    questionId: answer.question_id,
    subjectId: answer.subject,
    conceptId,
    conceptName,
    status: answer.status,
  };
}

/**
 * Convert a completed diagnostic evaluation into engine input.
 *
 * `questions` is optional. Supplying the served question bank enables
 * taxonomy-aware concept resolution; omitting it falls back to the legacy
 * concept strings with no error and no behaviour change.
 */
export function fromDiagnosticEvaluation(
  evaluation: DiagnosticEvaluation,
  questions?: readonly DiagnosticQuestion[],
): ScoreAnalysisInput {
  const byId = indexQuestions(questions);

  const items: AnsweredItem[] = [];
  for (const answer of evaluation.answers) {
    const item = toItem(answer, byId);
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

/**
 * Build a ConceptGraph directly from inline question taxonomy.
 *
 * This lets Concept Analysis resolve chapters and skills as soon as the
 * question bank carries them, without waiting for a separate taxonomy
 * dataset or provider. Returns null when no question carries a `conceptId`,
 * which the engine reads as "mappings not published yet".
 */
export function conceptGraphFromQuestions(
  questions: readonly DiagnosticQuestion[] | undefined,
): ConceptGraph | null {
  if (!questions || questions.length === 0) return null;

  const concepts = new Map<string, ConceptNode>();
  const skills = new Map<string, SkillNode>();
  const questionMappings = new Map<
    string,
    { questionId: string; subjectId: string; chapterId: string | null; conceptId: string }
  >();

  for (const q of questions) {
    // Only explicitly tagged questions contribute to the graph. Deriving a
    // concept id from the free-text `concept` string would invent taxonomy
    // that content authors never approved.
    if (!q.conceptId) continue;

    const existing = concepts.get(q.conceptId);
    const skillIds = new Set<string>(existing?.skillIds ?? []);
    if (q.skillId) {
      skillIds.add(q.skillId);
      if (!skills.has(q.skillId)) {
        skills.set(q.skillId, { skillId: q.skillId, name: q.skillName ?? q.skillId });
      }
    }

    concepts.set(q.conceptId, {
      conceptId: q.conceptId,
      name: q.conceptName ?? existing?.name ?? q.concept ?? q.conceptId,
      subjectId: q.subject,
      chapterId: q.chapterId ?? existing?.chapterId ?? null,
      skillIds: Array.from(skillIds),
    });

    questionMappings.set(q.question_id, {
      questionId: q.question_id,
      subjectId: q.subject,
      chapterId: q.chapterId ?? null,
      conceptId: q.conceptId,
    });
  }

  if (concepts.size === 0) return null;
  return { concepts, skills, questionMappings };
}

/**
 * Rebuild engine input from a stored Learning MRI.
 *
 * Used for reports generated before the engine existed, which have no
 * persisted item list. The MRI records real per-concept attempt/correct
 * counts, so this re-expands those recorded aggregates back into items —
 * it invents nothing. Question ids are synthetic because the originals were
 * never stored; nothing downstream depends on them being real.
 *
 * Accuracy note: concepts are faithful, but questions the MRI did not
 * attribute to a concept can only be represented at the subject level, so a
 * rebuilt input is slightly coarser than a freshly captured one. New
 * diagnostics always persist their own input and never take this path.
 */
export function fromLearningMRI(mri: LearningMRI): ScoreAnalysisInput {
  const items: AnsweredItem[] = [];
  let sequence = 0;

  const push = (
    subjectId: string,
    conceptId: string | null,
    conceptName: string | null,
    status: "correct" | "incorrect",
    count: number,
  ) => {
    for (let i = 0; i < count; i++) {
      items.push({
        questionId: `mri-rebuilt-${sequence++}`,
        subjectId,
        conceptId,
        conceptName,
        status,
      });
    }
  };

  // Concept-attributed answers.
  const attributedBySubject = new Map<string, { correct: number; incorrect: number }>();
  for (const concept of mri.concept_analysis ?? []) {
    push(concept.subject, concept.concept, concept.concept, "correct", concept.correct);
    push(concept.subject, concept.concept, concept.concept, "incorrect", concept.incorrect);

    const acc = attributedBySubject.get(concept.subject) ?? { correct: 0, incorrect: 0 };
    acc.correct += concept.correct;
    acc.incorrect += concept.incorrect;
    attributedBySubject.set(concept.subject, acc);
  }

  // Remaining subject-level answers that carried no concept attribution.
  for (const subject of mri.subject_analysis ?? []) {
    const attributed = attributedBySubject.get(subject.subject) ?? {
      correct: 0,
      incorrect: 0,
    };
    push(subject.subject, null, null, "correct", Math.max(0, subject.correct - attributed.correct));
    push(
      subject.subject,
      null,
      null,
      "incorrect",
      Math.max(0, subject.incorrect - attributed.incorrect),
    );
  }

  return {
    studentId: mri.student_summary.student_id ?? null,
    board: mri.student_summary.board ?? null,
    grade: mri.student_summary.grade ?? null,
    items,
    totalQuestions: mri.student_summary.totalQuestions,
    completionTimeSec: mri.overall_performance.completionTimeSec,
  };
}
