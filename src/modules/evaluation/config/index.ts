// Evaluation Engine — configuration public surface.

export type {
  ClassBandRule,
  ClassPerformanceBand,
  ClassAnalysisConfig,
  GradingBand,
  BoardBenchmarks,
  BoardConfig,
  BoardAnalysisConfig,
  ConceptMasteryBand,
  ConceptAnalysisConfig,
  CareerEngineConfig,
  EvaluationEngineConfig,
  EvaluationEngineConfigOverrides,
} from "./types";

export {
  DEFAULT_GRADING_BANDS,
  EMPTY_BENCHMARKS,
  DEFAULT_BOARDS,
  normalizeBoardId,
  registerBoard,
  lookupBoard,
  makeBoard,
} from "./boards";

export {
  DEFAULT_CLASS_BANDS,
  DEFAULT_CLASS_ANALYSIS_CONFIG,
  DEFAULT_BOARD_ANALYSIS_CONFIG,
  DEFAULT_CONCEPT_ANALYSIS_CONFIG,
  DEFAULT_CAREER_ENGINE_CONFIG,
  DEFAULT_EVALUATION_ENGINE_CONFIG,
} from "./defaults";

export {
  resolveEvaluationConfig,
  InMemoryConfigProvider,
  NULL_CONFIG_PROVIDER,
} from "./registry";
export type { EvaluationConfigProvider } from "./registry";
