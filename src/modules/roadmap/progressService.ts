// Roadmap concept progress persistence — best-effort Supabase mirror for
// "Mark as Understood", same pattern as diagnostic/attemptService.ts:
// called directly from the client (uses the signed-in student's own RLS
// session), never blocks or throws back to the caller. If the student isn't
// signed in, or `roadmap_concept_progress` hasn't been migrated in yet (see
// docs/phase-7-teaching-screen.md), this fails silently.

import { supabase } from "@/integrations/supabase/client";

const TABLE = "roadmap_concept_progress";

export interface ConceptUnderstoodRecord {
  board: string;
  subject: string;
  concept: string;
  status: "complete";
}

export async function recordConceptUnderstood(
  record: ConceptUnderstoodRecord,
): Promise<void> {
  try {
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    const uid = userData?.user?.id;
    if (userErr || !uid) return;

    const payload = {
      user_id: uid,
      board: record.board,
      subject: record.subject,
      concept: record.concept,
      status: record.status,
      completed_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from(TABLE)
      .upsert(payload, { onConflict: "user_id,subject,concept" });
    if (error && import.meta.env.DEV) {
      console.warn("[roadmap-progress] remote save failed", error.message);
    }
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[roadmap-progress] remote save error", err);
  }
}

/** Inverse of recordConceptUnderstood — fires when a Weekly Pulse retest
 *  shows a previously-mastered concept has regressed below the mastery
 *  threshold. Deletes the row rather than upserting a "not complete"
 *  status so isUnderstood()-style reads elsewhere stay a simple presence
 *  check. */
export async function recordConceptRegressed(
  record: Omit<ConceptUnderstoodRecord, "status">,
): Promise<void> {
  try {
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    const uid = userData?.user?.id;
    if (userErr || !uid) return;

    const { error } = await supabase
      .from(TABLE)
      .delete()
      .eq("user_id", uid)
      .eq("subject", record.subject)
      .eq("concept", record.concept);
    if (error && import.meta.env.DEV) {
      console.warn("[roadmap-progress] remote clear failed", error.message);
    }
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[roadmap-progress] remote clear error", err);
  }
}
