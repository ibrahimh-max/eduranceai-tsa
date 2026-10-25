// Today's lesson as an ordered queue of items. Pure.
//
// The queue only moves forward after a success (`advanceQueue`) or after
// "Skip for now" (`requeueCurrent`), which puts the item back near the end of
// the same lesson. An item already put back once is not put back again in the
// same lesson (it would loop forever at the end); it waits for tomorrow's
// review instead (see reviewMarks).

export type QueueRole = "new" | "review" | "requeued";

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

/** Items that come after a put-back item, so it returns "near the end"
 *  rather than straight away. */
export const REQUEUE_GAP = 2;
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

/** "Skip for now": the current item goes back near the end of this lesson
 *  (at most MAX_REQUEUES_PER_ITEM times), then the next item comes up. */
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
  const remaining = rest.length - queue.index;
  const at = queue.index + Math.min(remaining, Math.max(REQUEUE_GAP, remaining - 1));
  const entries = [...rest.slice(0, at), { itemId: current.itemId, role: "requeued" as const }, ...rest.slice(at)];
  return { ...queue, entries, skipped };
}

/** "2 of 8" for the lesson progress bar. */
export function queueProgress(queue: LessonQueue): { completed: number; total: number } {
  return { completed: Math.min(queue.index, queue.entries.length), total: queue.entries.length };
}
