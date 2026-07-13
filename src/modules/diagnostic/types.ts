// Diagnostic module — local types.
// Results are stored per Concept (not per Subject). Everything is concept-based.

import type { BloomLevel, Difficulty, Question } from "@/modules/content";

export interface DiagnosticAnswer {
  questionId: string;
  conceptId: string;
  bloom: BloomLevel;
  difficulty: Difficulty;
  correct: boolean;
  timeTakenSec: number;
  confidence: number; // 0..1 placeholder
}

export interface ConceptResult {
  conceptId: string;
  conceptName: string;
  attempts: number;
  correct: number;
  incorrect: number;
  totalTimeSec: number;
  avgConfidence: number;
  byBloom: Partial<Record<BloomLevel, { correct: number; incorrect: number }>>;
  byDifficulty: Partial<Record<Difficulty, { correct: number; incorrect: number }>>;
}

export interface DiagnosticState {
  startedAt: number;
  asked: string[]; // question ids in order
  answers: DiagnosticAnswer[];
  currentDifficulty: Difficulty;
  finished: boolean;
}

export interface DiagnosticConfig {
  maxQuestions: number;
  questionPool: Question[];
}
