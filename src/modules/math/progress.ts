// Number Recognition & Counting item progress — localStorage-backed
// instant state, mirroring modules/reading/progress.ts. Completing an item
// writes here first so the screen reflects it immediately;
// recordMathItemCompleted() (progressService.ts) is a best-effort mirror
// to Supabase on top.

import { recordMathItemCompleted, type MathItemCompletedRecord } from "./progressService";
import type { MathItemKind } from "./types";

const KEY = "edurance.math.completed.v1";

interface CompletedEntry {
  itemKind: MathItemKind;
  completedAt: number;
}

type CompletedMap = Record<string, CompletedEntry>;

function read(): CompletedMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    const out: CompletedMap = {};
    for (const [id, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (
        v &&
        typeof v === "object" &&
        typeof (v as CompletedEntry).completedAt === "number" &&
        typeof (v as CompletedEntry).itemKind === "string"
      ) {
        out[id] = v as CompletedEntry;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function write(map: CompletedMap) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    // ignore quota / private mode failures
  }
}

export const mathProgress = {
  isCompleted(itemId: string): boolean {
    return itemId in read();
  },

  listCompletedIds(): string[] {
    return Object.keys(read());
  },

  /** Optimistic local write + best-effort remote mirror. Never throws. */
  markCompleted(itemId: string, itemKind: MathItemKind, now = Date.now()): void {
    const map = read();
    if (itemId in map) return; // already recorded — don't reset completedAt
    map[itemId] = { itemKind, completedAt: now };
    write(map);
    void recordMathItemCompleted({ itemId, itemKind });
  },

  /** Merges remote-fetched completion records into the local cache —
   *  purely additive (union), same contract as reading/progress.ts. */
  hydrateFromRemote(records: MathItemCompletedRecord[], now = Date.now()): void {
    if (records.length === 0) return;
    const map = read();
    let changed = false;
    for (const r of records) {
      if (!(r.itemId in map)) {
        map[r.itemId] = { itemKind: r.itemKind, completedAt: now };
        changed = true;
      }
    }
    if (changed) write(map);
  },
};
