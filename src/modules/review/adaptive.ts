import { detectConfusions, getActiveConfusions } from "../adaptive/confusion";
import { classifyAttemptEvidence } from "../adaptive/attempts";
import type { CanonicalSkillId, ConfusionSignal, LearningAttempt, StudentSkillMastery } from "../adaptive/types";
import { affectsSkill, getMasteryHistory, orderedUniqueAttempts } from "../mastery/history";
import { deriveSkillReview, type SkillReview } from "./scheduler";

/** Domain measurement rules stay at the evidence boundary, outside timing policy. */
export function isReviewEvidence(a: LearningAttempt): boolean {
  return classifyAttemptEvidence(a).affectsReview;
}

export type AdaptiveSkillReview = SkillReview & { skillId: CanonicalSkillId };
export function deriveAdaptiveReviews(input: {
  studentId: string;
  masteries: readonly StudentSkillMastery[];
  attempts: readonly LearningAttempt[];
  asOf: string;
  confusions?: readonly ConfusionSignal[];
}): AdaptiveSkillReview[] {
  if (!Number.isFinite(Date.parse(input.asOf)))
    throw new Error("Review asOf must be a valid UTC instant");
  const attempts = orderedUniqueAttempts(
    input.attempts.filter(
      (a) =>
        a.studentId === input.studentId &&
        isReviewEvidence(a) &&
        Number.isFinite(Date.parse(a.completedAt)) &&
        Date.parse(a.completedAt) <= Date.parse(input.asOf),
    ),
  );
  const history = getMasteryHistory(attempts);
  const confused = new Set(
    getActiveConfusions(input.confusions ?? detectConfusions(attempts, { asOf: input.asOf }))
      .flatMap((c) => [...c.skillIds]),
  );
  return input.masteries
    .filter((m) => m.studentId === input.studentId)
    .map((m) => {
      const events = attempts
        .filter((a) => affectsSkill(a, m.skillId))
        .map((a) => {
          const evidence = classifyAttemptEvidence(a);
          return {
            id: a.id,
            occurredAt: a.completedAt,
            outcome: a.success ? ("success" as const) : ("failure" as const),
            independent: evidence.independent,
            previousMastery:
              history.find((h) => h.attemptId === a.id && h.skillId === m.skillId)?.previousScore ??
              0,
          };
        });
      return {
        ...deriveSkillReview({
          skillId: m.skillId,
          storedMastery: m.masteryScore,
          confidence: m.confidence,
          evidenceCount: events.length,
          events,
          asOf: input.asOf,
          unresolvedConfusion: confused.has(m.skillId),
        }),
        skillId: m.skillId,
      };
    })
    .sort((a, b) => (a.skillId < b.skillId ? -1 : a.skillId > b.skillId ? 1 : 0));
}
