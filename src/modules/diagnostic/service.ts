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
};
