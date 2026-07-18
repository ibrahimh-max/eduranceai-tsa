// Diagnostic paper loader. Frontend-only registry — replace the map values
// with `() => fetch(...)` when the backend is ready and no UI code changes.

import type { Board, Grade } from "@/types";
import type {
  DiagnosticBoard,
  DiagnosticGrade,
  DiagnosticPaper,
  DiagnosticQuestion,
  DiagnosticSubject,
  DiagnosticQuestionType,
} from "./types";

import { cbseGrade6Diagnostic } from "./cbse/grade6";
import { cbseGrade7Diagnostic } from "./cbse/grade7";
import { cbseGrade8Diagnostic } from "./cbse/grade8";
import { cbseGrade9Diagnostic } from "./cbse/grade9";
import { cbseGrade10Diagnostic } from "./cbse/grade10";
import { sscGrade6Diagnostic } from "./ssc/grade6";
import { sscGrade7Diagnostic } from "./ssc/grade7";
import { sscGrade8Diagnostic } from "./ssc/grade8";
import { sscGrade9Diagnostic } from "./ssc/grade9";
import { sscGrade10Diagnostic } from "./ssc/grade10";

export * from "./types";

// Raw grade files use display-cased subjects and a `question` field. Normalize
// them into the canonical DiagnosticQuestion shape here so the UI stays stable
// while the underlying data source can move to a backend later.
interface RawDiagnosticRow {
  id: number;
  board: string;
  grade: number;
  subject: string;
  type: string;
  question: string;
  options?: string[];
  answer: string;
}

const SUBJECT_MAP: Record<string, DiagnosticSubject> = {
  Social: "social",
  Maths: "maths",
  Science: "science",
};

function normalizeQuestion(raw: RawDiagnosticRow): DiagnosticQuestion {
  return {
    id: String(raw.id),
    subject: SUBJECT_MAP[raw.subject] ?? "social",
    type: raw.type as DiagnosticQuestionType,
    prompt: raw.question,
    options: raw.options,
    answer: raw.answer,
  };
}

function toPaper(
  board: DiagnosticBoard,
  grade: DiagnosticGrade,
  rows: RawDiagnosticRow[],
): DiagnosticPaper {
  return {
    board,
    grade,
    title: `${board.toUpperCase()} · Grade ${grade} Diagnostic`,
    durationMin: 40,
    questions: rows.map(normalizeQuestion),
  };
}

const REGISTRY: Record<DiagnosticBoard, Record<DiagnosticGrade, DiagnosticPaper>> = {
  cbse: {
    6: toPaper("cbse", 6, cbseGrade6Diagnostic as RawDiagnosticRow[]),
    7: toPaper("cbse", 7, cbseGrade7Diagnostic as RawDiagnosticRow[]),
    8: toPaper("cbse", 8, cbseGrade8Diagnostic as RawDiagnosticRow[]),
    9: toPaper("cbse", 9, cbseGrade9Diagnostic as RawDiagnosticRow[]),
    10: toPaper("cbse", 10, cbseGrade10Diagnostic as RawDiagnosticRow[]),
  },
  ssc: {
    6: toPaper("ssc", 6, sscGrade6Diagnostic as RawDiagnosticRow[]),
    7: toPaper("ssc", 7, sscGrade7Diagnostic as RawDiagnosticRow[]),
    8: toPaper("ssc", 8, sscGrade8Diagnostic as RawDiagnosticRow[]),
    9: toPaper("ssc", 9, sscGrade9Diagnostic as RawDiagnosticRow[]),
    10: toPaper("ssc", 10, sscGrade10Diagnostic as RawDiagnosticRow[]),
  },
};

/** Map the onboarding Board union to the diagnostic board namespace. */
export function normalizeBoard(board: Board | undefined): DiagnosticBoard {
  if (board === "State") return "ssc";
  return "cbse"; // CBSE / ICSE / IB fall back to CBSE placeholder paper for now.
}

export function normalizeGrade(grade: Grade | undefined): DiagnosticGrade {
  const g = (grade ?? 7) as DiagnosticGrade;
  return ([6, 7, 8, 9, 10] as DiagnosticGrade[]).includes(g) ? g : 7;
}

export function loadDiagnosticPaper(
  board: Board | undefined,
  grade: Grade | undefined,
): DiagnosticPaper {
  return REGISTRY[normalizeBoard(board)][normalizeGrade(grade)];
}
