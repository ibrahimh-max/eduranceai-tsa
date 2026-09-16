// Number Recognition & Counting progress persistence — best-effort
// Supabase mirror, same pattern as modules/reading/progressService.ts:
// called directly from the client (uses the signed-in parent's own RLS
// session), never blocks or throws back to the caller. If nobody's signed
// in, this fails silently and the local cache (progress.ts) keeps the
// screen working.

import { supabase } from "@/integrations/supabase/client";
import type { MathItemKind } from "./types";

const TABLE = "math_item_progress";

export interface MathItemCompletedRecord {
  itemId: string;
  itemKind: MathItemKind;
}

export async function recordMathItemCompleted(record: MathItemCompletedRecord): Promise<void> {
  try {
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    const uid = userData?.user?.id;
    if (userErr || !uid) return;

    const payload = {
      user_id: uid,
      item_id: record.itemId,
      item_kind: record.itemKind,
      completed_at: new Date().toISOString(),
    };

    const { error } = await supabase.from(TABLE).upsert(payload, { onConflict: "user_id,item_id" });
    if (error && import.meta.env.DEV) {
      console.warn("[math-progress] remote save failed", error.message);
    }
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[math-progress] remote save error", err);
  }
}

/** Every completed Math item for the signed-in parent's account — the
 *  source a parent report reconciles against on load, same "cache-first,
 *  remote reconciles" shape as reading/progressService.ts. Returns [] (not
 *  an error) on any failure so callers can render the local cache without
 *  special-casing. */
export async function fetchMathProgress(): Promise<MathItemCompletedRecord[]> {
  try {
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    const uid = userData?.user?.id;
    if (userErr || !uid) return [];

    const { data, error } = await supabase
      .from(TABLE)
      .select("item_id, item_kind")
      .eq("user_id", uid);
    if (error) {
      if (import.meta.env.DEV) console.warn("[math-progress] remote load failed", error.message);
      return [];
    }
    return (data ?? []).map((row) => ({
      itemId: row.item_id as string,
      itemKind: row.item_kind as MathItemKind,
    }));
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[math-progress] remote load error", err);
    return [];
  }
}
