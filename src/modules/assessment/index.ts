// Assessment module — public API.
// Placeholder-only: questions and pass/fail thresholds will move to a real
// backend later without touching the UI in src/routes/assessment.tsx.

export { pickAssessmentQuestions, gradeAnswer, gradeAssessment } from "./engine";
export type {
  AssessmentAnswer,
  AssessmentResult,
  ConceptPerformance,
} from "./engine";
