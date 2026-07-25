// Evaluation Engine — Report Aggregator.
//
// Single responsibility: compose the independent analysis modules into one
// report. It owns no thresholds and performs no arithmetic of its own — it
// wires modules together and records what each produced.
//
// The dimensions are genuinely independent: any of them can be unavailable
// without affecting the others. A student with no cohort still gets board
// grading; a board with no benchmarks still gets concept mastery.

import { isAvailable } from "./types";
import type { Availability, UnavailableReason } from "./types";
import { analyzeScore } from "./modules/score-analysis";
import type { ScoreAnalysis, ScoreAnalysisInput } from "./modules/score-analysis";
import { analyzeClassPerformance } from "./modules/class-analysis";
import type { ClassPerformanceAnalysis } from "./modules/class-analysis";
import { analyzeBoardCompetency } from "./modules/board-analysis";
import type { BoardCompetencyAnalysis } from "./modules/board-analysis";
import { analyzeConcepts } from "./modules/concept-analysis";
import type { ConceptAnalysis } from "./modules/concept-analysis";
import { recommendCareers } from "./modules/career-engine";
import type { CareerRecommendations } from "./modules/career-engine";
import type { EvaluationContext } from "./context";
import { loadEvaluationContext } from "./context";
import type { EvaluationContextQuery } from "./context";
import type { EvaluationProviders } from "./ports";
import type { EvaluationConfigProvider } from "./config/registry";

export const EVALUATION_ENGINE_VERSION = "2.0.0";

export type DimensionId =
  "score" | "class_performance" | "board_competency" | "concept_mastery" | "career_intelligence";

/** Flat status list, so a renderer can drive placeholders without unwrapping. */
export interface DimensionStatus {
  readonly id: DimensionId;
  readonly available: boolean;
  readonly reason?: UnavailableReason;
  readonly detail?: string;
}

export interface EvaluationReport {
  readonly engineVersion: string;
  readonly generatedAt: number;

  /** Always present — score analysis is total and cannot be unavailable. */
  readonly score: ScoreAnalysis;

  readonly classPerformance: Availability<ClassPerformanceAnalysis>;
  readonly boardCompetency: Availability<BoardCompetencyAnalysis>;
  readonly conceptMastery: Availability<ConceptAnalysis>;
  readonly careerIntelligence: Availability<CareerRecommendations>;

  readonly dimensions: readonly DimensionStatus[];
}

export interface BuildReportInput {
  readonly score: ScoreAnalysisInput;
  readonly context: EvaluationContext;
  /** Overridable for deterministic tests and reproducible snapshots. */
  readonly now?: number;
}

function statusOf<T>(id: DimensionId, value: Availability<T>): DimensionStatus {
  if (isAvailable(value)) return { id, available: true };
  return {
    id,
    available: false,
    reason: value.reason,
    ...(value.detail === undefined ? {} : { detail: value.detail }),
  };
}

/**
 * Compose one student's report. Pure and synchronous — all I/O already
 * happened when the context was loaded.
 */
export function buildEvaluationReport(input: BuildReportInput): EvaluationReport {
  const { context } = input;
  const { config } = context;

  const score = analyzeScore(input.score);

  const classPerformance = analyzeClassPerformance({
    studentScore: score.overallPercentage,
    cohort: isAvailable(context.cohort) ? context.cohort.data : null,
    config: config.classAnalysis,
  });

  const boardCompetency = analyzeBoardCompetency({
    studentScore: score.overallPercentage,
    board: score.board,
    config: config.boardAnalysis,
    benchmarks: isAvailable(context.benchmarks) ? context.benchmarks.data : null,
  });

  const conceptMastery = analyzeConcepts({
    conceptScores: score.concepts,
    graph: isAvailable(context.graph) ? context.graph.data : null,
    config: config.conceptAnalysis,
  });

  // Careers depend on concept mastery, so an unavailable concept dimension
  // propagates rather than being silently treated as "no concepts".
  const careerIntelligence: Availability<CareerRecommendations> = isAvailable(conceptMastery)
    ? recommendCareers({
        concepts: conceptMastery.data.concepts,
        catalog: isAvailable(context.catalog) ? context.catalog.data : null,
        config: config.careerEngine,
      })
    : conceptMastery;

  return {
    engineVersion: EVALUATION_ENGINE_VERSION,
    generatedAt: input.now ?? Date.now(),
    score,
    classPerformance,
    boardCompetency,
    conceptMastery,
    careerIntelligence,
    dimensions: [
      { id: "score", available: true },
      statusOf("class_performance", classPerformance),
      statusOf("board_competency", boardCompetency),
      statusOf("concept_mastery", conceptMastery),
      statusOf("career_intelligence", careerIntelligence),
    ],
  };
}

export interface EvaluateInput {
  readonly score: ScoreAnalysisInput;
  readonly query: EvaluationContextQuery;
  readonly providers?: EvaluationProviders;
  readonly configProvider?: EvaluationConfigProvider;
  readonly now?: number;
}

/** Load context and build a single report. The common entry point. */
export async function evaluate(input: EvaluateInput): Promise<EvaluationReport> {
  const context = await loadEvaluationContext(
    input.query,
    input.providers ?? {},
    input.configProvider,
  );
  return buildEvaluationReport({
    score: input.score,
    context,
    ...(input.now === undefined ? {} : { now: input.now }),
  });
}

export interface EvaluateCohortInput {
  readonly students: readonly ScoreAnalysisInput[];
  readonly query: EvaluationContextQuery;
  readonly providers?: EvaluationProviders;
  readonly configProvider?: EvaluationConfigProvider;
  readonly now?: number;
}

export interface CohortEvaluationResult {
  readonly context: EvaluationContext;
  readonly reports: readonly EvaluationReport[];
}

/**
 * Evaluate a whole class from a single context load.
 *
 * This is the path school deployments should use: one set of provider
 * round-trips regardless of class size, then N pure report builds. Scaling
 * to thousands of students across many schools is a matter of iterating
 * cohorts, not of multiplying I/O.
 */
export async function evaluateCohort(input: EvaluateCohortInput): Promise<CohortEvaluationResult> {
  const context = await loadEvaluationContext(
    input.query,
    input.providers ?? {},
    input.configProvider,
  );

  const now = input.now ?? Date.now();
  const reports = input.students.map((score) => buildEvaluationReport({ score, context, now }));

  return { context, reports };
}
