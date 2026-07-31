// Served-question persistence — best-effort Supabase mirror, same pattern
// as roadmap/progressService.ts: called directly from the client (uses the
// signed-in student's own RLS session), never blocks or throws. If the
// student isn't signed in, or `served_questions` hasn't been migrated in
// yet (see docs/phase-9-weekly-pulse.md), this fails silently — the local
// cache (servedQuestions.ts) is the source of truth the generator reads.

import { supabase } from "@/integrations/supabase/client";

const TABLE = "served_questions";

export async function recordServedQuestions(
  questionIds: string[],
  attemptType: "diagnostic" | "pulse",
): Promise<void> {
  if (questionIds.length === 0) return;
  try {
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    const uid = userData?.user?.id;
    if (userErr || !uid) return;

    const payload = questionIds.map((question_id) => ({
      user_id: uid,
      question_id,
      attempt_type: attemptType,
      served_at: new Date().toISOString(),
    }));

    const { error } = await supabase
      .from(TABLE)
      .upsert(payload, { onConflict: "user_id,question_id" });
    if (error && import.meta.env.DEV) {
      console.warn("[served-questions] remote save failed", error.message);
    }
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[served-questions] remote save error", err);
  }
}
