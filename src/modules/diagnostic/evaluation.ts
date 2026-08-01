// Diagnostic Evaluation Engine — pure scoring architecture.
//
// Inputs: a completed (or partial) DiagnosticSession + the question
// metadata that was served. Outputs: a fully structured Evaluation
// object that downstream modules (Learning MRI, roadmaps, plans) will
// later consume.
//
// This module is UI-free, AI-free, network-free. Every function is
// deterministic and side-effect-free. It never crashes on missing data
// — empty banks, partial diagnostics, and absent metadata all return a
// valid Evaluation.

import type {
  BloomLevel,
  Difficulty,
  DiagnosticQuestion,
  DiagnosticQuestionType,
  DiagnosticSubjectId,
  DiagnosticTier,
} from "./bank";
import { DIAGNOSTIC_TIERS } from "./bank";
import type {
  DiagnosticAnswerRecord,
  DiagnosticSession,
} from "./session";

// ---------- configuration ----------
export type PerformanceLevel =
  | "mastered"
  | "developing"
  | "needs_attention"
  | "insufficient_data";

export interface PerformanceThreshold {
  mastered: number; // inclusive lower bound
  developing: number; // inclusive lower bound
  // needs_attention = below developing
}

export interface EvaluationConfig {
  thresholds: PerformanceThreshold;
  /** Case-insensitive string compare for fill-blank / one-word. */
  caseSensitive: boolean;
  /** Trim leading / trailing whitespace before comparing. */
  trimAnswers: boolean;
  /** Minimum attempted questions required before assigning a
   *  performance level. Below this, level is `insufficient_data`. */
  minAttemptedForLevel: number;
}

export const DEFAULT_EVALUATION_CONFIG: EvaluationConfig = {
  thresholds: { mastered: 80, developing: 60 },
  caseSensitive: false,
  trimAnswers: true,
  minAttemptedForLevel: 1,
};

// ---------- output shape ----------
export interface StudentMetadata {
  student_id: string | null;
  board?: string;
  grade?: number;
}

export interface AnswerEvaluation {
  question_id: string;
  subject: DiagnosticSubjectId;
  tier: DiagnosticTier;
  concept: string | null;
  /** Chapter name for this question, or null when the bank has no chapter
   *  data for this board/grade/subject yet (see bank.ts `chapter`). */
  chapter: string | null;
  question_type: DiagnosticQuestionType | null;
  difficulty: Difficulty | null;
  bloom_level: BloomLevel | null;
  misconception: string | null;
  response: string | null;
  expected: string | null;
  status: "correct" | "incorrect" | "skipped" | "unknown";
}

export interface TierEvaluation {
  tier: DiagnosticTier;
  attempted: number;
  correct: number;
  incorrect: number;
  skipped: number;
  total: number;
  accuracy: number; // percentage of attempted
  percentage: number; // correct / total
  level: PerformanceLevel;
}

export interface SubjectEvaluation {
  subject: DiagnosticSubjectId;
  total: number;
  attempted: number;
  correct: number;
  incorrect: number;
  skipped: number;
  percentage: number;
  accuracy: number;
  level: PerformanceLevel;
  tiers: TierEvaluation[];
}

export interface ConceptEvaluation {
  concept: string;
  subject: DiagnosticSubjectId;
  attempted: number;
  correct: number;
  incorrect: number;
  accuracy: number;
  /** Most frequent resolved misconception tag among this concept's wrong
   *  answers, or null when there were none (or none carried a taxonomy). */
  topMisconception: string | null;
}

/** Chapter-level rollup — purely a display-layer aggregate alongside
 *  ConceptEvaluation. Computed independently from the same answer log so a
 *  concept spanning multiple chapters (e.g. "life_processes" covering
 *  Nutrition, Excretion, Respiration and Transportation) still attributes
 *  each answer to the one chapter its specific question belonged to. */
export interface ChapterEvaluation {
  chapter: string;
  subject: DiagnosticSubjectId;
  attempted: number;
  correct: number;
  incorrect: number;
  accuracy: number;
}

export interface MisconceptionCount {
  tag: string;
  count: number;
  subjects: DiagnosticSubjectId[];
}

export interface DiagnosticEvaluation {
  session_id: string | null;
  student: StudentMetadata;
  status: DiagnosticSession["status"] | "not_run";

  totalQuestions: number;
  answeredQuestions: number;
  unansweredQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;

  overallScore: number; // correct / total
  accuracy: number; // correct / attempted
  completionTimeSec: number;
  startedAt: number | null;
  completedAt: number | null;

  subjects: SubjectEvaluation[];
  concepts: ConceptEvaluation[];
  chapters: ChapterEvaluation[];
  misconceptions: MisconceptionCount[];
  answers: AnswerEvaluation[];

  config: EvaluationConfig;
}

// ---------- helpers ----------
function pct(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 100);
}

export function classifyLevel(
  percentage: number,
  attempted: number,
  config: EvaluationConfig = DEFAULT_EVALUATION_CONFIG,
): PerformanceLevel {
  if (attempted < config.minAttemptedForLevel) return "insufficient_data";
  if (percentage >= config.thresholds.mastered) return "mastered";
  if (percentage >= config.thresholds.developing) return "developing";
  return "needs_attention";
}

function normalize(value: string, config: EvaluationConfig): string {
  let v = value;
  if (config.trimAnswers) v = v.trim();
  if (!config.caseSensitive) v = v.toLowerCase();
  return v;
}

function isCorrect(
  question: DiagnosticQuestion,
  response: string | null,
  config: EvaluationConfig,
): boolean {
  if (response == null) return false;
  const expected = question.correct_answer;
  if (expected == null) return false;
  return normalize(response, config) === normalize(expected, config);
}

/** `wrong_answer_taxonomy` keys are "option_a".."option_d", matching
 *  `options[0..3]` positionally. */
const OPTION_KEYS = ["option_a", "option_b", "option_c", "option_d"] as const;

/** Resolve the student's selected option to the specific misconception tag
 *  a subject teacher assigned to it — never the whole taxonomy blob. Only
 *  meaningful for an incorrect response; returns null for anything the
 *  taxonomy doesn't cover (correct answers, unmatched text, missing data). */
function resolveMisconception(
  question: DiagnosticQuestion,
  response: string | null,
  config: EvaluationConfig,
): string | null {
  if (response == null) return null;
  const taxonomy = question.wrong_answer_taxonomy;
  const options = question.options;
  if (!taxonomy || !options || options.length === 0) return null;

  const normalizedResponse = normalize(response, config);
  const index = options.findIndex((opt) => normalize(opt, config) === normalizedResponse);
  if (index < 0 || index >= OPTION_KEYS.length) return null;

  const entry = taxonomy[OPTION_KEYS[index]];
  if (!entry || entry.misconception === "correct") return null;
  return entry.misconception;
}

// ---------- evaluation ----------
export interface EvaluateInput {
  session: DiagnosticSession | null;
  questions: DiagnosticQuestion[];
  student?: StudentMetadata;
  config?: Partial<EvaluationConfig>;
}

/** Produce an empty-but-valid Evaluation. Used for empty banks and as
 *  the safe fallback when inputs are missing. */
export function emptyEvaluation(
  student: StudentMetadata = { student_id: null },
  config: EvaluationConfig = DEFAULT_EVALUATION_CONFIG,
): DiagnosticEvaluation {
  return {
    session_id: null,
    student,
    status: "not_run",
    totalQuestions: 0,
    answeredQuestions: 0,
    unansweredQuestions: 0,
    correctAnswers: 0,
    incorrectAnswers: 0,
    overallScore: 0,
    accuracy: 0,
    completionTimeSec: 0,
    startedAt: null,
    completedAt: null,
    subjects: [],
    concepts: [],
    chapters: [],
    misconceptions: [],
    answers: [],
    config,
  };
}

export function evaluateDiagnostic(input: EvaluateInput): DiagnosticEvaluation {
  const config: EvaluationConfig = {
    ...DEFAULT_EVALUATION_CONFIG,
    ...(input.config ?? {}),
    thresholds: {
      ...DEFAULT_EVALUATION_CONFIG.thresholds,
      ...(input.config?.thresholds ?? {}),
    },
  };

  const student: StudentMetadata = input.student ?? {
    student_id: input.session?.student_id ?? null,
  };

  // Graceful null/empty guards — every branch still returns a valid
  // Evaluation object.
  if (!input.session) return emptyEvaluation(student, config);
  const session = input.session;
  const questions = input.questions ?? [];

  const answersMap: Record<string, DiagnosticAnswerRecord> = session.answers ?? {};

  // Per-question evaluation.
  const answers: AnswerEvaluation[] = questions.map((q) => {
    const record = answersMap[q.question_id] ?? null;
    const response = record?.response?.length ? record.response : null;
    const skipped = response == null;
    const correct = !skipped && isCorrect(q, response, config);
    return {
      question_id: q.question_id,
      subject: q.subject,
      tier: q.tier,
      concept: q.concept ?? null,
      chapter: q.chapter ? q.chapter : null,
      question_type: q.question_type ?? null,
      difficulty: q.difficulty ?? null,
      bloom_level: q.bloom_level ?? null,
      // Only wrong answers carry a misconception — resolved to the specific
      // option the student picked, never the whole taxonomy blob.
      misconception: !skipped && !correct ? resolveMisconception(q, response, config) : null,
      response,
      expected: q.correct_answer ?? null,
      status: skipped ? "skipped" : correct ? "correct" : "incorrect",
    };
  });

  // Also surface answers submitted for questions no longer in the bank
  // (partial / interrupted diagnostics). These are marked "unknown"
  // and excluded from subject/tier aggregates.
  const knownIds = new Set(questions.map((q) => q.question_id));
  for (const rec of Object.values(answersMap)) {
    if (!knownIds.has(rec.question_id)) {
      answers.push({
        question_id: rec.question_id,
        subject: rec.subject,
        tier: rec.tier,
        concept: null,
        chapter: null,
        question_type: rec.question_type,
        difficulty: null,
        bloom_level: null,
        misconception: null,
        response: rec.response,
        expected: null,
        status: "unknown",
      });
    }
  }

  // ----- subject / tier aggregation -----
  const subjects = aggregateSubjects(questions, answers, config);

  // ----- concept aggregation -----
  const concepts = aggregateConcepts(answers);

  // ----- chapter aggregation (display layer only; concepts remain the engine) -----
  const chapters = aggregateChapters(answers);

  // ----- misconception aggregation -----
  const misconceptions = aggregateMisconceptions(answers);

  // ----- totals -----
  const scored = answers.filter((a) => a.status !== "unknown");
  const totalQuestions = questions.length;
  const answeredQuestions = scored.filter(
    (a) => a.status === "correct" || a.status === "incorrect",
  ).length;
  const unansweredQuestions = Math.max(0, totalQuestions - answeredQuestions);
  const correctAnswers = scored.filter((a) => a.status === "correct").length;
  const incorrectAnswers = scored.filter((a) => a.status === "incorrect").length;

  const startedAt = session.started_at ?? null;
  const completedAt = session.completed_at ?? null;
  const completionTimeSec =
    startedAt != null && completedAt != null
      ? Math.max(0, Math.round((completedAt - startedAt) / 1000))
      : 0;

  return {
    session_id: session.session_id ?? null,
    student,
    status: session.status ?? "not_run",
    totalQuestions,
    answeredQuestions,
    unansweredQuestions,
    correctAnswers,
    incorrectAnswers,
    overallScore: pct(correctAnswers, totalQuestions),
    accuracy: pct(correctAnswers, answeredQuestions),
    completionTimeSec,
    startedAt,
    completedAt,
    subjects,
    concepts,
    chapters,
    misconceptions,
    answers,
    config,
  };
}

// ---------- aggregation helpers ----------
function aggregateSubjects(
  questions: DiagnosticQuestion[],
  answers: AnswerEvaluation[],
  config: EvaluationConfig,
): SubjectEvaluation[] {
  const bySubject = new Map<DiagnosticSubjectId, DiagnosticQuestion[]>();
  for (const q of questions) {
    const list = bySubject.get(q.subject) ?? [];
    list.push(q);
    bySubject.set(q.subject, list);
  }

  const answerBySubject = new Map<DiagnosticSubjectId, AnswerEvaluation[]>();
  for (const a of answers) {
    if (a.status === "unknown") continue;
    const list = answerBySubject.get(a.subject) ?? [];
    list.push(a);
    answerBySubject.set(a.subject, list);
  }

  const out: SubjectEvaluation[] = [];
  for (const [subject, subjectQuestions] of bySubject) {
    const subjAnswers = answerBySubject.get(subject) ?? [];
    const correct = subjAnswers.filter((a) => a.status === "correct").length;
    const incorrect = subjAnswers.filter((a) => a.status === "incorrect").length;
    const skipped = subjAnswers.filter((a) => a.status === "skipped").length;
    const attempted = correct + incorrect;
    const total = subjectQuestions.length;
    const percentage = pct(correct, total);
    const accuracy = pct(correct, attempted);

    const tiers: TierEvaluation[] = DIAGNOSTIC_TIERS.map((tier) => {
      const tierQs = subjectQuestions.filter((q) => q.tier === tier);
      const tierAs = subjAnswers.filter((a) => a.tier === tier);
      const tCorrect = tierAs.filter((a) => a.status === "correct").length;
      const tIncorrect = tierAs.filter((a) => a.status === "incorrect").length;
      const tSkipped = tierAs.filter((a) => a.status === "skipped").length;
      const tAttempted = tCorrect + tIncorrect;
      const tTotal = tierQs.length;
      const tPct = pct(tCorrect, tTotal);
      return {
        tier,
        total: tTotal,
        attempted: tAttempted,
        correct: tCorrect,
        incorrect: tIncorrect,
        skipped: tSkipped,
        accuracy: pct(tCorrect, tAttempted),
        percentage: tPct,
        level: classifyLevel(tPct, tAttempted, config),
      };
    });

    out.push({
      subject,
      total,
      attempted,
      correct,
      incorrect,
      skipped,
      percentage,
      accuracy,
      level: classifyLevel(percentage, attempted, config),
      tiers,
    });
  }
  return out;
}

function aggregateConcepts(answers: AnswerEvaluation[]): ConceptEvaluation[] {
  const map = new Map<string, ConceptEvaluation>();
  // Per-concept misconception tally, so we can surface the single most
  // frequent one without a second pass over `answers`.
  const misconceptionTally = new Map<string, Map<string, number>>();

  for (const a of answers) {
    if (!a.concept) continue;
    if (a.status === "unknown") continue;
    const key = `${a.subject}::${a.concept}`;
    const existing =
      map.get(key) ??
      ({
        concept: a.concept,
        subject: a.subject,
        attempted: 0,
        correct: 0,
        incorrect: 0,
        accuracy: 0,
        topMisconception: null,
      } satisfies ConceptEvaluation);
    if (a.status === "correct") {
      existing.correct += 1;
      existing.attempted += 1;
    } else if (a.status === "incorrect") {
      existing.incorrect += 1;
      existing.attempted += 1;
      if (a.misconception) {
        const tally = misconceptionTally.get(key) ?? new Map<string, number>();
        tally.set(a.misconception, (tally.get(a.misconception) ?? 0) + 1);
        misconceptionTally.set(key, tally);
      }
    }
    // skipped concepts are not counted as attempted, per spec.
    map.set(key, existing);
  }
  const out = Array.from(map.values());
  for (const c of out) {
    c.accuracy = pct(c.correct, c.attempted);
    const tally = misconceptionTally.get(`${c.subject}::${c.concept}`);
    if (tally && tally.size > 0) {
      let bestTag: string | null = null;
      let bestCount = -1;
      for (const [tag, count] of tally) {
        if (count > bestCount) {
          bestTag = tag;
          bestCount = count;
        }
      }
      c.topMisconception = bestTag;
    }
  }
  return out;
}

/** Mirrors `aggregateConcepts` but groups by chapter instead of concept, so
 *  a concept spanning several chapters (see ChapterEvaluation doc) still
 *  rolls up correctly per chapter. Answers with no chapter tag (any
 *  board/grade without chapter data yet) are simply excluded — the report
 *  falls back to concept-only view when this returns []. */
function aggregateChapters(answers: AnswerEvaluation[]): ChapterEvaluation[] {
  const map = new Map<string, ChapterEvaluation>();
  for (const a of answers) {
    if (!a.chapter) continue;
    if (a.status === "unknown") continue;
    const key = `${a.subject}::${a.chapter}`;
    const existing =
      map.get(key) ??
      ({
        chapter: a.chapter,
        subject: a.subject,
        attempted: 0,
        correct: 0,
        incorrect: 0,
        accuracy: 0,
      } satisfies ChapterEvaluation);
    if (a.status === "correct") {
      existing.correct += 1;
      existing.attempted += 1;
    } else if (a.status === "incorrect") {
      existing.incorrect += 1;
      existing.attempted += 1;
    }
    map.set(key, existing);
  }
  const out = Array.from(map.values());
  for (const c of out) c.accuracy = pct(c.correct, c.attempted);
  return out;
}

function aggregateMisconceptions(
  answers: AnswerEvaluation[],
): MisconceptionCount[] {
  const map = new Map<string, MisconceptionCount>();
  for (const a of answers) {
    if (!a.misconception) continue;
    if (a.status !== "incorrect") continue; // misconception only when wrong
    const existing = map.get(a.misconception) ?? {
      tag: a.misconception,
      count: 0,
      subjects: [] as DiagnosticSubjectId[],
    };
    existing.count += 1;
    if (!existing.subjects.includes(a.subject)) {
      existing.subjects.push(a.subject);
    }
    map.set(a.misconception, existing);
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}
