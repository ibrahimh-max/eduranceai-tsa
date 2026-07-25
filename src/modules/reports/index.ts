// Reports module — public API.
export * from "./generator";
export { LearningMRI } from "./components/LearningMRI";

// Evaluation Engine integration (report ↔ engine boundary).
export { useEvaluationReport, buildEvaluationForMRI } from "./evaluation";
export type { EvaluationReportState } from "./evaluation";
