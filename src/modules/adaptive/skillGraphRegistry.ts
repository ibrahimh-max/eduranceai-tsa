import { getReadingItems } from "../reading";
import { getWritingItems } from "../writing";
import { getMathItems } from "../math";
import { createSkillGraph, skillGraphFromCandidates, type SkillGraph } from "./prerequisites";
import { mathCandidates, readingCandidates, writingCandidates } from "./skills";
import type { ReadingSkillId, SkillPrerequisite, WritingSkillId } from "./types";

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
        .filter((requiredId) => available.has(requiredId));
      return { skillId: item.skillId, prerequisiteSkillIds: letters };
    });
}

/**
 * Canonical configured graph. Reading/Writing content files author the skills,
 * activities, order, and edges; this registry only normalizes them once.
 */
export function createDefaultSkillGraph(): SkillGraph {
  const reading = getReadingItems();
  const writing = getWritingItems();
  const math = getMathItems();
  const candidates = [
    ...readingCandidates(reading),
    ...writingCandidates(writing),
    ...mathCandidates(math),
  ];
  const configured = skillGraphFromCandidates(candidates).skills;
  // Preserve the existing mastery registry's configured-but-not-yet-visualized
  // lowercase Writing skills without inventing learner-facing activities.
  const futureLowercaseWriting = Array.from("abcdefghijklmnopqrstuvwxyz", (letter, index) => ({
    skillId: `writing.letter.lowercase.${letter}` as WritingSkillId,
    name: letter,
    domain: "writing" as const,
    conceptId: "lowercase_letter_formation",
    level: "lowercase_letter_formation",
    prerequisiteSkillIds: [],
    difficulty: 2,
    order: 10_000 + index,
    activities: [],
  }));
  // Re-create through the validator so a bad curriculum definition fails at startup/tests.
  return createSkillGraph([...configured, ...futureLowercaseWriting]);
}

export const DEFAULT_SKILL_GRAPH = createDefaultSkillGraph();
