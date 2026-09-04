import { CONFUSION_MIN_EVIDENCE, CONFUSION_RESOLUTION_SUCCESSES } from "./constants";
import type { CanonicalSkillId, ConfusionSignal, LearningAttempt, ReadingSkillId } from "./types";

export const KNOWN_READING_CONFUSION_PAIRS: ReadonlyArray<
  readonly [ReadingSkillId, ReadingSkillId]
> = [
  ["reading.letter.uppercase.B", "reading.letter.uppercase.D"],
  ["reading.letter.uppercase.B", "reading.letter.uppercase.P"],
  ["reading.letter.uppercase.M", "reading.letter.uppercase.N"],
];

function pairKey(a: CanonicalSkillId, b: CanonicalSkillId): string {
  return [a, b].sort().join("::");
}

export function detectConfusions(
  history: LearningAttempt[],
  knownPairs: ReadonlyArray<
    readonly [CanonicalSkillId, CanonicalSkillId]
  > = KNOWN_READING_CONFUSION_PAIRS,
): ConfusionSignal[] {
  const allowed = new Map(knownPairs.map((pair) => [pairKey(pair[0], pair[1]), pair]));
  const errors = new Map<string, LearningAttempt[]>();

  for (const attempt of history) {
    if (attempt.domain !== "reading") continue;
    const confusedWith = attempt.metadata.confusedWithSkillId;
    if (!confusedWith || attempt.metadata.matchType !== "no_match") continue;
    const key = pairKey(attempt.skillId, confusedWith);
    if (!allowed.has(key)) continue;
    const list = errors.get(key) ?? [];
    list.push(attempt);
    errors.set(key, list);
  }

  const signals: ConfusionSignal[] = [];
  for (const [key, attempts] of errors) {
    if (attempts.length < CONFUSION_MIN_EVIDENCE) continue;
    attempts.sort((a, b) => a.completedAt.localeCompare(b.completedAt));
    const lastObservedAt = attempts[attempts.length - 1].completedAt;
    const pair = allowed.get(key)!;
    const successesAfter = history.filter(
      (attempt) =>
        attempt.completedAt > lastObservedAt &&
        pair.includes(attempt.skillId) &&
        attempt.outcome === "independent_success",
    ).length;
    signals.push({
      skillIds: pair,
      evidenceCount: attempts.length,
      lastObservedAt,
      resolved: successesAfter >= CONFUSION_RESOLUTION_SUCCESSES,
    });
  }

  return signals.sort((a, b) => b.evidenceCount - a.evidenceCount);
}
