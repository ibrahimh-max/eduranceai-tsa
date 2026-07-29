// Diagnostic Engine — state, progression, persistence.
//
// The engine is content-agnostic. It consumes the schema in `./bank.ts`
// and drives: Subject → Tier 1 → Tier 2 → Tier 3 → Next Subject.
//
// State is persisted to localStorage so a mid-diagnostic refresh resumes
// where the student left off (including the 40-minute timer).

import type {
  DiagnosticQuestion,
  DiagnosticSubjectId,
  DiagnosticTier,
} from "./bank";
import { DIAGNOSTIC_TIERS, groupBySubjectAndTier } from "./bank";

export const DIAGNOSTIC_DURATION_SEC = 40 * 60;

export type AnswerValue = string;

export interface DiagnosticEngineState {
  startedAt: number;
  /** Wall-clock ms at which the timer expires. Persisted so refresh recovery
   *  resumes from where the clock actually is, not from where it was paused. */
  expiresAt: number;
  currentSubject: DiagnosticSubjectId | null;
  currentTier: DiagnosticTier | null;
  /** Index into the current (subject, tier) question list. */
  currentQuestionIndex: number;
  /** questionId → answer. */
  answers: Record<string, AnswerValue>;
  /** questionId → wall-clock ms when that answer was (last) recorded.
   *  Feeds the server-side speed-run / suspect-question validation on
   *  submit — never used for scoring. */
  answeredAt: Record<string, number>;
  submitted: boolean;
}

export interface DiagnosticCursor {
  subject: DiagnosticSubjectId;
  tier: DiagnosticTier;
  index: number;
  question: DiagnosticQuestion;
  totalInTier: number;
  globalIndex: number;
  globalTotal: number;
  isLast: boolean;
  isFirst: boolean;
}

export interface DiagnosticEngine {
  state: DiagnosticEngineState;
  hasQuestions: boolean;
  order: DiagnosticQuestion[];
  cursor: DiagnosticCursor | null;
  answeredCount: number;
  progressPct: number;
  remainingSec: number;
}

const STORAGE_KEY = "edurance.diagnostic.engine.v1";

/** Build a flat order of questions: for each subject → tier 1 → 2 → 3. */
export function buildOrder(
  questions: DiagnosticQuestion[],
  subjectOrder: DiagnosticSubjectId[],
): DiagnosticQuestion[] {
  const grouped = groupBySubjectAndTier(questions);
  const flat: DiagnosticQuestion[] = [];
  const subjects =
    subjectOrder.length > 0 ? subjectOrder : Array.from(grouped.keys());
  for (const subject of subjects) {
    const tierMap = grouped.get(subject);
    if (!tierMap) continue;
    for (const tier of DIAGNOSTIC_TIERS) {
      const list = tierMap.get(tier);
      if (!list) continue;
      flat.push(...list);
    }
  }
  return flat;
}

export function initialState(now = Date.now()): DiagnosticEngineState {
  return {
    startedAt: now,
    expiresAt: now + DIAGNOSTIC_DURATION_SEC * 1000,
    currentSubject: null,
    currentTier: null,
    currentQuestionIndex: 0,
    answers: {},
    answeredAt: {},
    submitted: false,
  };
}

/** Load persisted state, discarding it if it has already expired. */
export function loadState(): DiagnosticEngineState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DiagnosticEngineState;
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.submitted) return null;
    if (typeof parsed.expiresAt !== "number") return null;
    if (parsed.expiresAt <= Date.now()) return null;
    // Backward-compat: state persisted before `answeredAt` existed.
    if (!parsed.answeredAt) parsed.answeredAt = {};
    return parsed;
  } catch {
    return null;
  }
}

export function saveState(s: DiagnosticEngineState) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

export function clearState() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}

export function computeRemainingSec(s: DiagnosticEngineState, now = Date.now()) {
  return Math.max(0, Math.round((s.expiresAt - now) / 1000));
}

/** Locate the current cursor in the flat order. */
export function computeCursor(
  order: DiagnosticQuestion[],
  s: DiagnosticEngineState,
): DiagnosticCursor | null {
  if (order.length === 0) return null;

  // Find the global index that matches (subject, tier, index-in-tier).
  const subject = s.currentSubject ?? order[0].subject;
  const tier = s.currentTier ?? order[0].tier;
  const idx = s.currentQuestionIndex;

  const inTier = order.filter(
    (q) => q.subject === subject && q.tier === tier,
  );
  const clamped = Math.min(Math.max(idx, 0), Math.max(inTier.length - 1, 0));
  const question = inTier[clamped];
  if (!question) return null;

  const globalIndex = order.findIndex(
    (q) => q.question_id === question.question_id,
  );

  return {
    subject,
    tier,
    index: clamped,
    question,
    totalInTier: inTier.length,
    globalIndex,
    globalTotal: order.length,
    isFirst: globalIndex <= 0,
    isLast: globalIndex >= order.length - 1,
  };
}

/** Move forward one question, advancing tier/subject when needed. */
export function advance(
  order: DiagnosticQuestion[],
  s: DiagnosticEngineState,
): DiagnosticEngineState {
  const cursor = computeCursor(order, s);
  if (!cursor) return s;
  const nextGlobal = cursor.globalIndex + 1;
  if (nextGlobal >= order.length) return s;
  const nextQ = order[nextGlobal];
  const inTier = order.filter(
    (q) => q.subject === nextQ.subject && q.tier === nextQ.tier,
  );
  const nextIndex = inTier.findIndex(
    (q) => q.question_id === nextQ.question_id,
  );
  return {
    ...s,
    currentSubject: nextQ.subject,
    currentTier: nextQ.tier,
    currentQuestionIndex: Math.max(0, nextIndex),
  };
}

/** Move backward one question. */
export function retreat(
  order: DiagnosticQuestion[],
  s: DiagnosticEngineState,
): DiagnosticEngineState {
  const cursor = computeCursor(order, s);
  if (!cursor) return s;
  const prevGlobal = cursor.globalIndex - 1;
  if (prevGlobal < 0) return s;
  const prevQ = order[prevGlobal];
  const inTier = order.filter(
    (q) => q.subject === prevQ.subject && q.tier === prevQ.tier,
  );
  const prevIndex = inTier.findIndex(
    (q) => q.question_id === prevQ.question_id,
  );
  return {
    ...s,
    currentSubject: prevQ.subject,
    currentTier: prevQ.tier,
    currentQuestionIndex: Math.max(0, prevIndex),
  };
}

export function setAnswer(
  s: DiagnosticEngineState,
  questionId: string,
  value: AnswerValue,
  now = Date.now(),
): DiagnosticEngineState {
  return {
    ...s,
    answers: { ...s.answers, [questionId]: value },
    // Overwritten if the student changes their mind — the last time an
    // answer was locked in is what matters for the timing check.
    answeredAt: { ...s.answeredAt, [questionId]: now },
  };
}

/**
 * Grade a submission. The engine does not persist to a backend — that
 * pipeline is wired in later. If the question bank is empty this returns
 * an empty result and the UI disables submission.
 */
export interface DiagnosticSubmissionResult {
  totalQuestions: number;
  answered: number;
  correct: number;
  durationSec: number;
  perQuestion: Array<{
    questionId: string;
    subject: DiagnosticSubjectId;
    tier: DiagnosticTier;
    given: AnswerValue | null;
    expected: string;
    correct: boolean;
  }>;
}

export function grade(
  order: DiagnosticQuestion[],
  s: DiagnosticEngineState,
): DiagnosticSubmissionResult {
  const durationSec = Math.max(
    0,
    Math.round((Date.now() - s.startedAt) / 1000),
  );
  const perQuestion = order.map((q) => {
    const raw = s.answers[q.question_id];
    const given = typeof raw === "string" ? raw : null;
    const correct =
      given != null &&
      given.trim().toLowerCase() === q.correct_answer.trim().toLowerCase();
    return {
      questionId: q.question_id,
      subject: q.subject,
      tier: q.tier,
      given,
      expected: q.correct_answer,
      correct,
    };
  });
  return {
    totalQuestions: order.length,
    answered: perQuestion.filter((p) => p.given != null && p.given.length > 0)
      .length,
    correct: perQuestion.filter((p) => p.correct).length,
    durationSec,
    perQuestion,
  };
}
