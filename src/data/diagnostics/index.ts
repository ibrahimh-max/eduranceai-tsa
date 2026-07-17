// Diagnostic paper loader. Frontend-only registry — replace the map values
// with `() => fetch(...)` when the backend is ready and no UI code changes.

import type { Board, Grade } from "@/types";
import type {
  DiagnosticBoard,
  DiagnosticGrade,
  DiagnosticPaper,
} from "./types";

import { paper as cbse6 } from "./cbse/grade6";
import { paper as cbse7 } from "./cbse/grade7";
import { paper as cbse8 } from "./cbse/grade8";
import { paper as cbse9 } from "./cbse/grade9";
import { paper as cbse10 } from "./cbse/grade10";
import { paper as ssc6 } from "./ssc/grade6";
import { paper as ssc7 } from "./ssc/grade7";
import { paper as ssc8 } from "./ssc/grade8";
import { paper as ssc9 } from "./ssc/grade9";
import { paper as ssc10 } from "./ssc/grade10";

export * from "./types";

const REGISTRY: Record<DiagnosticBoard, Record<DiagnosticGrade, DiagnosticPaper>> = {
  cbse: { 6: cbse6, 7: cbse7, 8: cbse8, 9: cbse9, 10: cbse10 },
  ssc: { 6: ssc6, 7: ssc7, 8: ssc8, 9: ssc9, 10: ssc10 },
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
