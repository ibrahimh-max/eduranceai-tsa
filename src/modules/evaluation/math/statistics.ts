// Evaluation Engine — statistics primitives.
//
// Pure numeric helpers with no domain knowledge. Kept separate so the
// analysis modules stay readable and so ranking/percentile semantics are
// defined in exactly one place and unit-testable in isolation.

import { round } from "../types";

/** Ranking strategy when several students share a score. */
export type RankMethod =
  /** 1, 2, 2, 4 — ties share the better rank, next rank skips. Standard for merit lists. */
  | "competition"
  /** 1, 2, 2, 3 — ties share a rank, next rank does not skip. */
  | "dense";

/** How percentile is derived from position in the distribution. */
export type PercentileMethod =
  /** % of cohort scoring strictly below the student. */
  | "below"
  /** % scoring below or equal — always awards 100 to the top scorer. */
  | "below_or_equal"
  /** % below + half of ties. Symmetric; standard for norm-referenced tests. */
  | "midpoint";

export interface DistributionSummary {
  readonly count: number;
  readonly min: number;
  readonly max: number;
  readonly mean: number;
  readonly median: number;
}

/**
 * Immutable, precomputed view of a cohort's scores.
 *
 * Built once per cohort and reused for every student report in that cohort.
 * Construction is O(n log n); every per-student lookup afterwards is
 * O(log n). This is what lets a 2,000-student multi-school run stay cheap:
 * the caller builds one distribution and passes it to 2,000 report builds
 * instead of re-sorting per student.
 */
export interface ScoreDistribution {
  /** Ascending, for binary search. */
  readonly sorted: readonly number[];
  readonly summary: DistributionSummary;
}

const EMPTY_SUMMARY: DistributionSummary = {
  count: 0,
  min: 0,
  max: 0,
  mean: 0,
  median: 0,
};

export const EMPTY_DISTRIBUTION: ScoreDistribution = {
  sorted: [],
  summary: EMPTY_SUMMARY,
};

export function mean(values: readonly number[]): number {
  if (values.length === 0) return 0;
  let total = 0;
  for (const v of values) total += v;
  return total / values.length;
}

/** Median of an already-ascending array. */
export function medianOfSorted(sorted: readonly number[]): number {
  const n = sorted.length;
  if (n === 0) return 0;
  const mid = n >> 1;
  return n % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function buildDistribution(
  values: readonly number[],
  decimals = 2,
): ScoreDistribution {
  const clean = values.filter((v) => Number.isFinite(v));
  if (clean.length === 0) return EMPTY_DISTRIBUTION;

  const sorted = [...clean].sort((a, b) => a - b);
  return {
    sorted,
    summary: {
      count: sorted.length,
      min: sorted[0],
      max: sorted[sorted.length - 1],
      mean: round(mean(sorted), decimals),
      median: round(medianOfSorted(sorted), decimals),
    },
  };
}

/** Index of the first element >= target. O(log n). */
function lowerBound(sorted: readonly number[], target: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Index of the first element > target. O(log n). */
function upperBound(sorted: readonly number[], target: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] <= target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export interface CountsAround {
  /** How many scored strictly below. */
  readonly below: number;
  /** How many scored exactly the same (including the student). */
  readonly equal: number;
  /** How many scored strictly above. */
  readonly above: number;
}

export function countsAround(
  distribution: ScoreDistribution,
  score: number,
): CountsAround {
  const { sorted } = distribution;
  const below = lowerBound(sorted, score);
  const equal = upperBound(sorted, score) - below;
  return { below, equal, above: sorted.length - below - equal };
}

/**
 * Rank where 1 is the highest score.
 *
 * Returns null for an empty distribution rather than a misleading 0.
 */
export function rankOf(
  distribution: ScoreDistribution,
  score: number,
  method: RankMethod,
): number | null {
  const { sorted } = distribution;
  if (sorted.length === 0) return null;
  const { above } = countsAround(distribution, score);
  if (method === "competition") return above + 1;

  // Dense: count how many *distinct* scores beat this one.
  let distinctAbove = 0;
  let previous: number | null = null;
  for (let i = sorted.length - 1; i >= 0; i--) {
    const value = sorted[i];
    if (value <= score) break;
    if (previous === null || value !== previous) {
      distinctAbove += 1;
      previous = value;
    }
  }
  return distinctAbove + 1;
}

/**
 * Percentile in 0–100. Returns null for an empty distribution.
 *
 * Note this is a percentile *rank* (position within the cohort), not a
 * score threshold — a student at the 90th percentile outperformed 90% of
 * the cohort.
 */
export function percentileOf(
  distribution: ScoreDistribution,
  score: number,
  method: PercentileMethod,
  decimals = 2,
): number | null {
  const { sorted } = distribution;
  const n = sorted.length;
  if (n === 0) return null;

  const { below, equal } = countsAround(distribution, score);
  let raw: number;
  switch (method) {
    case "below_or_equal":
      raw = (below + equal) / n;
      break;
    case "midpoint":
      raw = (below + equal / 2) / n;
      break;
    case "below":
    default:
      raw = below / n;
      break;
  }
  return round(raw * 100, decimals);
}
