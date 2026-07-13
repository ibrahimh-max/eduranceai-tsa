// Content Architecture — public API.
// Diagnostic, Teaching and Assessment modules should read from THIS barrel
// so real data can replace the mock layer without any UI changes.

export * from "./types";
export { boards, grades } from "./data/boards";
export { subjects } from "./data/subjects";
export { chapters } from "./data/chapters";
export { concepts } from "./data/concepts";
export { questions } from "./data/questions";
export { lectures } from "./data/lectures";

import { chapters } from "./data/chapters";
import { concepts } from "./data/concepts";
import { questions } from "./data/questions";
import { lectures } from "./data/lectures";
import type {
  BloomLevel,
  BoardId,
  Chapter,
  Concept,
  GradeId,
  Lecture,
  Question,
  SubjectId,
} from "./types";

// -------- Query helpers (thin, cache-free — swap for RPC later). --------

export function getChapter(id: string): Chapter | undefined {
  return chapters.find((c) => c.id === id);
}

export function getConcept(id: string): Concept | undefined {
  return concepts.find((c) => c.id === id);
}

export function getChaptersFor(
  boardId: BoardId,
  grade: GradeId,
  subjectId?: SubjectId,
): Chapter[] {
  return chapters.filter(
    (ch) =>
      ch.boardId === boardId &&
      ch.grade === grade &&
      (!subjectId || ch.subjectId === subjectId),
  );
}

export function getConceptsForChapter(chapterId: string): Concept[] {
  return concepts.filter((c) => c.chapterId === chapterId);
}

export function getConceptsFor(
  boardId: BoardId,
  grade: GradeId,
  subjectId?: SubjectId,
): Concept[] {
  return concepts.filter(
    (c) =>
      c.boardId === boardId &&
      c.grade === grade &&
      (!subjectId || c.subjectId === subjectId),
  );
}

export function getQuestionsForConcept(
  conceptId: string,
  bloom?: BloomLevel,
): Question[] {
  return questions.filter(
    (q) => q.conceptId === conceptId && (!bloom || q.bloom === bloom),
  );
}

export function getLecturesForConcept(conceptId: string): Lecture[] {
  return lectures.filter((l) => l.conceptId === conceptId);
}

export function getPrerequisites(conceptId: string): Concept[] {
  const concept = getConcept(conceptId);
  if (!concept) return [];
  return concept.prerequisiteConceptIds
    .map((id) => getConcept(id))
    .filter((c): c is Concept => Boolean(c));
}
