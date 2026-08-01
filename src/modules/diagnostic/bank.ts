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

export type BloomLevel = "remember" | "understand" | "apply" | "analyze" | "evaluate" | "create";

export type Difficulty = "easy" | "medium" | "hard";

/** One option's entry in a question's distractor taxonomy. `misconception`
 *  is a stable tag (e.g. "sphere_volume_formula") authored by a subject
 *  teacher; `"correct"` marks the entry for the right answer itself. */
export interface WrongAnswerTaxonomyEntry {
  misconception: string;
  explanation?: string;
}

/** Keyed "option_a".."option_d", positionally matching `options[0..3]`. */
export type WrongAnswerTaxonomy = Record<string, WrongAnswerTaxonomyEntry>;

export interface DiagnosticQuestion {
  question_id: string;
  board: DiagnosticBoard;
  grade: DiagnosticGrade;
  subject: DiagnosticSubjectId;
  tier: DiagnosticTier;
  concept: string;
  /** Authoritative chapter name for this question's board/grade/subject —
   *  populated for TS SSC Grade 10 only today; every other board/grade
   *  keeps this field but leaves it `""` until that chapter list is
   *  supplied. Always a string (never undefined) so callers can group on
   *  it directly without an optional-chaining dance; an empty string is
   *  the "no chapter data yet" signal downstream (report.tsx) checks for. */
  chapter: string;
  grade_band: string;
  bloom_level: BloomLevel;
  difficulty: Difficulty;
  question_type: DiagnosticQuestionType;
  question: string;
  /** MCQ only. */
  options?: string[];
  correct_answer: string;
  /** Per-option distractor taxonomy, keyed positionally to `options`.
   *  Resolved to a single misconception tag per answer in `evaluation.ts`
   *  once the student's selected option is known. */
  wrong_answer_taxonomy?: WrongAnswerTaxonomy;

  // ---------------------------------------------------------------------
  // Taxonomy metadata (Evaluation Engine v2) — ALL OPTIONAL.
  //
  // Every field below is additive. The existing question bank and all
  // shipped JSON files remain valid without them, and the diagnostic
  // behaves identically when they are absent.
  //
  // When present, the Evaluation Engine uses them to resolve the
  // Question → Subject → Chapter → Topic → Concept → Skill chain, which is
  // what unlocks Concept Analysis and, later, Talent Intelligence. When
  // absent, the engine falls back to the legacy `concept` string.
  //
  // Populate these incrementally: a partially tagged bank is valid, and
  // each tagged question improves concept resolution for that question
  // alone.
  // ---------------------------------------------------------------------

  /** Stable concept id. Falls back to `concept` when omitted. */
  conceptId?: string;
  /** Human-readable concept name. Falls back to `concept` when omitted. */
  conceptName?: string;

  chapterId?: string;
  chapterName?: string;

  topicId?: string;
  topicName?: string;

  /** Skill this question evidences. Feeds the future career mapping. */
  skillId?: string;
  skillName?: string;

  /**
   * camelCase alias for `bloom_level`. Provided so newly authored content
   * can use one consistent naming style; `bloom_level` remains the
   * canonical required field and is used when this is absent.
   *
   * Note: `difficulty` is already a required first-class field above, so
   * it needs no optional alias — it is listed here only for clarity.
   */
  bloomLevel?: BloomLevel;

  /** Stable misconception id. Falls back to the resolved `wrong_answer_taxonomy` tag. */
  misconceptionId?: string;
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
  const bySubject = new Map<DiagnosticSubjectId, Map<DiagnosticTier, DiagnosticQuestion[]>>();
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
