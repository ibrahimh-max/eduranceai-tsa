// Today's lesson as an ordered queue of items. Pure.
//
// The queue only moves forward after a success (`advanceQueue`) or after
// "Skip for now" (`requeueCurrent`), which puts the item back at the very END
// of the lesson, inside the labelled review block — never a few items ahead,
// which would make an earlier item reappear in the middle of the lesson's
// forward run (see buildLesson). An item already put back once is not put
// back again in the same lesson (it would loop forever at the end); it waits
// for tomorrow's review instead (see reviewMarks).

export type QueueRole = "new" | "review" | "requeued";

/** The lesson's own forward items ("new") against everything in the review
 *  block at the end ("review", and items put back with "Skip for now"). */
export function isReviewRole(role: QueueRole): boolean {
  return role !== "new";
}

export interface QueueEntry {
  itemId: string;
  role: QueueRole;
}

export interface LessonQueue {
  entries: QueueEntry[];
  /** Index of the current entry; `entries.length` once the lesson is done. */
  index: number;
  /** Items finished with a success in this lesson, in order. */
  succeeded: string[];
  /** Items the child skipped for now (put back, or carried to tomorrow). */
  skipped: string[];
}

/** How many times one item may be put back in the same lesson. */
export const MAX_REQUEUES_PER_ITEM = 1;

export function createLessonQueue(entries: readonly QueueEntry[]): LessonQueue {
  const seen = new Set<string>();
  const unique = entries.filter((e) => (seen.has(e.itemId) ? false : (seen.add(e.itemId), true)));
  return { entries: unique, index: 0, succeeded: [], skipped: [] };
}

export function currentEntry(queue: LessonQueue): QueueEntry | null {
  return queue.entries[queue.index] ?? null;
}

export function isLessonDone(queue: LessonQueue): boolean {
  return queue.index >= queue.entries.length;
}

/** The current item was learned: move to the next one. */
export function advanceQueue(queue: LessonQueue): LessonQueue {
  const current = currentEntry(queue);
  if (!current) return queue;
  return {
    ...queue,
    index: queue.index + 1,
    succeeded: [...queue.succeeded, current.itemId],
  };
}

/** "Skip for now": the current item goes back to the end of this lesson, in
 *  the review block (at most MAX_REQUEUES_PER_ITEM times), then the next item
 *  comes up. */
export function requeueCurrent(queue: LessonQueue): LessonQueue {
  const current = currentEntry(queue);
  if (!current) return queue;
  const timesSkipped = queue.skipped.filter((id) => id === current.itemId).length;
  const rest = [...queue.entries.slice(0, queue.index), ...queue.entries.slice(queue.index + 1)];
  const skipped = [...queue.skipped, current.itemId];
  if (timesSkipped >= MAX_REQUEUES_PER_ITEM) {
    // Already put back once today: carried to tomorrow's review instead.
    return { ...queue, entries: rest, skipped };
  }
  // At the very end: the child meets it again in the review block, not in the
  // middle of the lesson's forward run.
  return { ...queue, entries: [...rest, { itemId: current.itemId, role: "requeued" as const }], skipped };
}

/** "2 of 8" for the lesson progress bar. */
export function queueProgress(queue: LessonQueue): { completed: number; total: number } {
  return { completed: Math.min(queue.index, queue.entries.length), total: queue.entries.length };
}

/** Where the review block starts: the first entry that is not a new item.
 *  `entries.length` when the lesson has no review block. */
export function reviewBlockStart(queue: LessonQueue): number {
  const i = queue.entries.findIndex((e) => isReviewRole(e.role));
  return i < 0 ? queue.entries.length : i;
}

/** True once the lesson has moved into its labelled review block, so the
 *  screen can say "Quick review" and Edu can tell the child it is one. */
export function isInReviewBlock(queue: LessonQueue): boolean {
  const entry = currentEntry(queue);
  return entry !== null && isReviewRole(entry.role);
}
