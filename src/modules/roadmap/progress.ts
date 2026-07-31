// Roadmap concept progress — localStorage-backed instant state, mirroring
// modules/learning/storage.ts. "Mark as Understood" writes here first so the
// roadmap reflects it immediately; recordConceptUnderstood() (progressService.ts)
// is a best-effort mirror to Supabase on top, same "never blocks the UI"
// convention as attemptService.ts / moderationLog.ts.
//
// Stores a completion TIMESTAMP per concept (not just a boolean) — the
// Weekly Pulse Check (modules/pulse/generate.ts) needs to know which
// concepts were completed in the last 7 days vs ~14 days ago to pick its
// question set, so "when" is load-bearing, not just "whether".

import { recordConceptUnderstood, recordConceptRegressed } from "./progressService";

const KEY = "edurance.roadmap.completed.v1";

export interface CompletedConcept {
  board: string;
  subject: string;
  concept: string;
  completedAt: number;
}

function conceptKey(board: string | undefined, subject: string, concept: string): string {
  return `${(board ?? "").toLowerCase()}::${subject.toLowerCase()}::${concept}`;
}

function parseKey(key: string): { board: string; subject: string; concept: string } {
  const [board, subject, ...rest] = key.split("::");
  return { board, subject, concept: rest.join("::") };
}

/** Reads the raw store, transparently upgrading the old `Set`-shaped
 *  (array of keys, no timestamp) format some browsers may still have
 *  cached — legacy entries are treated as completed "now" rather than
 *  losing them. */
function read(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      const now = Date.now();
      const out: Record<string, number> = {};
      for (const k of parsed) if (typeof k === "string") out[k] = now;
      return out;
    }
    if (parsed && typeof parsed === "object") {
      const out: Record<string, number> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === "number") out[k] = v;
      }
      return out;
    }
    return {};
  } catch {
    return {};
  }
}

function write(map: Record<string, number>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    // ignore quota / private mode failures
  }
}

export const roadmapProgress = {
  isUnderstood(board: string | undefined, subject: string, concept: string): boolean {
    return conceptKey(board, subject, concept) in read();
  },
  completedAt(board: string | undefined, subject: string, concept: string): number | null {
    return read()[conceptKey(board, subject, concept)] ?? null;
  },
  /** Optimistic local write + best-effort remote mirror. Never throws. */
  markUnderstood(board: string | undefined, subject: string, concept: string, now = Date.now()): void {
    const map = read();
    map[conceptKey(board, subject, concept)] = now;
    write(map);
    void recordConceptUnderstood({ board: board ?? "", subject, concept, status: "complete" });
  },
  /** Inverse of markUnderstood — a Weekly Pulse retest showing a concept
   *  has regressed below mastery must clear this, or the concept shows a
   *  green "Understood" badge and a "Fix First" priority at the same
   *  time. No-op if the concept wasn't marked understood in the first
   *  place. */
  unmarkUnderstood(board: string | undefined, subject: string, concept: string): void {
    const map = read();
    const key = conceptKey(board, subject, concept);
    if (!(key in map)) return;
    delete map[key];
    write(map);
    void recordConceptRegressed({ board: board ?? "", subject, concept });
  },
  /** Every completed concept, newest first — the pool the Weekly Pulse
   *  Check draws its "worked on recently" / "spaced repetition" slots from. */
  listCompleted(): CompletedConcept[] {
    return Object.entries(read())
      .map(([key, completedAt]) => ({ ...parseKey(key), completedAt }))
      .sort((a, b) => b.completedAt - a.completedAt);
  },
};
