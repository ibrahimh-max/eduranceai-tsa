// Core domain types for Edurance: Learning Diagnosis & Remediation Platform.
// Placeholder shapes — expand as real modules are implemented.

export type Board = "CBSE" | "ICSE" | "State" | "IB";
export type Grade = 6 | 7 | 8 | 9 | 10;

export const LEARNING_STAGES = [
  "starting_out",
  "building_basics",
  "growing_skills",
  "high_school",
] as const;

export type LearningStage = (typeof LEARNING_STAGES)[number];

export const LEARNING_LEVELS = [
  "pre_k",
  "kg",
  "grade_1",
  "grade_2",
  "grade_3",
  "grade_4",
  "grade_5",
  "grade_6",
  "grade_7",
  "grade_8",
  "grade_9",
  "grade_10",
] as const;

export type LearningLevel = (typeof LEARNING_LEVELS)[number];

export interface StudentProfile {
  name: string;
  age: number | null;
  school?: string;
  learningStage: LearningStage;
  learningLevel: LearningLevel;
  /** Kept nullable only for Pre-K through Grade 5 profiles. */
  grade: Grade | null;
  /** Board-specific content begins at the currently supported Grade 6 route. */
  board: Board | null;
  avatar: string;
}

export type BloomLevel = "remember" | "understand" | "apply" | "analyze" | "evaluate" | "create";

export interface Subject {
  id: string;
  name: string;
}

export interface Concept {
  id: string;
  name: string;
  subjectId: string;
  description?: string;
  skill_category?: string;
}

export interface DiagnosticQuestion {
  id: string;
  conceptId: string;
  bloom: BloomLevel;
  prompt: string;
  choices: string[];
  answerIndex: number;
}

export interface ConceptMastery {
  conceptId: string;
  score: number; // 0..1
  bloom: Record<BloomLevel, number>; // 0..1 per level
}

export interface DiagnosticReport {
  studentId: string;
  createdAt: string;
  mastery: ConceptMastery[];
  weakConceptIds: string[];
}

export interface RoadmapItem {
  conceptId: string;
  status: "pending" | "in_progress" | "done";
  lectureId?: string;
}

export interface Lecture {
  id: string;
  conceptId: string;
  title: string;
  durationMin: number;
}

export interface RetestComparison {
  conceptId: string;
  before: number;
  after: number;
}

export interface Student {
  id: string;
  name: string;
  board: Board;
  grade: Grade;
  parentPhone?: string;
}
