// Builds the entries of one lesson queue. Pure.
//
// ORDER IS THE RULE: the lesson's own items run strictly forward through the
// curriculum — after item N comes item N+1, never an earlier item. Review of
// earlier items is NOT mixed in between (it used to be: N R N R N R…, which a
// returning child read as random skipping back and forth — letters i h j g k e
// instead of i j k l). Review comes afterwards, as its own block the screen
// labels "Quick review", capped at REVIEW_BLOCK_MAX items.

import type { QueueEntry } from "./lessonQueue";

/** New items (letters or numbers) in one lesson, at least. */
export const LESSON_NEW_ITEMS = 4;
/** The review block after the lesson's new items: at most 3, so it stays a
 *  short, recognisable coda rather than half the lesson. */
export const REVIEW_BLOCK_MAX = 3;
/** A lesson is 8 to 10 items. Reviews are capped at REVIEW_BLOCK_MAX, so the
 *  new items make up the rest (a brand-new learner has nothing to review yet
 *  and gets all new items). */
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

/** One lesson: the new items in curriculum order from `startId`, then the
 *  review block (items due for review first, then spaced ones). The start item
 *  is always first; no earlier item ever appears between two new ones. */
export function buildLesson(input: {
  orderedIds: readonly string[];
  startId: string;
  completed: ReadonlySet<string>;
  /** Items marked for review (e.g. skipped yesterday), most urgent first. */
  dueReviews?: readonly string[];
}): QueueEntry[] {
  const { orderedIds, startId, completed } = input;
  const startIndex = Math.max(0, orderedIds.indexOf(startId));
  const ahead = new Set(sequentialLesson(orderedIds, startId, LESSON_MAX_ITEMS, completed).map((e) => e.itemId));
  const due = (input.dueReviews ?? []).filter((id) => !ahead.has(id) && orderedIds.includes(id));
  const learned = orderedIds.filter(
    (id, i) => i < startIndex && completed.has(id) && !ahead.has(id) && !due.includes(id),
  );
  const reviews = due.slice(0, REVIEW_BLOCK_MAX);
  if (reviews.length < REVIEW_BLOCK_MAX) {
    reviews.push(...spacedReviews(learned, REVIEW_BLOCK_MAX - reviews.length));
  }
  // The new items fill the lesson up to its usual length; the review block is
  // short, so there is always room for at least LESSON_NEW_ITEMS of them.
  const newCount = Math.max(LESSON_NEW_ITEMS, LESSON_MIN_ITEMS - reviews.length);
  const fresh = sequentialLesson(orderedIds, startId, newCount, completed);
  return [...fresh, ...reviews.map((itemId) => ({ itemId, role: "review" as const }))].slice(0, LESSON_MAX_ITEMS);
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
    ...lesson.filter((e) => e.role === "new").map((e) => orderedIds.indexOf(e.itemId)),
  );
  for (let i = furthest + 1; i < orderedIds.length; i++) {
    if (!completed.has(orderedIds[i])) return orderedIds[i];
  }
  return orderedIds[Math.min(furthest + 1, orderedIds.length - 1)] ?? orderedIds[0];
}
