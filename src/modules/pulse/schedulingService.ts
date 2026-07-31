// Pulse scheduling persistence — best-effort Supabase mirror, same pattern
// as roadmap/progressService.ts. `nextPulseDue` lives conceptually "on the
// student profile" (EDURANCE.md Section 4.9), but is stored in its own
// table rather than added to `student_profiles` directly: that table's
// service (modules/students/service.ts) upserts a fixed, fully-specified
// row shape on every onboarding save, so bolting scheduling columns onto
// it risks a profile-only save clobbering pulse state (or vice versa).
// A dedicated table keyed 1:1 by user_id avoids that coupling — same
// reasoning as diagnostic_attempts / moderation_log / roadmap_concept_progress
// each getting their own table instead of overloading an existing one.

import { supabase } from "@/integrations/supabase/client";

const TABLE = "pulse_schedule";

export interface PulseScheduleRow {
  nextPulseDue: number;
  lastAttemptAt: number;
  lastAttemptType: "diagnostic" | "pulse";
}

export async function recordPulseSchedule(row: PulseScheduleRow): Promise<void> {
  try {
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    const uid = userData?.user?.id;
    if (userErr || !uid) return;

    const payload = {
      user_id: uid,
      next_pulse_due: new Date(row.nextPulseDue).toISOString(),
      last_attempt_at: new Date(row.lastAttemptAt).toISOString(),
      last_attempt_type: row.lastAttemptType,
    };

    const { error } = await supabase.from(TABLE).upsert(payload, { onConflict: "user_id" });
    if (error && import.meta.env.DEV) {
      console.warn("[pulse-schedule] remote save failed", error.message);
    }
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[pulse-schedule] remote save error", err);
  }
}

export async function fetchPulseSchedule(): Promise<PulseScheduleRow | null> {
  try {
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    const uid = userData?.user?.id;
    if (userErr || !uid) return null;

    const { data, error } = await supabase
      .from(TABLE)
      .select("*")
      .eq("user_id", uid)
      .maybeSingle();
    if (error || !data) return null;
    return {
      nextPulseDue: new Date(data.next_pulse_due).getTime(),
      lastAttemptAt: new Date(data.last_attempt_at).getTime(),
      lastAttemptType: data.last_attempt_type,
    };
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[pulse-schedule] remote load error", err);
    return null;
  }
}
