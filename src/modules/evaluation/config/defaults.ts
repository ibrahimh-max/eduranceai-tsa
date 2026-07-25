// Evaluation Engine — default configuration.
//
// These are starting values, not truths. Every one is expected to be
// overridden per school, per board or per assessment via the config
// registry. Nothing here is referenced directly by analysis logic; modules
// receive a resolved config object.

import type {
  ClassAnalysisConfig,
  BoardAnalysisConfig,
  ConceptAnalysisConfig,
  CareerEngineConfig,
  EvaluationEngineConfig,
} from "./types";
import { DEFAULT_BOARDS } from "./boards";

/**
 * Class performance bands, ordered most specific first — the analysis takes
 * the first match as the primary label.
 *
 * Order matters: the bottom bands are checked before "Below Average",
 * otherwise a student in the bottom 1% would stop at "Below Average" and
 * never reach the more precise label.
 */
export const DEFAULT_CLASS_BANDS: ClassAnalysisConfig["bands"] = [
  {
    id: "top_performer",
    label: "Top Performer",
    rule: { kind: "top_rank", rank: 1 },
    description: "Highest score in the class",
  },
  {
    id: "top_1",
    label: "Top 1%",
    rule: { kind: "percentile_gte", percentile: 99 },
  },
  {
    id: "top_5",
    label: "Top 5%",
    rule: { kind: "percentile_gte", percentile: 95 },
  },
  {
    id: "top_10",
    label: "Top 10%",
    rule: { kind: "percentile_gte", percentile: 90 },
  },
  {
    id: "bottom_1",
    label: "Bottom 1%",
    rule: { kind: "percentile_lte", percentile: 1 },
  },
  {
    id: "bottom_5",
    label: "Bottom 5%",
    rule: { kind: "percentile_lte", percentile: 5 },
  },
  {
    id: "bottom_10",
    label: "Bottom 10%",
    rule: { kind: "percentile_lte", percentile: 10 },
  },
  {
    id: "above_average",
    label: "Above Average",
    rule: { kind: "delta_from_average_gte", points: 5 },
  },
  {
    id: "average",
    label: "Average",
    rule: { kind: "within_of_average", points: 5 },
    description: "Within 5 points of the class average",
  },
  {
    id: "below_average",
    label: "Below Average",
    rule: { kind: "delta_from_average_lte", points: -5 },
  },
  {
    // Safety net: guarantees a primary label always resolves.
    id: "unclassified",
    label: "Average",
    rule: { kind: "always" },
  },
];

export const DEFAULT_CLASS_ANALYSIS_CONFIG: ClassAnalysisConfig = {
  bands: DEFAULT_CLASS_BANDS,
  // Ranking within a handful of students is noise, not signal.
  minCohortSize: 5,
  rankMethod: "competition",
  percentileMethod: "below",
  decimals: 2,
};

export const DEFAULT_BOARD_ANALYSIS_CONFIG: BoardAnalysisConfig = {
  boards: DEFAULT_BOARDS,
  // No silent fallback: grading a student against the wrong board is worse
  // than reporting the board as unconfigured.
  fallbackBoardId: null,
  decimals: 2,
};

export const DEFAULT_CONCEPT_ANALYSIS_CONFIG: ConceptAnalysisConfig = {
  masteryBands: [
    {
      id: "mastered",
      label: "Mastered",
      minAccuracy: 85,
      qualifiesForCareerSignal: true,
    },
    {
      id: "proficient",
      label: "Proficient",
      minAccuracy: 70,
      qualifiesForCareerSignal: true,
    },
    {
      id: "developing",
      label: "Developing",
      minAccuracy: 50,
      qualifiesForCareerSignal: false,
    },
    {
      id: "emerging",
      label: "Emerging",
      minAccuracy: 0,
      qualifiesForCareerSignal: false,
    },
  ],
  minAttemptsForSignal: 2,
  decimals: 2,
};

export const DEFAULT_CAREER_ENGINE_CONFIG: CareerEngineConfig = {
  minSupportingConcepts: 2,
  minAffinityScore: 50,
  maxRecommendations: 8,
  weights: {
    mastery: 0.6,
    mappingRelevance: 0.25,
    conceptCoverage: 0.15,
  },
  decimals: 2,
};

export const DEFAULT_EVALUATION_ENGINE_CONFIG: EvaluationEngineConfig = {
  classAnalysis: DEFAULT_CLASS_ANALYSIS_CONFIG,
  boardAnalysis: DEFAULT_BOARD_ANALYSIS_CONFIG,
  conceptAnalysis: DEFAULT_CONCEPT_ANALYSIS_CONFIG,
  careerEngine: DEFAULT_CAREER_ENGINE_CONFIG,
};
