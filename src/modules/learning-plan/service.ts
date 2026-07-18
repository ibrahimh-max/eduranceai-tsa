// Learning Plan persistence. The plan content is derived from the
// DiagnosticAnalysis produced by `analysis.ts`; this service only stores/loads.
//
// Expected Supabase schema (public.learning_plans):
//   id                 uuid primary key default gen_random_uuid()
//   user_id            uuid not null references auth.users(id) on delete cascade
//   report_id          uuid references public.diagnostic_reports(id) on delete cascade
//   recommended_minutes int not null
//   weak_concepts      jsonb not null
//   activities         jsonb not null
//   weekly_plan        jsonb not null
//   data               jsonb not null   -- full DiagnosticAnalysis for exact rehydration
//   generated_at       timestamptz not null default now()
//   created_at         timestamptz not null default now()
// RLS: users may select/insert/update rows where user_id = auth.uid().

import { supabase } from "@/integrations/supabase/client";
import type { DiagnosticAnalysis } from "@/modules/diagnostic/analysis";
import { toBackendError, withRetry } from "@/lib/backend";

const TABLE = "learning_plans";

export interface SavedLearningPlan {
  id: string;
  reportId: string | null;
  analysis: DiagnosticAnalysis;
  generatedAt: string;
}

interface Row {
  id: string;
  user_id: string;
  report_id: string | null;
  recommended_minutes: number;
  weak_concepts: unknown;
  activities: unknown;
  weekly_plan: unknown;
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

function rowToPlan(row: Row): SavedLearningPlan {
  return {
    id: row.id,
    reportId: row.report_id,
    analysis: row.data,
    generatedAt: row.generated_at,
  };
}

export const learningPlanService = {
  async save(
    analysis: DiagnosticAnalysis,
    reportId: string | null,
  ): Promise<SavedLearningPlan> {
    const userId = await requireUserId();
    const weakConcepts = analysis.subjects.flatMap((s) =>
      s.weak.map((t) => ({
        subject: s.subject,
        topic: t.topic,
        accuracy: t.accuracy,
      })),
    );
    const activities = analysis.subjects.flatMap((s) =>
      s.activities.map((a) => ({ subject: s.subject, activity: a })),
    );
    const generatedAt = new Date(analysis.completedAt || Date.now()).toISOString();
    const { data, error } = await supabase
      .from(TABLE)
      .insert({
        user_id: userId,
        report_id: reportId,
        recommended_minutes: analysis.weeklyPlan.totalMinutes,
        weak_concepts: weakConcepts,
        activities,
        weekly_plan: analysis.weeklyPlan,
        data: analysis,
        generated_at: generatedAt,
      })
      .select()
      .single();
    if (error) throw error;
    return rowToPlan(data as Row);
  },

  async latest(): Promise<SavedLearningPlan | null> {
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
      return data ? rowToPlan(data as Row) : null;
    });
  },
};
