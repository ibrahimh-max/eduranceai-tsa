// Content Architecture — canonical models for Edurance.
// Hierarchy: Board → Grade → Subject → Chapter → Concept → Bloom Level.
// Every learning artefact (question, lecture, mastery score) is anchored to a Concept.
// A future backend can replace the mock data without touching the UI.

export type BoardId = "CBSE" | "SSC" | "ICSE";
export type GradeId = 6 | 7 | 8 | 9 | 10;

export type SubjectId = "science" | "math" | "social";

/** Bloom's Taxonomy. MVP uses only the first three; the full set is reserved. */
export type BloomLevel =
  | "remember"
  | "understand"
  | "apply"
  | "analyze"
  | "evaluate"
  | "create";

export const MVP_BLOOM_LEVELS: readonly BloomLevel[] = [
  "remember",
  "understand",
  "apply",
] as const;

export type Difficulty = "easy" | "medium" | "hard";

export type QuestionType =
  | "mcq"
  | "true_false"
  | "drag_drop"
  | "match"
  | "sort"
  | "order"
  | "image";

export interface Board {
  id: BoardId;
  name: string;
  fullName: string;
}

export interface Subject {
  id: SubjectId;
  name: string;
  icon?: string;
}

export interface Chapter {
  id: string;
  name: string;
  subjectId: SubjectId;
  grade: GradeId;
  boardId: BoardId;
  order: number;
  summary?: string;
}

export interface Concept {
  id: string;
  name: string;
  chapterId: string;
  subjectId: SubjectId;
  grade: GradeId;
  boardId: BoardId;
  /** Rough difficulty of the concept as a whole. */
  difficulty: Difficulty;
  /** Estimated minutes to teach + practice one full pass. */
  estimatedTeachingTimeMin: number;
  /** Concept IDs that should be mastered first. */
  prerequisiteConceptIds: string[];
  learningObjective: string;
  /** Which Bloom levels this concept can be assessed at (MVP subset by default). */
  bloomLevels: BloomLevel[];
}

export interface QuestionOption {
  id: string;
  text: string;
}

export interface Question {
  id: string;
  conceptId: string;
  bloom: BloomLevel;
  difficulty: Difficulty;
  type: QuestionType;
  /** Estimated seconds a student takes to answer. */
  estimatedTimeSec: number;
  prompt: string;
  /** For choice-based types (mcq, true_false, image). */
  options?: QuestionOption[];
  /**
   * Correct answer, shape depends on `type`:
   *  - mcq / true_false / image → option id (string)
   *  - drag_drop / sort / order → ordered array of option ids
   *  - match                    → record of leftId → rightId
   */
  correctAnswer: string | string[] | Record<string, string>;
  explanation: string;
}

export interface Lecture {
  id: string;
  conceptId: string;
  title: string;
  durationMin: number;
  /** Placeholder — real video URL will be swapped in later. */
  videoUrl: string;
  learningOutcomes: string[];
}
