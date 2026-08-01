// Chapter roster — the full, authoritative chapter list per board/grade/
// subject, independent of what any single diagnostic happened to test.
// Single source of truth for both this runtime module and
// scripts/lib/questionBank.ts's ingestion-time validation (that file
// imports this same JSON rather than keeping its own copy).
//
// Only TS SSC Grade 10 exists today — see src/data/chapters/README or
// Layer 1 chat history for why. Every function here degrades to `null`
// for any other board/grade rather than fabricating a total.

import sscGrade10 from "@/data/chapters/ssc_grade10_chapters.json";
import type { DiagnosticSubjectId } from "./bank";

type RosterFile = { board: string; grade: number; subjects: Record<string, string[]> };

const REGISTRY: Record<string, RosterFile> = {
  "ssc:10": sscGrade10 as RosterFile,
};

/** Onboarding stores the SSC board as "State"; the bank folders (and this
 *  registry) use "ssc". Mirrors the normalization already used in
 *  localJsonRepository.ts / prerequisiteMap.ts. */
function normalizeBoardKey(board: string | undefined): string {
  const b = (board ?? "").toUpperCase();
  if (b === "STATE") return "ssc";
  return b.toLowerCase();
}

function getRoster(board: string | undefined, grade: number | undefined): RosterFile | null {
  if (grade == null) return null;
  const key = `${normalizeBoardKey(board)}:${grade}`;
  return REGISTRY[key] ?? null;
}

/** The full, ordered chapter list for this board/grade/subject, or null
 *  when no roster exists yet. Order matters — it's the syllabus sequence,
 *  used to rank "how soon the class reaches this chapter." */
export function getChapterRoster(
  board: string | undefined,
  grade: number | undefined,
  subject: DiagnosticSubjectId,
): string[] | null {
  return getRoster(board, grade)?.subjects[subject] ?? null;
}

/** True only when a roster exists for this board/grade — lets callers
 *  skip coverage/prerequisite reasoning entirely rather than render a
 *  misleading "0 of 0" for a board that just has no data yet. */
export function hasChapterRoster(board: string | undefined, grade: number | undefined): boolean {
  return getRoster(board, grade) !== null;
}
