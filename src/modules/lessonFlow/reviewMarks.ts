// Items the child struggled with, to come back to the next day. Stored in the
// browser only (no names, no audio): domain -> item id -> the day it is due.
// Any storage failure is ignored; the lesson never depends on it.

export type ReviewDomain = "reading" | "math" | "writing";

export interface ReviewMark {
  /** Local calendar day it is due, YYYY-MM-DD. */
  dueOn: string;
  markedAt: string;
}

type Store = Partial<Record<ReviewDomain, Record<string, ReviewMark>>>;

export const REVIEW_MARKS_KEY = "edurance.reviewMarks.v1";

/** Local calendar day, YYYY-MM-DD. */
export function localDay(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

function read(): Store {
  try {
    const raw = storage()?.getItem(REVIEW_MARKS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Store) : {};
  } catch {
    return {};
  }
}

function write(store: Store): void {
  try {
    storage()?.setItem(REVIEW_MARKS_KEY, JSON.stringify(store));
  } catch {
    /* storage full or blocked: the review simply isn't remembered */
  }
}

/** Marks an item for review tomorrow (an earlier due day is kept). */
export function markForReview(domain: ReviewDomain, itemId: string, now = new Date()): void {
  const store = read();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const dueOn = localDay(tomorrow);
  const existing = store[domain]?.[itemId];
  if (existing && existing.dueOn <= dueOn) return;
  store[domain] = { ...(store[domain] ?? {}), [itemId]: { dueOn, markedAt: now.toISOString() } };
  write(store);
}

/** Item ids due for review on or before `now`'s day, oldest first. */
export function dueReviews(domain: ReviewDomain, now = new Date()): string[] {
  const today = localDay(now);
  return Object.entries(read()[domain] ?? {})
    .filter(([, mark]) => typeof mark?.dueOn === "string" && mark.dueOn <= today)
    .sort((a, b) => a[1].dueOn.localeCompare(b[1].dueOn) || a[0].localeCompare(b[0]))
    .map(([id]) => id);
}

/** Every marked item, due or not. */
export function reviewMarks(domain: ReviewDomain): Record<string, ReviewMark> {
  return { ...(read()[domain] ?? {}) };
}

/** The item was learned in a review: no longer due. */
export function clearReview(domain: ReviewDomain, itemId: string): void {
  const store = read();
  if (!store[domain]?.[itemId]) return;
  const { [itemId]: _done, ...rest } = store[domain]!;
  store[domain] = rest;
  write(store);
}
