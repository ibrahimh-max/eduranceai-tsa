import type { AdaptiveDecision } from "./types";

export function logAdaptiveDecision(decision: AdaptiveDecision): void {
  if (!import.meta.env.DEV) return;
  console.debug("[adaptive-decision]", {
    student: decision.attempt.studentId,
    currentItem: decision.attempt.skillId,
    previousMastery: decision.previousMastery?.masteryScore ?? "unknown",
    attempt: decision.attempt.outcome,
    responseTimeMs: decision.attempt.responseTimeMs,
    newMastery: decision.mastery.masteryScore,
    evidenceCount: decision.mastery.evidenceCount,
    nextSelected: decision.selection.candidate.skillId,
    reason: decision.selection.reason,
    details: decision.selection.details,
    persistence: decision.persistence,
    detectedConfusion: decision.confusion
      ? `${decision.confusion.skillIds[0]} ↔ ${decision.confusion.skillIds[1]}`
      : "none",
    confusionEvidence: decision.confusion?.evidenceCount ?? 0,
    masteryChanges: decision.masteryChanges.map(({ previous, current }) => ({
      skillId: current.skillId,
      before: previous?.masteryScore ?? "unknown",
      after: current.masteryScore,
    })),
  });
}

export function logAdaptiveError(
  kind: "persistence" | "selector" | "mastery" | "technical_stt",
  error: unknown,
): void {
  if (!import.meta.env.DEV) return;
  console.warn(`[adaptive-${kind}-failure]`, error);
}
