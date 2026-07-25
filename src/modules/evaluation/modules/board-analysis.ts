// Evaluation Engine — Board Competency Analysis.
//
// Single responsibility: interpret a student's score against the rules and
// reference figures of their examination board.
//
// Boards, grading bands, passing marks and benchmark values all arrive as
// configuration. Supporting a new board is a data change. This module knows
// only how to apply bands and compare numbers.

import { available, round, unavailable } from "../types";
import type { Availability, BoardId, Percentage } from "../types";
import { lookupBoard } from "../config/boards";
import type {
  BoardAnalysisConfig,
  BoardBenchmarks,
  GradingBand,
} from "../config/types";

/**
 * Outcome of comparing the student against one reference figure.
 *
 * `unavailable` means the figure is not published yet — the expected state
 * for board/state/national averages today. `reference` means the figure is
 * real but is not a like-for-like comparison against a student score.
 */
export type BenchmarkStatus =
  | "above"
  | "at"
  | "below"
  | "unavailable"
  | "reference";

export type BenchmarkKind =
  /** A mean score, directly comparable to the student's score. */
  | "score_average"
  /** Share of a cohort that passed. Context only — see below. */
  | "cohort_pass_rate";

export interface BenchmarkComparison {
  readonly id: string;
  readonly label: string;
  readonly kind: BenchmarkKind;
  /** Null while the figure is unpublished. */
  readonly value: Percentage | null;
  /** Signed student − value. Null when not applicable or unpublished. */
  readonly difference: number | null;
  readonly status: BenchmarkStatus;
}

export interface ResolvedGrade {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  readonly isPassing: boolean;
  readonly minPercentage: Percentage;
  readonly maxPercentage: Percentage;
}

export interface BoardCompetencyAnalysis {
  readonly boardId: BoardId;
  readonly boardName: string;
  readonly studentScore: Percentage;

  readonly grade: ResolvedGrade;
  readonly passingPercentage: Percentage;
  readonly isPassing: boolean;
  /** Signed student − passing mark. Negative means short of passing. */
  readonly marginFromPassing: number;

  /** Ordered for display; entries persist even while unpublished. */
  readonly benchmarks: readonly BenchmarkComparison[];
  /** True when at least one benchmark carries a real value. */
  readonly hasPublishedBenchmarks: boolean;
}

export interface BoardAnalysisInput {
  readonly studentScore: Percentage;
  readonly board: BoardId | null;
  readonly config: BoardAnalysisConfig;
  /**
   * Live benchmark values from the benchmark port. When omitted, the
   * board config's own (placeholder) benchmarks are used.
   */
  readonly benchmarks?: BoardBenchmarks | null;
}

/**
 * Resolve the band a score falls into.
 *
 * Bands are expected to cover 0–100 without gaps. The fallbacks below exist
 * so a misconfigured ladder degrades to a sensible band instead of throwing
 * inside a student's report.
 */
export function resolveGradingBand(
  score: Percentage,
  bands: readonly GradingBand[],
): GradingBand | null {
  if (bands.length === 0) return null;

  for (const band of bands) {
    if (score >= band.minPercentage && score <= band.maxPercentage) return band;
  }

  // Gap in the ladder: take the highest band the score still clears.
  let best: GradingBand | null = null;
  for (const band of bands) {
    if (score >= band.minPercentage) {
      if (!best || band.minPercentage > best.minPercentage) best = band;
    }
  }
  if (best) return best;

  // Score below every band: return the lowest one.
  return bands.reduce((lowest, band) =>
    band.minPercentage < lowest.minPercentage ? band : lowest,
  );
}

function compare(
  id: string,
  label: string,
  kind: BenchmarkKind,
  studentScore: Percentage,
  value: Percentage | null,
  decimals: number,
): BenchmarkComparison {
  if (value === null) {
    return { id, label, kind, value: null, difference: null, status: "unavailable" };
  }

  // A pass *rate* is a property of a cohort, not a score. Reporting
  // "you are 12 points above the board pass rate" would be a category
  // error, so the figure is surfaced as context without a difference.
  if (kind === "cohort_pass_rate") {
    return { id, label, kind, value, difference: null, status: "reference" };
  }

  const difference = round(studentScore - value, decimals);
  const status: BenchmarkStatus =
    difference > 0 ? "above" : difference < 0 ? "below" : "at";
  return { id, label, kind, value, difference, status };
}

/**
 * Grade and contextualise a score against its board.
 *
 * Returns `unavailable` when the board is unknown rather than grading
 * against a default — applying CBSE bands to an ICSE student silently
 * produces a wrong grade on a real report.
 */
export function analyzeBoardCompetency(
  input: BoardAnalysisInput,
): Availability<BoardCompetencyAnalysis> {
  const { config } = input;

  const board =
    lookupBoard(config.boards, input.board) ??
    lookupBoard(config.boards, config.fallbackBoardId);

  if (!board) {
    return unavailable(
      "no_board_config",
      input.board
        ? `No configuration registered for board "${input.board}".`
        : "No board recorded for this student.",
    );
  }

  const decimals = config.decimals;
  const studentScore = round(input.studentScore, decimals);

  const band = resolveGradingBand(input.studentScore, board.gradingBands);
  if (!band) {
    return unavailable(
      "not_configured",
      `Board "${board.id}" has no grading bands configured.`,
    );
  }

  const effective: BoardBenchmarks = input.benchmarks ?? board.benchmarks;

  const benchmarks: BenchmarkComparison[] = [
    compare(
      "board_average",
      "Board Average",
      "score_average",
      input.studentScore,
      effective.boardAveragePercentage,
      decimals,
    ),
    compare(
      "board_pass_rate",
      "Board Passing %",
      "cohort_pass_rate",
      input.studentScore,
      effective.boardPassPercentage,
      decimals,
    ),
    compare(
      "state_average",
      "State Average",
      "score_average",
      input.studentScore,
      effective.stateAveragePercentage,
      decimals,
    ),
    compare(
      "national_average",
      "National Average",
      "score_average",
      input.studentScore,
      effective.nationalAveragePercentage,
      decimals,
    ),
  ];

  const grade: ResolvedGrade =
    band.description === undefined
      ? {
          id: band.id,
          label: band.label,
          isPassing: band.isPassing,
          minPercentage: band.minPercentage,
          maxPercentage: band.maxPercentage,
        }
      : {
          id: band.id,
          label: band.label,
          description: band.description,
          isPassing: band.isPassing,
          minPercentage: band.minPercentage,
          maxPercentage: band.maxPercentage,
        };

  return available({
    boardId: board.id,
    boardName: board.name,
    studentScore,
    grade,
    passingPercentage: board.passingPercentage,
    isPassing: input.studentScore >= board.passingPercentage,
    marginFromPassing: round(input.studentScore - board.passingPercentage, decimals),
    benchmarks,
    hasPublishedBenchmarks: benchmarks.some((b) => b.value !== null),
  });
}
