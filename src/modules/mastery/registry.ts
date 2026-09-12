import { getReadingItems } from "../reading";
import { getWritingItems } from "../writing";
import type { CanonicalSkillId } from "../adaptive/types";
import type { ConceptDefinition, MasteryRegistry } from "./types";

export function createMasteryRegistry(concepts: readonly ConceptDefinition[]): MasteryRegistry {
  const seen = new Set<string>();
  for (const concept of concepts) {
    if (!concept.conceptId || seen.has(concept.conceptId)) {
      throw new Error(`Duplicate or empty mastery concept: ${concept.conceptId}`);
    }
    seen.add(concept.conceptId);
    if (
      concept.skillIds.length === 0 ||
      new Set(concept.skillIds).size !== concept.skillIds.length
    ) {
      throw new Error(`Concept ${concept.conceptId} must contain unique skills`);
    }
    if (concept.skillIds.some((skillId) => !skillId.startsWith(`${concept.domain}.`))) {
      throw new Error(`Concept ${concept.conceptId} contains a skill from another domain`);
    }
  }
  return { concepts: [...concepts] };
}

const reading = getReadingItems();
const writing = getWritingItems();
const skills = <T extends { skillId: CanonicalSkillId }>(items: readonly T[]) => [
  ...new Set(items.map((item) => item.skillId)),
];

export const DEFAULT_MASTERY_REGISTRY = createMasteryRegistry([
  {
    conceptId: "uppercase_letter_recognition",
    domain: "reading",
    skillIds: skills(reading.filter((i) => i.skillId.startsWith("reading.letter.uppercase."))),
  },
  {
    conceptId: "lowercase_letter_recognition",
    domain: "reading",
    skillIds: Array.from(
      "abcdefghijklmnopqrstuvwxyz",
      (letter) => `reading.letter.lowercase.${letter}` as CanonicalSkillId,
    ),
  },
  {
    conceptId: "letter_sound_knowledge",
    domain: "reading",
    skillIds: skills(reading.filter((i) => i.level === "letter_sound")),
  },
  {
    conceptId: "number_recognition",
    domain: "reading",
    skillIds: skills(reading.filter((i) => i.type === "number")),
  },
  {
    conceptId: "simple_blending",
    domain: "reading",
    skillIds: skills(reading.filter((i) => i.level === "simple_blending")),
  },
  {
    conceptId: "simple_word_reading",
    domain: "reading",
    skillIds: skills(reading.filter((i) => i.type === "word")),
  },
  {
    conceptId: "early_reading_fluency",
    domain: "reading",
    skillIds: skills(reading.filter((i) => i.level === "early_fluency")),
  },
  {
    conceptId: "uppercase_letter_formation",
    domain: "writing",
    skillIds: skills(writing.filter((i) => i.kind === "letter")),
  },
  {
    conceptId: "lowercase_letter_formation",
    domain: "writing",
    skillIds: Array.from(
      "abcdefghijklmnopqrstuvwxyz",
      (letter) => `writing.letter.lowercase.${letter}` as CanonicalSkillId,
    ),
  },
  {
    conceptId: "number_formation",
    domain: "writing",
    skillIds: skills(writing.filter((i) => i.kind === "number")),
  },
  {
    conceptId: "simple_word_copying",
    domain: "writing",
    skillIds: skills(writing.filter((i) => i.kind === "word")),
  },
]);
