// Teacher-share tracking persistence — best-effort Supabase mirror, same
// pattern as modules/pulse/schedulingService.ts. A dedicated single-row-
// per-user table, same reasoning as pulse_schedule: this marker doesn't
// belong bolted onto an existing, differently-owned table.

import { supabase } from "@/integrations/supabase/client";

const TABLE = "parent_teacher_share";

export async function recordTeacherShare(lastSharedAt: number): Promise<void> {
  try {
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    const uid = userData?.user?.id;
    if (userErr || !uid) return;

    const { error } = await supabase
      .from(TABLE)
      .upsert(
        { user_id: uid, last_shared_at: new Date(lastSharedAt).toISOString() },
        { onConflict: "user_id" },
      );
    if (error && import.meta.env.DEV) {
      console.warn("[teacher-share] remote save failed", error.message);
    }
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[teacher-share] remote save error", err);
  }
}

export async function fetchTeacherShare(): Promise<number | null> {
  try {
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    const uid = userData?.user?.id;
    if (userErr || !uid) return null;

    const { data, error } = await supabase.from(TABLE).select("*").eq("user_id", uid).maybeSingle();
    if (error || !data) return null;
    return new Date(data.last_shared_at).getTime();
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[teacher-share] remote load error", err);
    return null;
  }
}
