import type { AdaptiveOutboxEntry } from "./storage";
import { dedupeAttempts, sortAttempts } from "./attempts";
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
  return sortAttempts(dedupeAttempts([...local, ...remote]));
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
