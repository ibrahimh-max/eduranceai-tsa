// Reading Practice item progress — localStorage-backed instant state,
// mirroring modules/roadmap/progress.ts. Completing an item writes here
// first so the screen and progress indicator reflect it immediately;
// recordReadingItemCompleted() (progressService.ts) is a best-effort
// mirror to Supabase on top — parent reports read from Supabase, this
// local cache exists purely so the child's own device never waits on a
// network round-trip mid-practice.

import { recordReadingItemCompleted, type ReadingItemCompletedRecord } from "./progressService";
import type { ReadingItemType } from "./types";

const KEY = "edurance.reading.completed.v1";

interface CompletedEntry {
  itemType: ReadingItemType;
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
        typeof (v as CompletedEntry).itemType === "string"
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

export const readingProgress = {
  isCompleted(itemId: string): boolean {
    return itemId in read();
  },

  /** Count of completed items for one stage (letters/numbers/words) — the
   *  "X of Y letters" style indicator draws from this, never a percentage. */
  countCompletedByType(itemType: ReadingItemType): number {
    return Object.values(read()).filter((e) => e.itemType === itemType).length;
  },

  listCompletedIds(): string[] {
    return Object.keys(read());
  },

  /** Optimistic local write + best-effort remote mirror. Never throws. */
  markCompleted(itemId: string, itemType: ReadingItemType, now = Date.now()): void {
    const map = read();
    if (itemId in map) return; // already recorded — don't reset completedAt
    map[itemId] = { itemType, completedAt: now };
    write(map);
    void recordReadingItemCompleted({ itemId, itemType });
  },

  /** Merges remote-fetched completion records into the local cache —
   *  called once after progressService.fetchReadingProgress() resolves, so
   *  progress made on a different device shows up here too. Purely
   *  additive (union): never removes a local entry the remote fetch
   *  doesn't happen to include (e.g. it failed, or ran before a very
   *  recent local write finished syncing). */
  hydrateFromRemote(records: ReadingItemCompletedRecord[], now = Date.now()): void {
    if (records.length === 0) return;
    const map = read();
    let changed = false;
    for (const r of records) {
      if (!(r.itemId in map)) {
        map[r.itemId] = { itemType: r.itemType, completedAt: now };
        changed = true;
      }
    }
    if (changed) write(map);
  },
};
