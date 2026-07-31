// Diagnostic attempt persistence.
//
// Records the outcome of the server-side speed-run / suspect-question
// validation (`@/lib/diagnostic-validation.functions`) against
// `public.diagnostic_attempts` so a rejected or flagged attempt is
// recoverable for admin review even though no report was generated for it.
//
// Best-effort, like `mriStorage.ts`: never throws to callers. If the
// student isn't signed in, or the `status`/`suspect_count` columns haven't
// been migrated in yet (see docs/phase-4-speed-run-validation.md), this
// fails silently and the diagnostic flow keeps working.

import { supabase } from "@/integrations/supabase/client";
import type { DiagnosticAttemptStatus } from "@/lib/diagnostic-validation.functions";

const TABLE = "diagnostic_attempts";

export interface DiagnosticAttemptRecord {
  board: string;
  grade: number;
  status: DiagnosticAttemptStatus;
  /** Wall-clock ms epoch. */
  startedAt: number;
  completedAt: number;
  /** Active engagement seconds, as computed server-side — never
   *  wall-clock (completedAt - startedAt). */
  activeSec: number;
  suspectCount: number;
  /** Distinguishes the initial 40-question diagnostic from a 10-question
   *  Weekly Pulse Check retest (EDURANCE.md Section 4.9). Defaults to
   *  "diagnostic" so every existing caller is unaffected. */
  type?: "diagnostic" | "pulse";
}

export async function recordDiagnosticAttempt(
  record: DiagnosticAttemptRecord,
): Promise<void> {
  try {
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    const uid = userData?.user?.id;
    if (userErr || !uid) return;

    const payload = {
      user_id: uid,
      board: record.board,
      grade: record.grade,
      status: record.status,
      started_at: new Date(record.startedAt).toISOString(),
      completed_at: new Date(record.completedAt).toISOString(),
      duration_sec: record.activeSec,
      suspect_count: record.suspectCount,
      type: record.type ?? "diagnostic",
    };

    const { error } = await supabase.from(TABLE).insert(payload);
    if (error && import.meta.env.DEV) {
      console.warn("[diagnostic-attempt] remote save failed", error.message);
    }
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[diagnostic-attempt] remote save error", err);
  }
}
