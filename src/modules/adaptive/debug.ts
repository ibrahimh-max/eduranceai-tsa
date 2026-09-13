import type {
  AdaptiveDecision,
  LearningAttempt,
  LearningDomain,
  StudentSkillMastery,
} from "./types";

export type AdaptivePersistenceStatus =
  | "idle"
  | "hydrating"
  | "hydrated"
  | "local_only"
  | "queued"
  | "flushing"
  | "persisted"
  | "failed"
  | "unauthenticated"
  | "ownership_mismatch";

export function logAdaptivePersistence(input: {
  event: "hydrate" | "queue" | "flush";
  studentId: string | null;
  domain?: LearningDomain;
  status: AdaptivePersistenceStatus;
  pendingOutboxCount: number;
  latestAttempt?: LearningAttempt | null;
  masteries?: StudentSkillMastery[];
  selectorReason?: AdaptiveDecision["selection"]["reason"];
  error?: unknown;
}): void {
  if (!import.meta.env.DEV) return;
  const details = {
    event: input.event,
    authenticatedStudent: input.studentId ?? "none",
    domain: input.domain ?? input.latestAttempt?.domain ?? "all",
    persistenceStatus: input.status,
    pendingOutboxCount: input.pendingOutboxCount,
    latestAttempt: input.latestAttempt
      ? {
          id: input.latestAttempt.id,
          skillId: input.latestAttempt.skillId,
          outcome: input.latestAttempt.outcome,
          completedAt: input.latestAttempt.completedAt,
        }
      : null,
    masteryState: (input.masteries ?? []).map((mastery) => ({
      skillId: mastery.skillId,
      score: mastery.masteryScore,
      evidenceCount: mastery.evidenceCount,
      updatedAt: mastery.updatedAt,
    })),
    selectorReason: input.selectorReason ?? null,
    hydrationStatus: input.event === "hydrate" ? input.status : undefined,
  };
  if (input.error) console.warn("[adaptive-persistence]", details, input.error);
  else console.debug("[adaptive-persistence]", details);
}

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
      ? `${decision.confusion.sourceSkillId} → ${decision.confusion.confusedWithSkillId}`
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
