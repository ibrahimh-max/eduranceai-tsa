// Diagnostic module — public API.
export * from "./types";
export { pickNextQuestion, isAnswerCorrect, nextDifficulty, summarizeByConcept } from "./engine";
export { diagnosticStorage } from "./storage";
export { QuestionRenderer } from "./components/QuestionRenderer";
export type { AnswerValue } from "./components/QuestionRenderer";

// Session engine (state + data flow for the diagnostic run).
export {
  createSession,
  loadSession,
  saveSession,
  clearSession,
  computeRemainingSec as sessionRemainingSec,
  buildSessionOrder,
  getCursor as getSessionCursor,
  goNext as sessionGoNext,
  goPrev as sessionGoPrev,
  recordAnswer as sessionRecordAnswer,
  computeProgress as sessionProgress,
  packageSubmission,
} from "./session";
export type {
  DiagnosticSession,
  DiagnosticSessionStatus,
  DiagnosticAnswerRecord,
  DiagnosticProgress,
  SubjectProgress,
  SessionCursor,
  DiagnosticSubmissionPayload,
} from "./session";

// Question repository (data access layer — DI).
export {
  getQuestionRepository,
  setQuestionRepository,
  BaseQuestionRepository,
  EmptyQuestionRepository,
  filterQuestions,
  sortQuestions,
  applyOptions,
  INITIAL_RESULT,
  LOADING_RESULT,
} from "./repository";
export type {
  QuestionRepository,
  QuestionQuery,
  QuestionSort,
  RepositoryOptions,
  QuestionBankResult,
  LoadStatus,
} from "./repository";
export { useQuestionBank } from "./useQuestionBank";

// Evaluation engine (pure scoring — no AI, no reports).
export {
  evaluateDiagnostic,
  emptyEvaluation,
  classifyLevel,
  DEFAULT_EVALUATION_CONFIG,
} from "./evaluation";
export type {
  DiagnosticEvaluation,
  SubjectEvaluation,
  TierEvaluation,
  ConceptEvaluation,
  MisconceptionCount,
  AnswerEvaluation,
  EvaluationConfig,
  PerformanceThreshold,
  PerformanceLevel,
  StudentMetadata,
  EvaluateInput,
} from "./evaluation";

// Learning MRI engine (deterministic transform on evaluation output).
export {
  generateLearningMRI,
  emptyLearningMRI,
  deriveFromConceptAnalysis,
  DEFAULT_MRI_CONFIG,
  LEARNING_MRI_VERSION,
  DIAGNOSTIC_VERSION,
} from "./mri";
export type {
  LearningMRI,
  MRIConfig,
  MRIMetadata,
  StudentSummary,
  OverallPerformance,
  SubjectAnalysis,
  SubjectTierAnalysis,
  TierReadinessAnalysis,
  ConceptAnalysisEntry,
  PriorityConcept,
  InferredGap,
  StrengthsBreakdown,
  WeaknessesBreakdown,
  SubjectReadinessEntry,
  SubjectReadiness,
  GenerateMRIInput,
  DerivedFromConceptAnalysis,
  PulseInfo,
  PulseConceptResult,
} from "./mri";
export {
  getPrerequisiteMap,
  getPrerequisiteNode,
  getPrerequisites,
  getDownstreamInfo,
  hasPrerequisiteMap,
} from "./prerequisiteMap";
export type { PrerequisiteNode, PrerequisiteMapFile, DownstreamInfo } from "./prerequisiteMap";
