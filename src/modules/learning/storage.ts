// Learning progress storage — localStorage-backed placeholder persistence.
// Tracks which concept-level lectures the student has completed so the
// Lecture Queue / Roadmap can unlock the next step. No backend.

const KEY = "edurance.learning.completed.v1";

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

export const learningProgress = {
  getCompleted(): string[] {
    return [...read()];
  },
  isCompleted(conceptId: string): boolean {
    return read().has(conceptId);
  },
  markCompleted(conceptId: string): void {
    const s = read();
    s.add(conceptId);
    write(s);
  },
  clear(conceptId: string): void {
    const s = read();
    s.delete(conceptId);
    write(s);
  },
  reset(): void {
    write(new Set());
  },
};
