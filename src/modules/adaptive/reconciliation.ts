import type { StudentSkillMastery } from "./types";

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
