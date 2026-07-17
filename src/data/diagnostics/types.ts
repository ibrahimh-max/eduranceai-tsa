// Shared diagnostic question schema. Frontend-only for now — every field maps
// 1:1 to a future backend/database column so swapping this local layer for an
// API call is a mechanical change.

export type DiagnosticBoard = "cbse" | "ssc";
export type DiagnosticGrade = 6 | 7 | 8 | 9 | 10;
export type DiagnosticSubject = "social" | "maths" | "science";
export type DiagnosticQuestionType = "mcq" | "fill_blank" | "one_word";

export interface DiagnosticQuestion {
  id: string;
  subject: DiagnosticSubject;
  type: DiagnosticQuestionType;
  prompt: string;
  /** Only present for MCQ. */
  options?: string[];
  /** MCQ: correct option text. Fill/One-word: expected answer (case-insensitive match). */
  answer: string;
}

export interface DiagnosticPaper {
  board: DiagnosticBoard;
  grade: DiagnosticGrade;
  title: string;
  /** Countdown timer for the diagnostic. */
  durationMin: number;
  /** 30 questions: 10 social + 10 maths + 10 science. */
  questions: DiagnosticQuestion[];
}

export const DIAGNOSTIC_SUBJECT_LABEL: Record<DiagnosticSubject, string> = {
  social: "Social",
  maths: "Mathematics",
  science: "Science",
};
