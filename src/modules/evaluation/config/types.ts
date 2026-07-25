// Evaluation Engine — configuration contracts.
//
// Every threshold, label, grading band and benchmark the engine uses is
// declared here and supplied as data. No analysis module is permitted to
// embed a numeric threshold inline; if a number influences a verdict, it
// belongs in this file's shapes and is resolved at call time.
//
// Adding a board, renaming a band, or retuning a cut-off is therefore a
// configuration change, never a code change.

import type { BoardId, ConceptId, Percentage } from "../types";
import type { PercentileMethod, RankMethod } from "../math/statistics";

// ---------------------------------------------------------------------------
// 1. Class Performance Analysis
// ---------------------------------------------------------------------------

/**
 * Predicate for a class-performance band, expressed as data.
 *
 * First match wins, so bands are evaluated in the order they appear in
 * `ClassAnalysisConfig.bands` — most specific first.
 */
export type ClassBandRule =
  /** Rank is at or better than `rank` (1 = highest scorer). */
  | { readonly kind: "top_rank"; readonly rank: number }
  /** Percentile >= `percentile`. */
  | { readonly kind: "percentile_gte"; readonly percentile: number }
  /** Percentile <= `percentile`. */
  | { readonly kind: "percentile_lte"; readonly percentile: number }
  /** (score - classAverage) >= `points`. */
  | { readonly kind: "delta_from_average_gte"; readonly points: number }
  /** (score - classAverage) <= `points`. `points` is normally negative. */
  | { readonly kind: "delta_from_average_lte"; readonly points: number }
  /** |score - classAverage| <= `points`. */
  | { readonly kind: "within_of_average"; readonly points: number }
  /** Unconditional. Use as the final safety net so a band always matches. */
  | { readonly kind: "always" };

export interface ClassPerformanceBand {
  /** Stable machine id — safe to persist and to key translations from. */
  readonly id: string;
  /** Display label. Freely editable without touching logic. */
  readonly label: string;
  readonly rule: ClassBandRule;
  /** Optional copy for report surfaces. */
  readonly description?: string;
}

export interface ClassAnalysisConfig {
  /** Ordered, most specific first. First match becomes the primary label. */
  readonly bands: readonly ClassPerformanceBand[];
  /**
   * Minimum cohort size before rank/percentile are meaningful. Below this
   * the dimension reports `insufficient_cohort` rather than ranking a
   * student 1-of-2 and calling them a Top Performer.
   */
  readonly minCohortSize: number;
  readonly rankMethod: RankMethod;
  readonly percentileMethod: PercentileMethod;
  /** Decimal places for derived statistics. */
  readonly decimals: number;
}

// ---------------------------------------------------------------------------
// 2. Board Competency Analysis
// ---------------------------------------------------------------------------

export interface GradingBand {
  readonly id: string;
  /** e.g. "A+". Display-only; never switched on in logic. */
  readonly label: string;
  /** Inclusive lower bound, 0–100. */
  readonly minPercentage: Percentage;
  /** Inclusive upper bound, 0–100. */
  readonly maxPercentage: Percentage;
  readonly isPassing: boolean;
  readonly description?: string;
}

/**
 * Reference values a student can be compared against.
 *
 * `null` means "not published yet" and is the expected initial state — the
 * board analysis renders these as placeholders rather than omitting them,
 * so the report layout is stable from day one.
 */
export interface BoardBenchmarks {
  /** Mean score across the board for this grade. */
  readonly boardAveragePercentage: Percentage | null;
  /** Share of the board's cohort that clears the passing bar. */
  readonly boardPassPercentage: Percentage | null;
  readonly stateAveragePercentage: Percentage | null;
  readonly nationalAveragePercentage: Percentage | null;
}

export interface BoardConfig {
  readonly id: BoardId;
  readonly name: string;
  /** Minimum percentage required to pass this board. */
  readonly passingPercentage: Percentage;
  /** Ordered high → low. Must cover 0–100 without gaps. */
  readonly gradingBands: readonly GradingBand[];
  readonly benchmarks: BoardBenchmarks;
}

export interface BoardAnalysisConfig {
  /** Keyed by board id (case-insensitive lookup). */
  readonly boards: Readonly<Record<BoardId, BoardConfig>>;
  /**
   * Board used when a student's board has no entry. `null` means report
   * `no_board_config` instead of silently grading against the wrong board.
   */
  readonly fallbackBoardId: BoardId | null;
  readonly decimals: number;
}

// ---------------------------------------------------------------------------
// 3. Concept-Based Career Intelligence
// ---------------------------------------------------------------------------

export interface ConceptMasteryBand {
  readonly id: string;
  readonly label: string;
  /** Inclusive lower bound on concept accuracy, 0–100. */
  readonly minAccuracy: Percentage;
  /** Whether concepts in this band may feed the career engine. */
  readonly qualifiesForCareerSignal: boolean;
}

export interface ConceptAnalysisConfig {
  /** Ordered high → low; first match wins. */
  readonly masteryBands: readonly ConceptMasteryBand[];
  /** Attempts required before a concept produces any signal at all. */
  readonly minAttemptsForSignal: number;
  readonly decimals: number;
}

export interface CareerEngineConfig {
  /**
   * How many distinct qualifying concepts must map to a career before it
   * can be recommended. Guards against one lucky answer implying a career.
   */
  readonly minSupportingConcepts: number;
  /** Affinity below this is discarded. 0–100. */
  readonly minAffinityScore: number;
  readonly maxRecommendations: number;
  /**
   * Relative influence of each factor on the affinity score. Values are
   * normalised at use, so they express ratios rather than absolutes.
   */
  readonly weights: {
    /** How strongly the student's mastery of a concept counts. */
    readonly mastery: number;
    /** How strongly the mapping's own relevance weight counts. */
    readonly mappingRelevance: number;
    /** How strongly breadth of supporting concepts counts. */
    readonly conceptCoverage: number;
  };
  readonly decimals: number;
}

// ---------------------------------------------------------------------------
// Root
// ---------------------------------------------------------------------------

export interface EvaluationEngineConfig {
  readonly classAnalysis: ClassAnalysisConfig;
  readonly boardAnalysis: BoardAnalysisConfig;
  readonly conceptAnalysis: ConceptAnalysisConfig;
  readonly careerEngine: CareerEngineConfig;
}

/** Deep-partial override shape used when layering configuration. */
export type EvaluationEngineConfigOverrides = {
  readonly classAnalysis?: Partial<ClassAnalysisConfig>;
  readonly boardAnalysis?: Partial<BoardAnalysisConfig>;
  readonly conceptAnalysis?: Partial<ConceptAnalysisConfig>;
  readonly careerEngine?: Partial<CareerEngineConfig> & {
    readonly weights?: Partial<CareerEngineConfig["weights"]>;
  };
};

/** Concept identifiers a career mapping may reference. Re-exported for callers. */
export type { ConceptId };
