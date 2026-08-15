// Writing Practice item progress — localStorage-backed instant state,
// mirroring modules/reading/progress.ts. Completing an item writes here
// first so the screen and progress indicator reflect it immediately;
// recordWritingItemCompleted() (progressService.ts) is a best-effort
// mirror to Supabase on top.
//
// Unlike /reading's per-stage counts, /writing's progress indicator is
// ONE combined count across letters and numbers together ("18 of 36
// characters practised") — this module doesn't group by kind for that
// reason, it just needs a total.

import { recordWritingItemCompleted, type WritingItemCompletedRecord } from "./progressService";
import type { CharacterKind } from "./types";

const KEY = "edurance.writing.completed.v1";

interface CompletedEntry {
  itemKind: CharacterKind;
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

export const writingProgress = {
  isCompleted(itemId: string): boolean {
    return itemId in read();
  },

  countCompleted(): number {
    return Object.keys(read()).length;
  },

  listCompletedIds(): string[] {
    return Object.keys(read());
  },

  /** Optimistic local write + best-effort remote mirror. Never throws. */
  markCompleted(itemId: string, itemKind: CharacterKind, now = Date.now()): void {
    const map = read();
    if (itemId in map) return; // already recorded — don't reset completedAt
    map[itemId] = { itemKind, completedAt: now };
    write(map);
    void recordWritingItemCompleted({ itemId, itemKind });
  },

  /** Merges remote-fetched completion records into the local cache —
   *  called once after progressService.fetchWritingProgress() resolves,
   *  so progress made on a different device shows up here too. Purely
   *  additive: never removes a local entry the remote fetch doesn't
   *  happen to include. */
  hydrateFromRemote(records: WritingItemCompletedRecord[], now = Date.now()): void {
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
