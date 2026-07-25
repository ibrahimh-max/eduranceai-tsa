// Evaluation Engine — Career Recommendation Engine.
//
// ARCHITECTURE ONLY. No career dataset ships with this module, by design.
// The scoring pipeline below is complete and exercised; it produces
// `no_career_mappings` until a catalog is supplied through the career port.
// When one arrives, recommendations begin working with no code change.
//
// Recommendations derive from CONCEPT MASTERY, never from marks. A student
// scoring 62% overall tells us nothing about suitability; a student who has
// mastered Statistics and Pattern Recognition tells us a great deal. The
// intended shape of a future dataset:
//
//   Statistics            → Data Analyst, Actuary
//   Pattern Recognition   → ML Engineer, AI Researcher
//   Cartography           → GIS Specialist
//   Historical Analysis   → Archaeologist
//   Civics                → Policy Analyst
//   Environmental Science → Climate Researcher
//
// Both directions are many-to-many: one concept opens several careers, and
// one career draws on several concepts.

import { available, round, unavailable } from "../types";
import type { Availability, CareerId, ConceptId, Percentage } from "../types";
import type { CareerCatalog, CareerLink } from "../ports";
import type { CareerEngineConfig } from "../config/types";
import type { ConceptMastery } from "./concept-analysis";

export interface SupportingConcept {
  readonly conceptId: ConceptId;
  readonly conceptName: string;
  /** The student's demonstrated accuracy on this concept. */
  readonly accuracy: Percentage;
  /** How relevant this concept is to the career, 0–1, from the mapping. */
  readonly relevance: number;
}

export interface CareerRecommendation {
  readonly careerId: CareerId;
  readonly title: string;
  readonly description?: string;
  readonly clusters: readonly string[];

  /** Composite 0–100. Comparable across careers, not across students. */
  readonly affinityScore: Percentage;
  /** Contributing concepts, strongest first. Doubles as the explanation. */
  readonly supportingConcepts: readonly SupportingConcept[];
  /**
   * Share of the career's mapped concepts the student evidenced, 0–100.
   * Distinguishes broad suitability from a single strong signal.
   */
  readonly conceptCoverage: Percentage;
}

export interface CareerRecommendations {
  readonly recommendations: readonly CareerRecommendation[];
  /** Concepts that qualified to drive recommendations. */
  readonly consideredConceptIds: readonly ConceptId[];
  readonly catalogSize: number;
}

export interface CareerEngineInput {
  /** Output of Concept Analysis. */
  readonly concepts: readonly ConceptMastery[];
  /** Null until a career dataset is published. */
  readonly catalog: CareerCatalog | null;
  readonly config: CareerEngineConfig;
}

interface CareerAccumulator {
  weightedAccuracy: number;
  relevanceTotal: number;
  supporting: SupportingConcept[];
}

/**
 * Count how many distinct concepts each career is mapped to across the
 * whole catalog. Needed to express coverage as a proportion rather than a
 * raw count, so a career with 20 mapped concepts is not out-ranked by one
 * with 2 purely on arithmetic.
 */
function buildCareerFootprint(
  catalog: CareerCatalog,
): ReadonlyMap<CareerId, number> {
  const footprint = new Map<CareerId, number>();
  for (const links of catalog.byConcept.values()) {
    for (const link of links) {
      footprint.set(link.careerId, (footprint.get(link.careerId) ?? 0) + 1);
    }
  }
  return footprint;
}

export function recommendCareers(
  input: CareerEngineInput,
): Availability<CareerRecommendations> {
  const { catalog, config } = input;

  if (!catalog || catalog.careers.size === 0) {
    return unavailable(
      "no_career_mappings",
      "Career mapping dataset is not published yet.",
    );
  }

  // Only well-evidenced concepts in a qualifying mastery band may speak.
  const qualifying = input.concepts.filter(
    (c) => c.hasSufficientEvidence && c.band.qualifiesForCareerSignal,
  );

  if (qualifying.length === 0) {
    return unavailable(
      "insufficient_evidence",
      "No concept reached the mastery required to inform a career signal.",
    );
  }

  const byCareer = new Map<CareerId, CareerAccumulator>();

  for (const concept of qualifying) {
    const links: readonly CareerLink[] =
      catalog.byConcept.get(concept.conceptId) ?? [];

    for (const link of links) {
      const acc = byCareer.get(link.careerId) ?? {
        weightedAccuracy: 0,
        relevanceTotal: 0,
        supporting: [],
      };
      acc.weightedAccuracy += concept.accuracy * link.relevance;
      acc.relevanceTotal += link.relevance;
      acc.supporting.push({
        conceptId: concept.conceptId,
        conceptName: concept.conceptName,
        accuracy: concept.accuracy,
        relevance: link.relevance,
      });
      byCareer.set(link.careerId, acc);
    }
  }

  const footprint = buildCareerFootprint(catalog);
  const weights = config.weights;
  // Normalised so weights express ratios; retuning one does not require
  // rebalancing the others to keep the score in range.
  const weightSum = weights.mastery + weights.mappingRelevance + weights.conceptCoverage;
  const decimals = config.decimals;

  const recommendations: CareerRecommendation[] = [];

  for (const [careerId, acc] of byCareer) {
    if (acc.supporting.length < config.minSupportingConcepts) continue;

    const career = catalog.careers.get(careerId);
    if (!career) continue; // Dangling edge — ignore rather than invent a career.

    // 0–1 components.
    const mastery =
      acc.relevanceTotal > 0 ? acc.weightedAccuracy / acc.relevanceTotal / 100 : 0;
    const relevance = acc.relevanceTotal / acc.supporting.length;
    const mapped = footprint.get(careerId) ?? acc.supporting.length;
    const coverage = mapped > 0 ? Math.min(1, acc.supporting.length / mapped) : 0;

    const affinityScore =
      weightSum > 0
        ? round(
            ((weights.mastery * mastery +
              weights.mappingRelevance * relevance +
              weights.conceptCoverage * coverage) /
              weightSum) *
              100,
            decimals,
          )
        : 0;

    if (affinityScore < config.minAffinityScore) continue;

    recommendations.push({
      careerId,
      title: career.title,
      ...(career.description === undefined ? {} : { description: career.description }),
      clusters: career.clusters ?? [],
      affinityScore,
      supportingConcepts: acc.supporting.sort((a, b) => b.accuracy - a.accuracy),
      conceptCoverage: round(coverage * 100, decimals),
    });
  }

  recommendations.sort((a, b) => b.affinityScore - a.affinityScore);

  return available({
    recommendations: recommendations.slice(0, config.maxRecommendations),
    consideredConceptIds: qualifying.map((c) => c.conceptId),
    catalogSize: catalog.careers.size,
  });
}
