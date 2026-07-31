// Served-question tracking — localStorage-backed instant state, mirroring
// roadmap/progress.ts. Records every question_id a student has ever been
// shown (diagnostic or pulse) so a retest can be gated to *different*
// questions per concept — otherwise a "before/after" comparison would
// partly measure recall of a specific question, not the concept.

import { recordServedQuestions } from "./servedQuestionsService";

const KEY = "edurance.pulse.servedQuestions.v1";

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

export const servedQuestions = {
  getAll(): Set<string> {
    return read();
  },
  /** Optimistic local write + best-effort remote mirror. Never throws.
   *  `attemptId` distinguishes this serving from any other time the same
   *  question was served (see servedQuestionsService.ts) — pass the
   *  session/attempt id already generated for the diagnostic or pulse
   *  submission (e.g. `synthSession.session_id`). */
  markServed(questionIds: string[], attemptType: "diagnostic" | "pulse", attemptId: string): void {
    if (questionIds.length === 0) return;
    const set = read();
    for (const id of questionIds) set.add(id);
    write(set);
    void recordServedQuestions(questionIds, attemptType, attemptId);
  },
};
