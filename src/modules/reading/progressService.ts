// Reading Practice progress persistence — best-effort Supabase mirror,
// same pattern as modules/roadmap/progressService.ts: called directly from
// the client (uses the signed-in parent's own RLS session), never blocks
// or throws back to the caller. If nobody's signed in, or
// `reading_item_progress` hasn't been migrated in yet (see
// docs/phase-11-reading-practice.md), this fails silently and the local
// cache (progress.ts) keeps the screen working.

import { supabase } from "@/integrations/supabase/client";
import type { ReadingItemType } from "./types";

const TABLE = "reading_item_progress";

export interface ReadingItemCompletedRecord {
  itemId: string;
  itemType: ReadingItemType;
}

export async function recordReadingItemCompleted(
  record: ReadingItemCompletedRecord,
): Promise<void> {
  try {
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    const uid = userData?.user?.id;
    if (userErr || !uid) return;

    const payload = {
      user_id: uid,
      item_id: record.itemId,
      item_type: record.itemType,
      completed_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from(TABLE)
      .upsert(payload, { onConflict: "user_id,item_id" });
    if (error && import.meta.env.DEV) {
      console.warn("[reading-progress] remote save failed", error.message);
    }
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[reading-progress] remote save error", err);
  }
}

/** Every completed reading item for the signed-in parent's account, most
 *  recent first — the source a parent report ("14 of 26 letters
 *  completed") reconciles against on load, same "cache-first, remote
 *  reconciles" shape as mriStorage.ts. Returns [] (not an error) on any
 *  failure so callers can render the local cache without special-casing. */
export async function fetchReadingProgress(): Promise<ReadingItemCompletedRecord[]> {
  try {
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    const uid = userData?.user?.id;
    if (userErr || !uid) return [];

    const { data, error } = await supabase
      .from(TABLE)
      .select("item_id, item_type")
      .eq("user_id", uid);
    if (error) {
      if (import.meta.env.DEV) console.warn("[reading-progress] remote load failed", error.message);
      return [];
    }
    return (data ?? []).map((row) => ({
      itemId: row.item_id as string,
      itemType: row.item_type as ReadingItemType,
    }));
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[reading-progress] remote load error", err);
    return [];
  }
}
