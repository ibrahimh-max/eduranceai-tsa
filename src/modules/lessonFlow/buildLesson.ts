// Builds the entries of one lesson queue. Pure.

import type { QueueEntry } from "./lessonQueue";

/** New items (letters or numbers) in one lesson. */
export const LESSON_NEW_ITEMS = 4;
/** Review items from earlier lessons in one lesson, when there are enough. */
export const LESSON_REVIEW_MIN = 4;
export const LESSON_REVIEW_MAX = 6;
/** A lesson is 8 to 10 items. A brand-new learner has nothing to review yet,
 *  so their lesson is topped up with more new items to reach the minimum. */
export const LESSON_MIN_ITEMS = 8;
export const LESSON_MAX_ITEMS = 10;
/** Reviews always include the most recently learned items (yesterday's new
 *  ones), then items spread across everything learned before. */
export const RECENT_REVIEWS = 2;

/** The next `size` items in curriculum order, starting at `startId` and
 *  skipping ones already finished (the start item is always included). */
export function sequentialLesson(
  orderedIds: readonly string[],
  startId: string,
  size: number,
  completed: ReadonlySet<string> = new Set(),
): QueueEntry[] {
  const start = Math.max(0, orderedIds.indexOf(startId));
  const ids = [orderedIds[start] ?? startId];
  for (let i = start + 1; i < orderedIds.length && ids.length < size; i++) {
    if (!completed.has(orderedIds[i])) ids.push(orderedIds[i]);
  }
  return ids.map((itemId) => ({ itemId, role: "new" as const }));
}

/** `count` items from `learned` (oldest first): the most recent ones, then
 *  evenly spaced picks across the older ones, so review is spread out rather
 *  than always the same few. */
export function spacedReviews(learned: readonly string[], count: number): string[] {
  if (count <= 0 || learned.length === 0) return [];
  if (learned.length <= count) return [...learned].reverse();
  const recent = learned.slice(-Math.min(RECENT_REVIEWS, count)).reverse();
  const older = learned.slice(0, learned.length - recent.length);
  const want = count - recent.length;
  const picks: string[] = [];
  for (let k = 0; k < want; k++) {
    // Evenly across the older items, newest-first spacing.
    const index = older.length - 1 - Math.floor(((k + 0.5) * older.length) / want);
    const id = older[Math.max(0, Math.min(older.length - 1, index))];
    if (!picks.includes(id)) picks.push(id);
  }
  return [...recent, ...picks];
}

/** One lesson: about LESSON_NEW_ITEMS new items starting at `startId`, and
 *  LESSON_REVIEW_MIN to LESSON_REVIEW_MAX review items from earlier lessons
 *  (items due for review first, then spaced ones), interleaved so the child
 *  meets a review between new items: N R N R N R N R R R. The start item is
 *  always first. */
export function buildLesson(input: {
  orderedIds: readonly string[];
  startId: string;
  completed: ReadonlySet<string>;
  /** Items marked for review (e.g. skipped yesterday), most urgent first. */
  dueReviews?: readonly string[];
}): QueueEntry[] {
  const { orderedIds, startId, completed } = input;
  const fresh = sequentialLesson(orderedIds, startId, LESSON_NEW_ITEMS, completed).map((e) => e.itemId);
  const freshSet = new Set(fresh);
  const due = (input.dueReviews ?? []).filter((id) => !freshSet.has(id) && orderedIds.includes(id));
  const startIndex = Math.max(0, orderedIds.indexOf(startId));
  const learned = orderedIds.filter(
    (id, i) => i < startIndex && completed.has(id) && !freshSet.has(id) && !due.includes(id),
  );
  const reviews = due.slice(0, LESSON_REVIEW_MAX);
  if (reviews.length < LESSON_REVIEW_MIN) {
    reviews.push(...spacedReviews(learned, LESSON_REVIEW_MIN - reviews.length));
  }
  // Not enough to review (a new learner): more new items instead.
  if (fresh.length + reviews.length < LESSON_MIN_ITEMS) {
    const more = sequentialLesson(
      orderedIds,
      startId,
      LESSON_MIN_ITEMS - reviews.length,
      completed,
    ).map((e) => e.itemId);
    for (const id of more) if (!freshSet.has(id)) (fresh.push(id), freshSet.add(id));
  }
  const entries: QueueEntry[] = [];
  const pending = [...reviews];
  for (const id of fresh) {
    entries.push({ itemId: id, role: "new" });
    const next = pending.shift();
    if (next) entries.push({ itemId: next, role: "review" });
  }
  for (const id of pending) entries.push({ itemId: id, role: "review" });
  return entries.slice(0, LESSON_MAX_ITEMS);
}

/** Where the next lesson starts: the first unfinished item after the
 *  furthest new item this lesson reached (curriculum order). */
export function nextLessonStart(
  orderedIds: readonly string[],
  lesson: readonly QueueEntry[],
  completed: ReadonlySet<string>,
): string {
  const furthest = Math.max(
    -1,
    ...lesson.filter((e) => e.role !== "review").map((e) => orderedIds.indexOf(e.itemId)),
  );
  for (let i = furthest + 1; i < orderedIds.length; i++) {
    if (!completed.has(orderedIds[i])) return orderedIds[i];
  }
  return orderedIds[Math.min(furthest + 1, orderedIds.length - 1)] ?? orderedIds[0];
}
