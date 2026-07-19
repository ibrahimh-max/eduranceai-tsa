// Diagnostic Session — internal engine (state + data flow only).
//
// This layer owns the *session model* the future backend will sync with.
// It is intentionally content-agnostic: no questions, no scoring, no AI,
// no reports. It receives a `DiagnosticQuestion[]` from `./bank` and
// drives navigation, answer capture, resume and submission packaging.
//
// The shape below mirrors the future Supabase `diagnostic_sessions` row
// contract 1:1 so a later sync layer can persist it without refactors.

import type {
  DiagnosticBoard,
  DiagnosticGrade,
  DiagnosticQuestion,
  DiagnosticQuestionType,
  DiagnosticSubjectId,
  DiagnosticTier,
} from "./bank";
import { DIAGNOSTIC_TIERS, groupBySubjectAndTier } from "./bank";
import {
  DIAGNOSTIC_DURATION_SEC,
  buildOrder,
} from "./engineV2";

export type DiagnosticSessionStatus =
  | "not_started"
  | "in_progress"
  | "submitted"
  | "expired";

/** Captured response — schema is future-proof and matches the eventual
 *  `diagnostic_answers` row. Correctness is *not* evaluated here. */
export interface DiagnosticAnswerRecord {
  question_id: string;
  subject: DiagnosticSubjectId;
  tier: DiagnosticTier;
  question_type: DiagnosticQuestionType;
  /** Raw response as captured from the renderer. */
  response: string;
  answered_at: number;
}

export interface DiagnosticSession {
  session_id: string;
  student_id: string | null;
  board: DiagnosticBoard;
  grade: DiagnosticGrade;

  current_subject: DiagnosticSubjectId | null;
  current_tier: DiagnosticTier | null;
  /** Index inside the current (subject, tier) list. */
  current_question_index: number;

  total_questions: number;
  answered_questions: number;

  answers: Record<string, DiagnosticAnswerRecord>;

  /** Seconds remaining. Derived from `expires_at` on every read so a
   *  refresh resumes from the wall clock, not from a paused value. */
  remaining_time: number;
  /** Wall-clock ms at which the timer expires. Persisted so refresh
   *  recovery restores the *real* remaining time. */
  expires_at: number;

  started_at: number;
  completed_at: number | null;

  status: DiagnosticSessionStatus;
}

// ---------- id ----------
function makeSessionId(): string {
  const g = globalThis as { crypto?: { randomUUID?: () => string } };
  if (g.crypto?.randomUUID) return g.crypto.randomUUID();
  return `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

// ---------- lifecycle ----------
export interface CreateSessionInput {
  student_id: string | null;
  board: DiagnosticBoard;
  grade: DiagnosticGrade;
  totalQuestions: number;
  /** Cursor seed — the flat order's first (subject, tier). Optional so
   *  a session can exist even before questions load. */
  firstSubject?: DiagnosticSubjectId | null;
  firstTier?: DiagnosticTier | null;
  now?: number;
}

export function createSession(input: CreateSessionInput): DiagnosticSession {
  const now = input.now ?? Date.now();
  const expires_at = now + DIAGNOSTIC_DURATION_SEC * 1000;
  return {
    session_id: makeSessionId(),
    student_id: input.student_id,
    board: input.board,
    grade: input.grade,
    current_subject: input.firstSubject ?? null,
    current_tier: input.firstTier ?? null,
    current_question_index: 0,
    total_questions: input.totalQuestions,
    answered_questions: 0,
    answers: {},
    remaining_time: DIAGNOSTIC_DURATION_SEC,
    expires_at,
    started_at: now,
    completed_at: null,
    status: input.totalQuestions > 0 ? "in_progress" : "not_started",
  };
}

// ---------- persistence ----------
const STORAGE_PREFIX = "edurance.diagnostic.session.v1";

function storageKey(studentId: string | null): string {
  return studentId ? `${STORAGE_PREFIX}:${studentId}` : STORAGE_PREFIX;
}

export function saveSession(s: DiagnosticSession): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey(s.student_id), JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

export function loadSession(studentId: string | null): DiagnosticSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey(studentId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DiagnosticSession;
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.status === "submitted") return null;
    const remaining = computeRemainingSec(parsed);
    if (remaining <= 0) {
      // Timer already elapsed — surface as expired, don't resume.
      return { ...parsed, remaining_time: 0, status: "expired" };
    }
    return { ...parsed, remaining_time: remaining };
  } catch {
    return null;
  }
}

export function clearSession(studentId: string | null): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(storageKey(studentId));
}

// ---------- timer ----------
export function computeRemainingSec(
  s: DiagnosticSession,
  now: number = Date.now(),
): number {
  return Math.max(0, Math.round((s.expires_at - now) / 1000));
}

// ---------- navigation ----------
/** Builds a stable Subject → Tier1 → Tier2 → Tier3 → Next Subject order.
 *  The engine is subject-count-agnostic; the caller supplies the subject
 *  order (typically the bank's `subjects` array). */
export function buildSessionOrder(
  questions: DiagnosticQuestion[],
  subjects: DiagnosticSubjectId[],
): DiagnosticQuestion[] {
  return buildOrder(questions, subjects);
}

function locateInOrder(
  order: DiagnosticQuestion[],
  subject: DiagnosticSubjectId | null,
  tier: DiagnosticTier | null,
  indexInTier: number,
): { globalIndex: number; question: DiagnosticQuestion | null } {
  if (order.length === 0) return { globalIndex: -1, question: null };
  const s = subject ?? order[0].subject;
  const t = tier ?? order[0].tier;
  const inTier = order.filter((q) => q.subject === s && q.tier === t);
  if (inTier.length === 0) return { globalIndex: -1, question: null };
  const clamped = Math.min(Math.max(indexInTier, 0), inTier.length - 1);
  const q = inTier[clamped];
  const globalIndex = order.findIndex((x) => x.question_id === q.question_id);
  return { globalIndex, question: q };
}

export interface SessionCursor {
  subject: DiagnosticSubjectId;
  tier: DiagnosticTier;
  indexInTier: number;
  totalInTier: number;
  globalIndex: number;
  globalTotal: number;
  question: DiagnosticQuestion;
  isFirst: boolean;
  isLast: boolean;
}

export function getCursor(
  s: DiagnosticSession,
  order: DiagnosticQuestion[],
): SessionCursor | null {
  const { globalIndex, question } = locateInOrder(
    order,
    s.current_subject,
    s.current_tier,
    s.current_question_index,
  );
  if (!question || globalIndex < 0) return null;
  const inTier = order.filter(
    (q) => q.subject === question.subject && q.tier === question.tier,
  );
  const idx = inTier.findIndex((q) => q.question_id === question.question_id);
  return {
    subject: question.subject,
    tier: question.tier,
    indexInTier: idx,
    totalInTier: inTier.length,
    globalIndex,
    globalTotal: order.length,
    question,
    isFirst: globalIndex <= 0,
    isLast: globalIndex >= order.length - 1,
  };
}

function moveTo(
  s: DiagnosticSession,
  order: DiagnosticQuestion[],
  globalIndex: number,
): DiagnosticSession {
  if (globalIndex < 0 || globalIndex >= order.length) return s;
  const next = order[globalIndex];
  const inTier = order.filter(
    (q) => q.subject === next.subject && q.tier === next.tier,
  );
  const idxInTier = inTier.findIndex(
    (q) => q.question_id === next.question_id,
  );
  return {
    ...s,
    current_subject: next.subject,
    current_tier: next.tier,
    current_question_index: Math.max(0, idxInTier),
  };
}

export function goNext(
  s: DiagnosticSession,
  order: DiagnosticQuestion[],
): DiagnosticSession {
  const c = getCursor(s, order);
  if (!c) return s;
  return moveTo(s, order, c.globalIndex + 1);
}

export function goPrev(
  s: DiagnosticSession,
  order: DiagnosticQuestion[],
): DiagnosticSession {
  const c = getCursor(s, order);
  if (!c) return s;
  return moveTo(s, order, c.globalIndex - 1);
}

// ---------- answers ----------
/** Capture (do not evaluate) a response for the given question. */
export function recordAnswer(
  s: DiagnosticSession,
  question: DiagnosticQuestion,
  response: string,
): DiagnosticSession {
  const trimmed = typeof response === "string" ? response : "";
  const record: DiagnosticAnswerRecord = {
    question_id: question.question_id,
    subject: question.subject,
    tier: question.tier,
    question_type: question.question_type,
    response: trimmed,
    answered_at: Date.now(),
  };
  const nextAnswers = { ...s.answers, [question.question_id]: record };
  const answered_questions = Object.values(nextAnswers).filter(
    (a) => a.response.trim().length > 0,
  ).length;
  return { ...s, answers: nextAnswers, answered_questions };
}

// ---------- progress ----------
export interface SubjectProgress {
  subject: DiagnosticSubjectId;
  total: number;
  answered: number;
  pct: number;
  perTier: Array<{
    tier: DiagnosticTier;
    total: number;
    answered: number;
    pct: number;
  }>;
}

export interface DiagnosticProgress {
  totalQuestions: number;
  answered: number;
  remaining: number;
  overallPct: number;
  perSubject: SubjectProgress[];
}

export function computeProgress(
  s: DiagnosticSession,
  order: DiagnosticQuestion[],
): DiagnosticProgress {
  const total = order.length;
  const grouped = groupBySubjectAndTier(order);
  const perSubject: SubjectProgress[] = [];

  for (const [subject, tierMap] of grouped) {
    let subjTotal = 0;
    let subjAnswered = 0;
    const perTier: SubjectProgress["perTier"] = [];
    for (const tier of DIAGNOSTIC_TIERS) {
      const list = tierMap.get(tier) ?? [];
      const answered = list.filter((q) => {
        const a = s.answers[q.question_id];
        return a && a.response.trim().length > 0;
      }).length;
      subjTotal += list.length;
      subjAnswered += answered;
      perTier.push({
        tier,
        total: list.length,
        answered,
        pct: list.length ? Math.round((answered / list.length) * 100) : 0,
      });
    }
    perSubject.push({
      subject,
      total: subjTotal,
      answered: subjAnswered,
      pct: subjTotal ? Math.round((subjAnswered / subjTotal) * 100) : 0,
      perTier,
    });
  }

  const answered = Object.values(s.answers).filter(
    (a) => a.response.trim().length > 0,
  ).length;

  return {
    totalQuestions: total,
    answered,
    remaining: Math.max(0, total - answered),
    overallPct: total ? Math.round((answered / total) * 100) : 0,
    perSubject,
  };
}

// ---------- submission packaging ----------
/** Payload handed to the future backend on Submit. Deliberately flat
 *  and JSON-serializable so it maps 1:1 to the eventual REST/RPC call. */
export interface DiagnosticSubmissionPayload {
  session_id: string;
  student_id: string | null;
  board: DiagnosticBoard;
  grade: DiagnosticGrade;
  status: DiagnosticSessionStatus;
  started_at: number;
  completed_at: number;
  duration_sec: number;
  total_questions: number;
  answered_questions: number;
  answers: DiagnosticAnswerRecord[];
  progress: DiagnosticProgress;
}

export function packageSubmission(
  s: DiagnosticSession,
  order: DiagnosticQuestion[],
  now: number = Date.now(),
): { session: DiagnosticSession; payload: DiagnosticSubmissionPayload } {
  const completed_at = now;
  const finalized: DiagnosticSession = {
    ...s,
    completed_at,
    remaining_time: computeRemainingSec(s, now),
    status: "submitted",
  };
  const progress = computeProgress(finalized, order);
  const payload: DiagnosticSubmissionPayload = {
    session_id: finalized.session_id,
    student_id: finalized.student_id,
    board: finalized.board,
    grade: finalized.grade,
    status: finalized.status,
    started_at: finalized.started_at,
    completed_at,
    duration_sec: Math.max(0, Math.round((completed_at - s.started_at) / 1000)),
    total_questions: order.length,
    answered_questions: progress.answered,
    answers: Object.values(finalized.answers),
    progress,
  };
  return { session: finalized, payload };
}
