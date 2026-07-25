// Evaluation Engine — Concept Analysis.
//
// Single responsibility: express what the student actually knows, per
// concept, and project that onto skills.
//
// This is the dimension that breaks the dependence on marks. A percentage
// says a student got 62%; a concept profile says they can factorise but
// cannot interpret a histogram. Only the second is actionable, and only the
// second can responsibly inform a career signal.
//
// Degrades in layers: concept mastery works from score data alone; the
// chapter and skill projections light up when the taxonomy graph arrives.

import { available, round, unavailable } from "../types";
import type {
  Availability,
  ChapterId,
  ConceptId,
  Percentage,
  SkillId,
  SubjectId,
} from "../types";
import type { ConceptGraph } from "../ports";
import type { ConceptAnalysisConfig, ConceptMasteryBand } from "../config/types";
import type { ConceptScore } from "./score-analysis";

export interface MasteryBandRef {
  readonly id: string;
  readonly label: string;
  readonly qualifiesForCareerSignal: boolean;
}

export interface ConceptMastery {
  readonly conceptId: ConceptId;
  readonly conceptName: string;
  readonly subjectId: SubjectId;
  /** Populated only when the taxonomy graph is available. */
  readonly chapterId: ChapterId | null;

  readonly attempted: number;
  readonly correct: number;
  readonly incorrect: number;
  readonly accuracy: Percentage;

  readonly band: MasteryBandRef;
  /**
   * False when attempts fall below the configured minimum. Such concepts
   * are reported for completeness but never feed strengths, gaps or the
   * career engine — one lucky answer is not mastery.
   */
  readonly hasSufficientEvidence: boolean;
  /** Empty until the concept → skill mapping is published. */
  readonly skillIds: readonly SkillId[];
}

export interface SkillMastery {
  readonly skillId: SkillId;
  readonly name: string;
  /** Mean concept accuracy across the concepts evidencing this skill. */
  readonly accuracy: Percentage;
  readonly supportingConceptIds: readonly ConceptId[];
}

export interface ConceptAnalysis {
  readonly concepts: readonly ConceptMastery[];
  /** Sufficient-evidence concepts in a career-qualifying band, best first. */
  readonly strengths: readonly ConceptMastery[];
  /** Sufficient-evidence concepts below the qualifying bands, weakest first. */
  readonly gaps: readonly ConceptMastery[];
  /**
   * Skill projection. Unavailable until the concept → skill graph exists;
   * concept mastery above remains fully usable in the meantime.
   */
  readonly skills: Availability<readonly SkillMastery[]>;
  readonly graphAvailable: boolean;
}

export interface ConceptAnalysisInput {
  readonly conceptScores: readonly ConceptScore[];
  /** Null until the taxonomy is published. */
  readonly graph: ConceptGraph | null;
  readonly config: ConceptAnalysisConfig;
}

/** First band whose floor the accuracy clears. Bands are ordered high → low. */
export function resolveMasteryBand(
  accuracy: Percentage,
  bands: readonly ConceptMasteryBand[],
): ConceptMasteryBand | null {
  for (const band of bands) {
    if (accuracy >= band.minAccuracy) return band;
  }
  return bands.length > 0 ? bands[bands.length - 1] : null;
}

const FALLBACK_BAND: MasteryBandRef = {
  id: "unclassified",
  label: "Unclassified",
  qualifiesForCareerSignal: false,
};

export function analyzeConcepts(
  input: ConceptAnalysisInput,
): Availability<ConceptAnalysis> {
  const { conceptScores, graph, config } = input;

  if (conceptScores.length === 0) {
    return unavailable(
      "no_concept_data",
      "No concept-tagged questions were answered.",
    );
  }

  const decimals = config.decimals;

  const concepts: ConceptMastery[] = conceptScores.map((score) => {
    const node = graph?.concepts.get(score.conceptId) ?? null;
    const band = resolveMasteryBand(score.accuracy, config.masteryBands);

    return {
      conceptId: score.conceptId,
      conceptName: node?.name ?? score.conceptName,
      subjectId: node?.subjectId ?? score.subjectId,
      chapterId: node?.chapterId ?? null,
      attempted: score.attempted,
      correct: score.correct,
      incorrect: score.incorrect,
      accuracy: round(score.accuracy, decimals),
      band: band
        ? {
            id: band.id,
            label: band.label,
            qualifiesForCareerSignal: band.qualifiesForCareerSignal,
          }
        : FALLBACK_BAND,
      hasSufficientEvidence: score.attempted >= config.minAttemptsForSignal,
      skillIds: node?.skillIds ?? [],
    };
  });

  const evidenced = concepts.filter((c) => c.hasSufficientEvidence);

  const strengths = evidenced
    .filter((c) => c.band.qualifiesForCareerSignal)
    .sort((a, b) => b.accuracy - a.accuracy);

  const gaps = evidenced
    .filter((c) => !c.band.qualifiesForCareerSignal)
    .sort((a, b) => a.accuracy - b.accuracy);

  return available({
    concepts,
    strengths,
    gaps,
    skills: projectSkills(concepts, graph, decimals),
    graphAvailable: graph !== null && graph.concepts.size > 0,
  });
}

/**
 * Roll concept mastery up into skill mastery.
 *
 * A skill is evidenced by every concept that maps to it, so this is a
 * many-to-many fold: one concept contributes to several skills, and one
 * skill draws on several concepts.
 */
function projectSkills(
  concepts: readonly ConceptMastery[],
  graph: ConceptGraph | null,
  decimals: number,
): Availability<readonly SkillMastery[]> {
  if (!graph || graph.concepts.size === 0) {
    return unavailable(
      "no_concept_mappings",
      "Concept → skill mappings are not published yet.",
    );
  }

  const accumulator = new Map<
    SkillId,
    { total: number; count: number; conceptIds: ConceptId[] }
  >();

  for (const concept of concepts) {
    if (!concept.hasSufficientEvidence) continue;
    for (const skillId of concept.skillIds) {
      const entry = accumulator.get(skillId) ?? {
        total: 0,
        count: 0,
        conceptIds: [],
      };
      entry.total += concept.accuracy;
      entry.count += 1;
      entry.conceptIds.push(concept.conceptId);
      accumulator.set(skillId, entry);
    }
  }

  if (accumulator.size === 0) {
    return unavailable(
      "insufficient_evidence",
      "No concept with sufficient evidence maps to a skill.",
    );
  }

  const skills: SkillMastery[] = [];
  for (const [skillId, entry] of accumulator) {
    skills.push({
      skillId,
      name: graph.skills.get(skillId)?.name ?? skillId,
      accuracy: round(entry.total / entry.count, decimals),
      supportingConceptIds: entry.conceptIds,
    });
  }

  return available(skills.sort((a, b) => b.accuracy - a.accuracy));
}
