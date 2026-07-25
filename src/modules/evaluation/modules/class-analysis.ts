// Evaluation Engine — Class Performance Analysis.
//
// Single responsibility: locate one student inside their class cohort.
// Built for the school case, where ~50 students of the same school, grade,
// section and board sit the diagnostic together.
//
// Every threshold and label is supplied by configuration. This module
// contains no numeric literal that influences a verdict.

import { available, round, unavailable } from "../types";
import type { Availability, CohortKey, Percentage } from "../types";
import { percentileOf, rankOf } from "../math/statistics";
import type { ClassCohortSnapshot } from "../ports";
import type {
  ClassAnalysisConfig,
  ClassBandRule,
  ClassPerformanceBand,
} from "../config/types";

export interface ClassPerformanceLabel {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
}

export interface ClassPerformanceAnalysis {
  readonly studentScore: Percentage;

  readonly classSize: number;
  readonly highestScore: Percentage;
  readonly lowestScore: Percentage;
  readonly averageScore: Percentage;
  readonly medianScore: Percentage;

  /** 1 = highest. Null only if the cohort is empty, which is filtered earlier. */
  readonly rank: number | null;
  /** Percentile rank, 0–100. */
  readonly percentile: number | null;

  /** Signed: positive means above the class average. */
  readonly differenceFromAverage: number;
  /** Signed: zero for the top scorer, negative otherwise. */
  readonly differenceFromHighest: number;

  /** First matching band — the headline label. */
  readonly primaryLabel: ClassPerformanceLabel;
  /**
   * Every band that matched, in configuration order. A student can be both
   * "Top 5%" and "Above Average"; surfacing all of them lets report
   * templates choose their own emphasis without re-deriving anything.
   */
  readonly labels: readonly ClassPerformanceLabel[];

  readonly cohortKey: CohortKey;
  readonly cohortCapturedAt: number;
}

export interface ClassAnalysisInput {
  readonly studentScore: Percentage;
  /** Null when the student did not sit as part of a class. */
  readonly cohort: ClassCohortSnapshot | null;
  readonly config: ClassAnalysisConfig;
}

interface BandContext {
  readonly rank: number | null;
  readonly percentile: number | null;
  readonly deltaFromAverage: number;
}

/** Evaluate one declarative band rule. Pure, no config lookups. */
function matchesRule(rule: ClassBandRule, ctx: BandContext): boolean {
  switch (rule.kind) {
    case "top_rank":
      return ctx.rank !== null && ctx.rank <= rule.rank;
    case "percentile_gte":
      return ctx.percentile !== null && ctx.percentile >= rule.percentile;
    case "percentile_lte":
      return ctx.percentile !== null && ctx.percentile <= rule.percentile;
    case "delta_from_average_gte":
      return ctx.deltaFromAverage >= rule.points;
    case "delta_from_average_lte":
      return ctx.deltaFromAverage <= rule.points;
    case "within_of_average":
      return Math.abs(ctx.deltaFromAverage) <= rule.points;
    case "always":
      return true;
    default: {
      // Exhaustiveness guard: a new rule kind added to the config type
      // without a branch here fails the build rather than silently
      // never matching.
      const _exhaustive: never = rule;
      return Boolean(_exhaustive);
    }
  }
}

function toLabel(band: ClassPerformanceBand): ClassPerformanceLabel {
  return band.description === undefined
    ? { id: band.id, label: band.label }
    : { id: band.id, label: band.label, description: band.description };
}

/**
 * Place a student within their cohort.
 *
 * Returns `unavailable` — never fabricated statistics — when there is no
 * cohort, or when the cohort is too small for rank and percentile to mean
 * anything. Ranking a student 1-of-3 and calling them a Top Performer would
 * be actively misleading to a parent.
 */
export function analyzeClassPerformance(
  input: ClassAnalysisInput,
): Availability<ClassPerformanceAnalysis> {
  const { cohort, config } = input;

  if (!cohort) {
    return unavailable(
      "no_class_data",
      "This student was not assessed as part of a class cohort.",
    );
  }

  const { distribution } = cohort;
  const { summary } = distribution;

  if (summary.count === 0) {
    return unavailable("no_class_data", "The cohort contains no scores.");
  }
  if (summary.count < config.minCohortSize) {
    return unavailable(
      "insufficient_cohort",
      `Cohort has ${summary.count} student(s); ${config.minCohortSize} required for ranking.`,
    );
  }

  const decimals = config.decimals;
  const studentScore = round(input.studentScore, decimals);

  const rank = rankOf(distribution, input.studentScore, config.rankMethod);
  const percentile = percentileOf(
    distribution,
    input.studentScore,
    config.percentileMethod,
    decimals,
  );

  const deltaFromAverage = round(input.studentScore - summary.mean, decimals);
  const deltaFromHighest = round(input.studentScore - summary.max, decimals);

  const ctx: BandContext = { rank, percentile, deltaFromAverage };

  const matched: ClassPerformanceLabel[] = [];
  for (const band of config.bands) {
    if (matchesRule(band.rule, ctx)) matched.push(toLabel(band));
  }

  // `bands` is expected to end with an `always` rule, but a misconfigured
  // ladder must not crash a student's report.
  const primaryLabel: ClassPerformanceLabel = matched[0] ?? {
    id: "unclassified",
    label: "Unclassified",
    description: "No configured band matched this result.",
  };

  return available({
    studentScore,
    classSize: summary.count,
    highestScore: round(summary.max, decimals),
    lowestScore: round(summary.min, decimals),
    averageScore: round(summary.mean, decimals),
    medianScore: round(summary.median, decimals),
    rank,
    percentile,
    differenceFromAverage: deltaFromAverage,
    differenceFromHighest: deltaFromHighest,
    primaryLabel,
    labels: matched,
    cohortKey: cohort.key,
    cohortCapturedAt: cohort.capturedAt,
  });
}
