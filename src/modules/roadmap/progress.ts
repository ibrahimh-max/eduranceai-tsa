// Roadmap concept progress — localStorage-backed instant state, mirroring
// modules/learning/storage.ts. "Mark as Understood" writes here first so the
// roadmap reflects it immediately; recordConceptUnderstood() (progressService.ts)
// is a best-effort mirror to Supabase on top, same "never blocks the UI"
// convention as attemptService.ts / moderationLog.ts.

import { recordConceptUnderstood } from "./progressService";

const KEY = "edurance.roadmap.completed.v1";

function conceptKey(board: string | undefined, subject: string, concept: string): string {
  return `${(board ?? "").toLowerCase()}::${subject.toLowerCase()}::${concept}`;
}

function read(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return new Set();
    return new Set(arr.filter((v): v is string => typeof v === "string"));
  } catch {
    return new Set();
  }
}

function write(set: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify([...set]));
  } catch {
    // ignore quota / private mode failures
  }
}

export const roadmapProgress = {
  isUnderstood(board: string | undefined, subject: string, concept: string): boolean {
    return read().has(conceptKey(board, subject, concept));
  },
  /** Optimistic local write + best-effort remote mirror. Never throws. */
  markUnderstood(board: string | undefined, subject: string, concept: string): void {
    const s = read();
    s.add(conceptKey(board, subject, concept));
    write(s);
    void recordConceptUnderstood({ board: board ?? "", subject, concept, status: "complete" });
  },
};
