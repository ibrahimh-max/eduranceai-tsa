// Evaluation Engine — public API.
//
// Import from this barrel only. The internal file layout is free to change
// as long as this surface holds.

// ---- core primitives ----
export {
  available,
  unavailable,
  isAvailable,
  unwrapOr,
  mapAvailable,
  cohortKeyToString,
  clampPercentage,
  round,
} from "./types";
export type {
  Availability,
  AvailableResult,
  UnavailableResult,
  UnavailableReason,
  BoardId,
  GradeId,
  SubjectId,
  ChapterId,
  ConceptId,
  SkillId,
  CareerId,
  CohortKey,
  Percentage,
} from "./types";

// ---- statistics ----
export {
  buildDistribution,
  countsAround,
  rankOf,
  percentileOf,
  medianOfSorted,
  mean,
  EMPTY_DISTRIBUTION,
} from "./math/statistics";
export type {
  ScoreDistribution,
  DistributionSummary,
  RankMethod,
  PercentileMethod,
} from "./math/statistics";

// ---- configuration ----
export * from "./config";

// ---- ports ----
export type {
  ClassCohortProvider,
  ClassCohortSnapshot,
  CohortScoreEntry,
  BoardBenchmarkProvider,
  BoardBenchmarkQuery,
  ConceptGraphProvider,
  ConceptGraph,
  ConceptGraphQuery,
  ConceptNode,
  SkillNode,
  QuestionMapping,
  CareerMappingProvider,
  CareerCatalog,
  CareerCatalogQuery,
  CareerNode,
  CareerLink,
  EvaluationProviders,
} from "./ports";

// ---- provider implementations ----
export {
  NULL_PROVIDERS,
  NULL_COHORT_PROVIDER,
  NULL_BENCHMARK_PROVIDER,
  NULL_CONCEPT_GRAPH_PROVIDER,
  NULL_CAREER_PROVIDER,
  EMPTY_CONCEPT_GRAPH,
  EMPTY_CAREER_CATALOG,
} from "./providers/null";
export {
  buildCohortSnapshot,
  InMemoryCohortProvider,
  StaticBenchmarkProvider,
  StaticConceptGraphProvider,
  StaticCareerProvider,
} from "./providers/memory";

// ---- analysis modules ----
export { analyzeScore, EMPTY_SCORE_ANALYSIS } from "./modules/score-analysis";
export type {
  AnsweredItem,
  ItemStatus,
  ScoreAnalysis,
  ScoreAnalysisInput,
  SubjectScore,
  ConceptScore,
} from "./modules/score-analysis";

export { analyzeClassPerformance } from "./modules/class-analysis";
export type {
  ClassAnalysisInput,
  ClassPerformanceAnalysis,
  ClassPerformanceLabel,
} from "./modules/class-analysis";

export { analyzeBoardCompetency, resolveGradingBand } from "./modules/board-analysis";
export type {
  BoardAnalysisInput,
  BoardCompetencyAnalysis,
  BenchmarkComparison,
  BenchmarkKind,
  BenchmarkStatus,
  ResolvedGrade,
} from "./modules/board-analysis";

export { analyzeConcepts, resolveMasteryBand } from "./modules/concept-analysis";
export type {
  ConceptAnalysis,
  ConceptAnalysisInput,
  ConceptMastery,
  MasteryBandRef,
  SkillMastery,
} from "./modules/concept-analysis";

export { recommendCareers } from "./modules/career-engine";
export type {
  CareerEngineInput,
  CareerRecommendation,
  CareerRecommendations,
  SupportingConcept,
} from "./modules/career-engine";

// ---- context + aggregation ----
export { loadEvaluationContext } from "./context";
export type { EvaluationContext, EvaluationContextQuery } from "./context";

export {
  buildEvaluationReport,
  evaluate,
  evaluateCohort,
  EVALUATION_ENGINE_VERSION,
} from "./aggregator";
export type {
  BuildReportInput,
  EvaluateInput,
  EvaluateCohortInput,
  CohortEvaluationResult,
  EvaluationReport,
  DimensionId,
  DimensionStatus,
} from "./aggregator";

// ---- adapters ----
export {
  fromDiagnosticEvaluation,
  conceptGraphFromQuestions,
  fromLearningMRI,
} from "./adapters/diagnostic";
