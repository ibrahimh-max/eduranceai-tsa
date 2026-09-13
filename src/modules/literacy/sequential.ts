import type { AdaptiveCandidate, LearningAttempt } from "../adaptive/types";

/** Navigation only: completion/evidence is read, never scored or rewritten here. */
export function restoreSequentialCandidate(
  candidates: AdaptiveCandidate[],
  completedIds: string[],
  history: LearningAttempt[],
) {
  const ordered = [...candidates]
    .filter((c) => c.kind !== "discrimination")
    .sort((a, b) => a.order - b.order || a.activityId.localeCompare(b.activityId));
  if (!ordered.length) return null;
  let index = 0;
  for (let i = 0; i < ordered.length; i++)
    if (completedIds.includes(ordered[i].activityId)) index = Math.max(index, i + 1);
  const latest = [...history]
    .sort(
      (a, b) => Date.parse(a.completedAt) - Date.parse(b.completedAt) || a.id.localeCompare(b.id),
    )
    .filter((a) => a.activityType !== "reading_discrimination")
    .at(-1);
  if (latest) {
    const activityId = "activityId" in latest.metadata ? latest.metadata.activityId : undefined;
    let position = ordered.findIndex((c) => c.activityId === activityId);
    if (position < 0) position = ordered.findIndex((c) => c.skillId === latest.skillId);
    if (position >= 0) {
      const finished = [
        "independent_success",
        "retry_success",
        "assisted_success",
        "fallback_completed",
        "unmeasured",
      ].includes(latest.outcome);
      index = Math.max(index, position + (finished ? 1 : 0));
    }
  }
  return ordered[Math.min(index, ordered.length - 1)];
}

export function nextSequentialItem<T extends { id: string }>(
  items: readonly T[],
  currentId: string,
): T | null {
  const i = items.findIndex((item) => item.id === currentId);
  return i < 0 ? null : (items[Math.min(i + 1, items.length - 1)] ?? null);
}
