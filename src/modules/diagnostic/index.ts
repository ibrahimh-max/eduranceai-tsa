// Diagnostic module — public API.
export * from "./types";
export { pickNextQuestion, isAnswerCorrect, nextDifficulty, summarizeByConcept } from "./engine";
export { diagnosticStorage } from "./storage";
export { QuestionRenderer } from "./components/QuestionRenderer";
export type { AnswerValue } from "./components/QuestionRenderer";
