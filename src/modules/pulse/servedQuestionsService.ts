// Served-question persistence — best-effort Supabase mirror, same pattern
// as roadmap/progressService.ts: called directly from the client (uses the
// signed-in student's own RLS session), never blocks or throws. If the
// student isn't signed in, or `served_questions` hasn't been migrated in
// yet (see docs/phase-9-weekly-pulse.md, docs/phase-10-served-questions-history.md),
// this fails silently — the local cache (servedQuestions.ts) is the source
// of truth the generator reads, including for "has this question already
// been served" — this table is history/audit only, never queried live for
// that decision, so keying it per-attempt doesn't change any lookup logic.
//
// Keyed on (user_id, question_id, attempt_id) rather than (user_id,
// question_id): the same question can legitimately be served more than
// once across a student's lifetime (diagnostic, then reused on a later
// pulse once the bank is exhausted) and each serving is its own historical
// fact — upserting on (user_id, question_id) alone overwrote the earlier
// row's attempt_type, erasing the fact it was first served elsewhere.

import { supabase } from "@/integrations/supabase/client";

const TABLE = "served_questions";

export async function recordServedQuestions(
  questionIds: string[],
  attemptType: "diagnostic" | "pulse",
  attemptId: string,
): Promise<void> {
  if (questionIds.length === 0) return;
  try {
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    const uid = userData?.user?.id;
    if (userErr || !uid) return;

    const payload = questionIds.map((question_id) => ({
      user_id: uid,
      question_id,
      attempt_id: attemptId,
      attempt_type: attemptType,
      served_at: new Date().toISOString(),
    }));

    const { error } = await supabase
      .from(TABLE)
      .upsert(payload, { onConflict: "user_id,question_id,attempt_id" });
    if (error && import.meta.env.DEV) {
      console.warn("[served-questions] remote save failed", error.message);
    }
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[served-questions] remote save error", err);
  }
}
