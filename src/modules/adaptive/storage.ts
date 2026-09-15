import { mergeAttempts } from "./reconciliation";
import type { LearningAttempt, LearningDomain, StudentSkillMastery } from "./types";

export interface AdaptiveOutboxEntry {
  attempt: LearningAttempt;
  mastery: StudentSkillMastery;
  relatedMasteries?: StudentSkillMastery[];
}

const PREFIX = "edurance.adaptive.v1";

function key(studentId: string, part: "mastery" | "history" | "outbox"): string {
  return `${PREFIX}:${encodeURIComponent(studentId)}:${part}`;
}

function readJson<T>(storageKey: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(storageKey);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(storageKey: string, value: T): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const adaptiveStorage = {
  readMasteries(studentId: string): StudentSkillMastery[] {
    return readJson<StudentSkillMastery[]>(key(studentId, "mastery"), []);
  },

  writeMasteries(studentId: string, masteries: StudentSkillMastery[]): boolean {
    return writeJson(key(studentId, "mastery"), masteries);
  },

  upsertMastery(studentId: string, mastery: StudentSkillMastery): boolean {
    const current = this.readMasteries(studentId);
    const index = current.findIndex((entry) => entry.skillId === mastery.skillId);
    if (index >= 0) current[index] = mastery;
    else current.push(mastery);
    return this.writeMasteries(studentId, current);
  },

  readHistory(studentId: string, domain?: LearningDomain): LearningAttempt[] {
    const history = readJson<LearningAttempt[]>(key(studentId, "history"), []);
    return domain ? history.filter((attempt) => attempt.domain === domain) : history;
  },

  appendHistory(studentId: string, attempt: LearningAttempt): boolean {
    return this.mergeHistory(studentId, [attempt]);
  },

  mergeHistory(studentId: string, attempts: LearningAttempt[]): boolean {
    try {
      const merged = mergeAttempts(this.readHistory(studentId), attempts);
      return writeJson(key(studentId, "history"), merged);
    } catch {
      return false;
    }
  },

  readOutbox(studentId: string): AdaptiveOutboxEntry[] {
    return readJson<AdaptiveOutboxEntry[]>(key(studentId, "outbox"), []);
  },

  enqueue(studentId: string, entry: AdaptiveOutboxEntry): boolean {
    const outbox = this.readOutbox(studentId);
    const existing = outbox.find((queued) => queued.attempt.id === entry.attempt.id);
    if (existing) {
      try {
        mergeAttempts([existing.attempt], [entry.attempt]);
      } catch {
        return false;
      }
    } else outbox.push(entry);
    return writeJson(key(studentId, "outbox"), outbox);
  },

  removeFromOutbox(studentId: string, attemptId: string): boolean {
    return writeJson(
      key(studentId, "outbox"),
      this.readOutbox(studentId).filter((entry) => entry.attempt.id !== attemptId),
    );
  },

  countOutbox(studentId: string): number {
    return this.readOutbox(studentId).length;
  },
};
