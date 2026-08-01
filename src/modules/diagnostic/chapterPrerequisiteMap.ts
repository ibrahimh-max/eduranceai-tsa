// Chapter-level prerequisite map — TS SSC Grade 10 only. Mirrors the
// concept-level prerequisiteMap.ts pattern exactly (same registry shape,
// same board normalization, same null-degradation contract) but keyed one
// level coarser: chapter name instead of concept slug, and scoped to a
// specific grade since chapter names aren't stable across grades the way
// a single Math concept map was assumed to be.
//
// Only chains that are unambiguous from the syllabus sequence are here —
// see src/data/prerequisites/ssc_grade10_chapters.json's `_meta` for which
// subjects/chapters were deliberately left out and why.

import sscGrade10Chapters from "@/data/prerequisites/ssc_grade10_chapters.json";
import type { DiagnosticSubjectId } from "./bank";

interface ChapterPrerequisiteNode {
  prerequisites: string[];
  reason?: string;
}

interface ChapterPrerequisiteMapFile {
  board: string;
  grade: number;
  subjects: Record<string, Record<string, ChapterPrerequisiteNode>>;
}

const REGISTRY: Record<string, ChapterPrerequisiteMapFile> = {
  "ssc:10": sscGrade10Chapters as ChapterPrerequisiteMapFile,
};

/** Onboarding stores the SSC board as "State"; mirrors the same
 *  normalization used everywhere else in this module family. */
function normalizeBoardKey(board: string | undefined): string {
  const b = (board ?? "").toUpperCase();
  if (b === "STATE") return "ssc";
  return b.toLowerCase();
}

function getMap(
  board: string | undefined,
  grade: number | undefined,
): ChapterPrerequisiteMapFile | null {
  if (grade == null) return null;
  const key = `${normalizeBoardKey(board)}:${grade}`;
  return REGISTRY[key] ?? null;
}

/** True only when this board/grade/subject has a real chapter-prerequisite
 *  map — lets callers skip root-cause/predicted-risk reasoning entirely
 *  for a subject like Social Studies rather than silently produce zero
 *  results that look identical to "nothing weak enough to explain." */
export function hasChapterPrerequisiteMap(
  board: string | undefined,
  grade: number | undefined,
  subject: DiagnosticSubjectId,
): boolean {
  return !!getMap(board, grade)?.subjects[subject];
}

/** Direct (not transitive) chapter prerequisites, or [] when this
 *  board/grade/subject/chapter has no map entry. */
export function getChapterPrerequisites(
  board: string | undefined,
  grade: number | undefined,
  subject: DiagnosticSubjectId,
  chapter: string,
): string[] {
  return getMap(board, grade)?.subjects[subject]?.[chapter]?.prerequisites ?? [];
}
