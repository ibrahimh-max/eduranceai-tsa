// Local placeholder persistence for the latest diagnostic run.
// Future sprints (Reports) will read from here.

import type { DiagnosticAnswer } from "./types";

const KEY = "edurance.diagnostic.latest";

export interface StoredDiagnostic {
  completedAt: number;
  durationSec: number;
  answers: DiagnosticAnswer[];
}

export const diagnosticStorage = {
  save(data: StoredDiagnostic) {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      /* ignore */
    }
  },
  load(): StoredDiagnostic | null {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(KEY);
      return raw ? (JSON.parse(raw) as StoredDiagnostic) : null;
    } catch {
      return null;
    }
  },
  clear() {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(KEY);
  },
};
