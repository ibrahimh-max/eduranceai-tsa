import { DEFAULT_SKILL_GRAPH } from "../adaptive/skillGraphRegistry";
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

const concepts = new Map<string, ConceptDefinition>();
for (const skill of DEFAULT_SKILL_GRAPH.skills) {
  const existing = concepts.get(skill.conceptId);
  if (existing && existing.domain !== skill.domain) {
    throw new Error(`Mastery concept ${skill.conceptId} spans multiple domains`);
  }
  concepts.set(skill.conceptId, {
    conceptId: skill.conceptId,
    domain: skill.domain,
    skillIds: [...(existing?.skillIds ?? []), skill.skillId],
  });
}

/** Mastery concepts are a projection of the canonical skill graph, not a second skill registry. */
export const DEFAULT_MASTERY_REGISTRY = createMasteryRegistry([...concepts.values()]);
