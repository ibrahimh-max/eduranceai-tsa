// Diagnostic Report persistence. The report content is computed by
// `loadDiagnosticAnalysis()`; this service only stores/loads it.
//
// Expected Supabase schema (public.diagnostic_reports):
//   id              uuid primary key default gen_random_uuid()
//   user_id         uuid not null references auth.users(id) on delete cascade
//   attempt_id      uuid references public.diagnostic_attempts(id) on delete set null
//   overall_score   int  not null
//   subject_scores  jsonb not null
//   strong_concepts jsonb not null
//   weak_concepts   jsonb not null
//   summary         text not null
//   data            jsonb not null   -- full DiagnosticAnalysis for exact rehydration
//   generated_at    timestamptz not null default now()
//   created_at      timestamptz not null default now()
// RLS: users may select/insert/update rows where user_id = auth.uid().

import { supabase } from "@/integrations/supabase/client";
import type { DiagnosticAnalysis } from "@/modules/diagnostic/analysis";
import { toBackendError, withRetry } from "@/lib/backend";

const TABLE = "diagnostic_reports";
const ATTEMPTS_TABLE = "diagnostic_attempts";

export interface SavedReport {
  id: string;
  analysis: DiagnosticAnalysis;
  attemptId: string | null;
  generatedAt: string;
}

interface Row {
  id: string;
  user_id: string;
  attempt_id: string | null;
  overall_score: number;
  subject_scores: unknown;
  strong_concepts: unknown;
  weak_concepts: unknown;
  summary: string;
  data: DiagnosticAnalysis;
  generated_at: string;
}

async function requireUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  const uid = data.user?.id;
  if (!uid) throw new Error("Not authenticated");
  return uid;
}

async function latestCompletedAttemptId(userId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from(ATTEMPTS_TABLE)
    .select("id")
    .eq("user_id", userId)
    .eq("status", "completed")
    .order("completed_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data as { id: string } | null)?.id ?? null;
}

function rowToReport(row: Row): SavedReport {
  return {
    id: row.id,
    analysis: row.data,
    attemptId: row.attempt_id,
    generatedAt: row.generated_at,
  };
}

export const reportService = {
  async save(analysis: DiagnosticAnalysis): Promise<SavedReport> {
    const userId = await requireUserId();
    const attemptId = await latestCompletedAttemptId(userId).catch(() => null);
    const subjectScores = analysis.subjects.map((s) => ({
      subject: s.subject,
      label: s.label,
      percentage: s.percentage,
      correct: s.correct,
      total: s.total,
      level: s.level,
    }));
    const strongConcepts = analysis.subjects.flatMap((s) =>
      s.strong.map((t) => ({ subject: s.subject, topic: t.topic, accuracy: t.accuracy })),
    );
    const weakConcepts = analysis.subjects.flatMap((s) =>
      s.weak.map((t) => ({ subject: s.subject, topic: t.topic, accuracy: t.accuracy })),
    );
    const generatedAt = new Date(analysis.completedAt || Date.now()).toISOString();
    const { data, error } = await supabase
      .from(TABLE)
      .insert({
        user_id: userId,
        attempt_id: attemptId,
        overall_score: analysis.overallPercentage,
        subject_scores: subjectScores,
        strong_concepts: strongConcepts,
        weak_concepts: weakConcepts,
        summary: analysis.summary,
        data: analysis,
        generated_at: generatedAt,
      })
      .select()
      .single();
    if (error) throw error;
    return rowToReport(data as Row);
  },

  async latest(): Promise<SavedReport | null> {
    return withRetry(async () => {
      const userId = await requireUserId();
      const { data, error } = await supabase
        .from(TABLE)
        .select("*")
        .eq("user_id", userId)
        .order("generated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw toBackendError(error);
      return data ? rowToReport(data as Row) : null;
    });
  },
};
