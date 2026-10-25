// Builds the entries of one lesson queue. Pure.

import type { QueueEntry } from "./lessonQueue";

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
