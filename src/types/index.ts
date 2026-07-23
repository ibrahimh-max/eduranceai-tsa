// Core domain types for Edurance: Learning Diagnosis & Remediation Platform.
// Placeholder shapes — expand as real modules are implemented.

export type Board = "CBSE" | "ICSE" | "State" | "IB";
export type Grade = 6 | 7 | 8 | 9 | 10;

export type BloomLevel =
  | "remember"
  | "understand"
  | "apply"
  | "analyze"
  | "evaluate"
  | "create";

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
