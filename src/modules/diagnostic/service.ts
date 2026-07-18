// Diagnostic attempt persistence.
// Every attempt row is scoped to the authenticated user via `user_id`.
//
// Expected Supabase schema (public.diagnostic_attempts):
//   id            uuid primary key default gen_random_uuid()
//   user_id       uuid not null references auth.users(id) on delete cascade
//   board         text not null
//   grade         int  not null
//   status        text not null default 'in_progress'  -- 'in_progress' | 'completed' | 'abandoned'
//   started_at    timestamptz not null default now()
//   completed_at  timestamptz
//   duration_sec  int
//   created_at    timestamptz not null default now()
// RLS: users may select/insert/update rows where user_id = auth.uid().

import { supabase } from "@/integrations/supabase/client";
import type { Board, Grade } from "@/types";

const TABLE = "diagnostic_attempts";
const ANSWERS_TABLE = "diagnostic_answers";

// Expected Supabase schema (public.diagnostic_answers):
//   id              uuid primary key default gen_random_uuid()
//   attempt_id      uuid not null references public.diagnostic_attempts(id) on delete cascade
//   user_id         uuid not null references auth.users(id) on delete cascade
//   question_id     text not null
//   subject         text not null
//   concept         text
//   selected_answer text
//   correct_answer  text not null
//   is_correct      boolean not null
//   created_at      timestamptz not null default now()
//   unique (attempt_id, question_id)
// RLS: users may select/insert rows where user_id = auth.uid().

export interface DiagnosticAnswerInput {
  questionId: string;
  subject: string;
  concept?: string | null;
  selectedAnswer: string | null;
  correctAnswer: string;
  isCorrect: boolean;
}

export type DiagnosticAttemptStatus = "in_progress" | "completed" | "abandoned";

export interface DiagnosticAttempt {
  id: string;
  board: Board;
  grade: Grade;
  status: DiagnosticAttemptStatus;
  startedAt: string;
  completedAt: string | null;
  durationSec: number | null;
}

interface Row {
  id: string;
  user_id: string;
  board: string;
  grade: number;
  status: DiagnosticAttemptStatus;
  started_at: string;
  completed_at: string | null;
  duration_sec: number | null;
}

function rowToAttempt(row: Row): DiagnosticAttempt {
  return {
    id: row.id,
    board: row.board as Board,
    grade: row.grade as Grade,
    status: row.status,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    durationSec: row.duration_sec,
  };
}

async function requireUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  const uid = data.user?.id;
  if (!uid) throw new Error("Not authenticated");
  return uid;
}

export const diagnosticService = {
  async start(input: { board: Board; grade: Grade }): Promise<DiagnosticAttempt> {
    const userId = await requireUserId();
    const { data, error } = await supabase
      .from(TABLE)
      .insert({
        user_id: userId,
        board: input.board,
        grade: input.grade,
        status: "in_progress",
        started_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error) throw error;
    return rowToAttempt(data as Row);
  },

  async complete(id: string, durationSec: number): Promise<DiagnosticAttempt> {
    const userId = await requireUserId();
    const { data, error } = await supabase
      .from(TABLE)
      .update({
        status: "completed",
        completed_at: new Date().toISOString(),
        duration_sec: durationSec,
      })
      .eq("id", id)
      .eq("user_id", userId)
      .select()
      .single();
    if (error) throw error;
    return rowToAttempt(data as Row);
  },

  async saveAnswers(attemptId: string, answers: DiagnosticAnswerInput[]): Promise<void> {
    if (answers.length === 0) return;
    const userId = await requireUserId();
    const rows = answers.map((a) => ({
      attempt_id: attemptId,
      user_id: userId,
      question_id: a.questionId,
      subject: a.subject,
      concept: a.concept ?? null,
      selected_answer: a.selectedAnswer,
      correct_answer: a.correctAnswer,
      is_correct: a.isCorrect,
    }));
    // Batch insert; upsert on (attempt_id, question_id) to make retries idempotent.
    const { error } = await supabase
      .from(ANSWERS_TABLE)
      .upsert(rows, { onConflict: "attempt_id,question_id" });
    if (error) throw error;
  },
};
