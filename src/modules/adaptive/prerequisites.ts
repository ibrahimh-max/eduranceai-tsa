import { MIN_PREREQUISITE_EVIDENCE, PREREQUISITE_MASTERY_SCORE } from "./constants";
import type {
  CanonicalSkillId,
  ReadingSkillId,
  SkillPrerequisite,
  StudentSkillMastery,
} from "./types";

export type PrerequisiteMasteryState = Pick<StudentSkillMastery, "skillId" | "evidenceCount"> & {
  masteryScore: number | null;
};

export function buildReadingPrerequisites(
  items: ReadonlyArray<{
    type: string;
    label: string;
    skillId: ReadingSkillId;
    prerequisiteSkillIds?: ReadingSkillId[];
  }>,
): SkillPrerequisite[] {
  const available = new Set(items.map((item) => item.skillId));
  return items
    .filter((item) => item.prerequisiteSkillIds?.length || item.type === "word")
    .map((item) => {
      if (item.prerequisiteSkillIds?.length) {
        return { skillId: item.skillId, prerequisiteSkillIds: item.prerequisiteSkillIds };
      }
      const letters = [...new Set(item.label.toUpperCase().split(""))]
        .map((letter) => `reading.letter.uppercase.${letter}` as ReadingSkillId)
        .filter((skillId) => available.has(skillId));
      return { skillId: item.skillId, prerequisiteSkillIds: letters };
    });
}

export function unresolvedPrerequisites(
  skillId: CanonicalSkillId,
  prerequisites: SkillPrerequisite[],
  masteries: readonly PrerequisiteMasteryState[],
): CanonicalSkillId[] {
  const requirement = prerequisites.find((entry) => entry.skillId === skillId);
  if (!requirement) return [];
  const bySkill = new Map(masteries.map((mastery) => [mastery.skillId, mastery]));
  return requirement.prerequisiteSkillIds.filter((requiredId) => {
    const mastery = bySkill.get(requiredId);
    return (
      !mastery ||
      mastery.evidenceCount < MIN_PREREQUISITE_EVIDENCE ||
      mastery.masteryScore === null ||
      mastery.masteryScore < PREREQUISITE_MASTERY_SCORE
    );
  });
}
