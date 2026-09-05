import { MAX_LOCAL_HISTORY } from "./constants";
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

function writeJson<T>(storageKey: string, value: T): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(storageKey, JSON.stringify(value));
}

export const adaptiveStorage = {
  readMasteries(studentId: string): StudentSkillMastery[] {
    return readJson<StudentSkillMastery[]>(key(studentId, "mastery"), []);
  },

  writeMasteries(studentId: string, masteries: StudentSkillMastery[]): void {
    writeJson(key(studentId, "mastery"), masteries);
  },

  upsertMastery(studentId: string, mastery: StudentSkillMastery): void {
    const current = this.readMasteries(studentId);
    const index = current.findIndex((entry) => entry.skillId === mastery.skillId);
    if (index >= 0) current[index] = mastery;
    else current.push(mastery);
    this.writeMasteries(studentId, current);
  },

  readHistory(studentId: string, domain?: LearningDomain): LearningAttempt[] {
    const history = readJson<LearningAttempt[]>(key(studentId, "history"), []);
    return domain ? history.filter((attempt) => attempt.domain === domain) : history;
  },

  appendHistory(studentId: string, attempt: LearningAttempt): void {
    const history = this.readHistory(studentId).filter((entry) => entry.id !== attempt.id);
    history.push(attempt);
    writeJson(key(studentId, "history"), history.slice(-MAX_LOCAL_HISTORY));
  },

  mergeHistory(studentId: string, attempts: LearningAttempt[]): void {
    const byId = new Map(this.readHistory(studentId).map((attempt) => [attempt.id, attempt]));
    for (const attempt of attempts) byId.set(attempt.id, attempt);
    const merged = [...byId.values()]
      .sort((a, b) => a.completedAt.localeCompare(b.completedAt))
      .slice(-MAX_LOCAL_HISTORY);
    writeJson(key(studentId, "history"), merged);
  },

  readOutbox(studentId: string): AdaptiveOutboxEntry[] {
    return readJson<AdaptiveOutboxEntry[]>(key(studentId, "outbox"), []);
  },

  enqueue(studentId: string, entry: AdaptiveOutboxEntry): void {
    const outbox = this.readOutbox(studentId);
    if (!outbox.some((queued) => queued.attempt.id === entry.attempt.id)) outbox.push(entry);
    writeJson(key(studentId, "outbox"), outbox);
  },

  removeFromOutbox(studentId: string, attemptId: string): void {
    writeJson(
      key(studentId, "outbox"),
      this.readOutbox(studentId).filter((entry) => entry.attempt.id !== attemptId),
    );
  },
};
