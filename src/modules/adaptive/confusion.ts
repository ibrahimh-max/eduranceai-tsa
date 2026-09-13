import { CONFUSION_MIN_EVIDENCE, CONFUSION_RESOLUTION_SUCCESSES } from "./constants";
import { classifyAttemptEvidence, sortAttempts } from "./attempts";
import type { CanonicalSkillId, ConfusionSignal, LearningAttempt, ReadingSkillId } from "./types";

export const KNOWN_READING_CONFUSION_PAIRS: ReadonlyArray<
  readonly [ReadingSkillId, ReadingSkillId]
> = [
  ["reading.letter.lowercase.b", "reading.letter.lowercase.d"],
  ["reading.letter.lowercase.b", "reading.letter.lowercase.p"],
  ["reading.letter.lowercase.m", "reading.letter.lowercase.n"],
];

const LOWERCASE_REMEDIATION_LETTERS = new Set(["B", "D", "P", "M", "N"]);

// The current standard Reading sequence is uppercase. A repeated confusion
// there is mapped to the corresponding lowercase shape pair so V1 can offer
// the minimum requested lowercase remediation without inventing a full
// lowercase curriculum.
function remediationSkillId(skillId: ReadingSkillId): ReadingSkillId {
  const match = /^reading\.letter\.uppercase\.([A-Z])$/.exec(skillId);
  if (!match || !LOWERCASE_REMEDIATION_LETTERS.has(match[1])) return skillId;
  return `reading.letter.lowercase.${match[1].toLowerCase()}`;
}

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
    if (attempt.domain !== "reading" || attempt.activityType !== "reading_pronunciation") continue;
    if (classifyAttemptEvidence(attempt).kind !== "negative") continue;
    const confusedWith = attempt.metadata.confusedWithSkillId;
    if (!confusedWith || attempt.metadata.matchType !== "no_match") continue;
    const key = pairKey(remediationSkillId(attempt.skillId), remediationSkillId(confusedWith));
    if (!allowed.has(key)) continue;
    const list = errors.get(key) ?? [];
    list.push(attempt);
    errors.set(key, list);
  }

  const signals: ConfusionSignal[] = [];
  for (const [key, attempts] of errors) {
    if (attempts.length < CONFUSION_MIN_EVIDENCE) continue;
    const orderedErrors = sortAttempts(attempts);
    const lastObservedAt = orderedErrors[orderedErrors.length - 1].completedAt;
    const pair = allowed.get(key)!;
    const successesAfter = history.filter(
      (attempt) =>
        (Date.parse(attempt.completedAt) > Date.parse(lastObservedAt) ||
          (Date.parse(attempt.completedAt) === Date.parse(lastObservedAt) &&
            attempt.id > orderedErrors[orderedErrors.length - 1].id)) &&
        attempt.domain === "reading" &&
        attempt.activityType === "reading_discrimination" &&
        pair.includes(attempt.skillId) &&
        classifyAttemptEvidence(attempt).kind === "positive",
    ).length;
    signals.push({
      skillIds: pair,
      evidenceCount: orderedErrors.length,
      lastObservedAt,
      resolved: successesAfter >= CONFUSION_RESOLUTION_SUCCESSES,
    });
  }

  return signals.sort((a, b) => b.evidenceCount - a.evidenceCount);
}
