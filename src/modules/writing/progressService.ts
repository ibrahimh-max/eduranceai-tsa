// Writing Practice progress persistence — best-effort Supabase mirror,
// same pattern as modules/reading/progressService.ts (itself mirroring
// modules/roadmap/progressService.ts): called directly from the client
// using the signed-in parent's own RLS session, never blocks or throws.
// If nobody's signed in, or `writing_item_progress` hasn't been migrated
// in yet (see docs/phase-12-writing-practice.md), this fails silently and
// the local cache (progress.ts) keeps the screen working.

import { supabase } from "@/integrations/supabase/client";
import type { CharacterKind } from "./types";

const TABLE = "writing_item_progress";

export interface WritingItemCompletedRecord {
  itemId: string;
  itemKind: CharacterKind;
}

export async function recordWritingItemCompleted(
  record: WritingItemCompletedRecord,
): Promise<void> {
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

    const { error } = await supabase
      .from(TABLE)
      .upsert(payload, { onConflict: "user_id,item_id" });
    if (error && import.meta.env.DEV) {
      console.warn("[writing-progress] remote save failed", error.message);
    }
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[writing-progress] remote save error", err);
  }
}

/** Every completed writing item for the signed-in parent's account — the
 *  source a parent report ("18 of 36 characters practised") reconciles
 *  against on load, same "cache-first, remote reconciles" shape as
 *  mriStorage.ts / modules/reading/progressService.ts. Returns [] (not an
 *  error) on any failure so callers can render the local cache without
 *  special-casing. */
export async function fetchWritingProgress(): Promise<WritingItemCompletedRecord[]> {
  try {
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    const uid = userData?.user?.id;
    if (userErr || !uid) return [];

    const { data, error } = await supabase
      .from(TABLE)
      .select("item_id, item_kind")
      .eq("user_id", uid);
    if (error) {
      if (import.meta.env.DEV) console.warn("[writing-progress] remote load failed", error.message);
      return [];
    }
    return (data ?? []).map((row) => ({
      itemId: row.item_id as string,
      itemKind: row.item_kind as CharacterKind,
    }));
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[writing-progress] remote load error", err);
    return [];
  }
}
