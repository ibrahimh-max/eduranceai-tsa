import { MAX_LOCAL_HISTORY } from "./constants";
import type { AdaptiveOutboxEntry } from "./storage";
import type { LearningAttempt, StudentSkillMastery } from "./types";

export function mergeMasteries(
  local: StudentSkillMastery[],
  remote: StudentSkillMastery[],
): StudentSkillMastery[] {
  const bySkill = new Map(local.map((mastery) => [mastery.skillId, mastery]));
  for (const remoteMastery of remote) {
    const existing = bySkill.get(remoteMastery.skillId);
    if (!existing || existing.updatedAt <= remoteMastery.updatedAt) {
      bySkill.set(remoteMastery.skillId, remoteMastery);
    }
  }
  return [...bySkill.values()];
}

export function mergeAttempts(
  local: LearningAttempt[],
  remote: LearningAttempt[],
): LearningAttempt[] {
  const byId = new Map(local.map((attempt) => [attempt.id, attempt]));
  for (const attempt of remote) byId.set(attempt.id, attempt);
  return [...byId.values()]
    .sort((a, b) => a.completedAt.localeCompare(b.completedAt))
    .slice(-MAX_LOCAL_HISTORY);
}

export interface CanonicalAdaptiveState {
  masteries: StudentSkillMastery[];
  history: LearningAttempt[];
  pendingOutboxCount: number;
}

export function reconcileAdaptiveState(input: {
  localMasteries: StudentSkillMastery[];
  remoteMasteries: StudentSkillMastery[];
  localHistory: LearningAttempt[];
  remoteHistory: LearningAttempt[];
  pendingOutbox: AdaptiveOutboxEntry[];
}): CanonicalAdaptiveState {
  const pendingMasteries = input.pendingOutbox.flatMap((entry) => [
    entry.mastery,
    ...(entry.relatedMasteries ?? []),
  ]);
  const pendingAttempts = input.pendingOutbox.map((entry) => entry.attempt);

  return {
    masteries: mergeMasteries(
      mergeMasteries(input.localMasteries, input.remoteMasteries),
      pendingMasteries,
    ),
    history: mergeAttempts(mergeAttempts(input.localHistory, input.remoteHistory), pendingAttempts),
    pendingOutboxCount: input.pendingOutbox.length,
  };
}
