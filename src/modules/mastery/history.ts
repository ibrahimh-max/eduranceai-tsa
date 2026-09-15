import { INITIAL_MASTERY_SCORE } from "../adaptive/constants";
import {
  classifyAttemptEvidence,
  isMeasuredAttempt,
  orderedUniqueAttempts as canonicalOrderedUniqueAttempts,
} from "../adaptive/attempts";
import { updateDiscriminationMasteries } from "../adaptive/discrimination";
import { updateMastery } from "../adaptive/mastery";
import type { LearningAttempt, StudentSkillMastery } from "../adaptive/types";
import type { MasteryHistoryEvent } from "./types";

export function isMeasurableAttempt(attempt: LearningAttempt): boolean {
  return isMeasuredAttempt(attempt);
}

export function affectsSkill(attempt: LearningAttempt, skillId: string): boolean {
  return (
    attempt.skillId === skillId ||
    (attempt.activityType === "reading_discrimination" &&
      attempt.metadata.targetSkillIds.some((target) => target === skillId))
  );
}

export function orderedUniqueAttempts(attempts: readonly LearningAttempt[]): LearningAttempt[] {
  try {
    return canonicalOrderedUniqueAttempts(attempts);
  } catch (error) {
    if (error instanceof Error && error.message.includes("one student"))
      throw new Error("Mastery history requires evidence for one student");
    throw error;
  }
}

function eventReason(attempt: LearningAttempt, delta: number): string {
  if (attempt.outcome === "technical_failure")
    return "Technical failure was excluded from mastery evidence.";
  if (attempt.outcome === "unmeasured")
    return "Unmeasured activity was excluded from mastery evidence.";
  if (attempt.outcome === "fallback_completed")
    return "Fallback completion recorded participation without increasing mastery.";
  if (delta > 0)
    return `${attempt.outcome} increased mastery using ${attempt.assistanceLevel} assistance.`;
  if (delta < 0) return `${attempt.outcome} supplied measured evidence that reduced mastery.`;
  return "The evidence was recorded without a score change.";
}

export function getMasteryHistory(attempts: readonly LearningAttempt[]): MasteryHistoryEvent[] {
  const state: StudentSkillMastery[] = [];
  const events: MasteryHistoryEvent[] = [];
  const ordered = orderedUniqueAttempts(attempts);
  for (const attempt of ordered) {
    const updates =
      attempt.activityType === "reading_discrimination"
        ? updateDiscriminationMasteries(state, attempt)
        : [
            updateMastery(
              state.find((entry) => entry.skillId === attempt.skillId),
              attempt,
            ),
          ];
    for (const updated of updates) {
      const index = state.findIndex((entry) => entry.skillId === updated.skillId);
      const previousScore = index >= 0 ? state[index].masteryScore : INITIAL_MASTERY_SCORE;
      const delta = Math.round((updated.masteryScore - previousScore) * 100) / 100;
      events.push({
        attemptId: attempt.id,
        skillId: updated.skillId,
        domain: updated.domain,
        occurredAt: attempt.completedAt,
        previousScore,
        masteryScore: updated.masteryScore,
        delta,
        change: delta > 0 ? "improved" : delta < 0 ? "regressed" : "stable",
        outcome: attempt.outcome,
        assistanceLevel: attempt.assistanceLevel,
        evidenceIncluded: classifyAttemptEvidence(attempt).affectsMastery,
        reason: eventReason(attempt, delta),
      });
      if (index >= 0) state[index] = updated;
      else state.push(updated);
    }
  }
  return events;
}
