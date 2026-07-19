// Subject-scoped queue helpers. Given the diagnostic analysis, return the
// per-subject lesson list and completion-aware "current" pointer.

import type { DiagnosticSubject } from "@/data/diagnostics";
import type { DiagnosticAnalysis } from "@/modules/diagnostic/analysis";
import { buildCatalogLesson, type CatalogLesson } from "./lesson-catalog";
import { learningProgress } from "@/modules/learning/storage";

export interface SubjectQueueItem extends CatalogLesson {
  order: number;
  accuracy: number;
  completed: boolean;
  locked: boolean;
}

export interface SubjectPlan {
  subjectId: DiagnosticSubject;
  subject: string;
  items: SubjectQueueItem[];
  completedCount: number;
  totalCount: number;
  remainingCount: number;
  progressPct: number;
  currentItem: SubjectQueueItem | null;
  estimatedRemainingMin: number;
  hasWeak: boolean;
}

const MIN_PER_LESSON = 12;

export function subjectsInPlan(analysis: DiagnosticAnalysis): SubjectPlan[] {
  const plans: SubjectPlan[] = [];
  for (const s of analysis.subjects) {
    if (s.weak.length === 0 && s.subject !== "maths") continue;
    plans.push(buildSubjectPlan(analysis, s.subject));
  }
  // Always surface Mathematics as coming-soon even if the diagnostic showed
  // no weak concepts, so parents see the intent.
  if (!plans.some((p) => p.subjectId === "maths")) {
    const maths = analysis.subjects.find((s) => s.subject === "maths");
    if (maths) plans.push(buildSubjectPlan(analysis, "maths"));
  }
  return plans;
}

export function buildSubjectPlan(
  analysis: DiagnosticAnalysis,
  subjectId: DiagnosticSubject,
): SubjectPlan {
  const s = analysis.subjects.find((x) => x.subject === subjectId);
  const label =
    s?.label ??
    (subjectId === "maths" ? "Mathematics" : subjectId === "science" ? "Science" : "Social Studies");

  const weak = s?.weak ?? [];
  const rawItems = weak.map((t, i) => {
    const lesson = buildCatalogLesson(subjectId, t.topic);
    return { lesson, accuracy: t.accuracy, index: i };
  });

  let firstOpen: number | null = null;
  const items: SubjectQueueItem[] = rawItems.map((r, i) => {
    const completed = learningProgress.isCompleted(r.lesson.id);
    if (!completed && firstOpen === null && !r.lesson.comingSoon) firstOpen = i;
    return {
      ...r.lesson,
      order: i + 1,
      accuracy: r.accuracy,
      completed,
      locked: false, // roadmap is flat — no forced locking so student can jump
    };
  });

  const completedCount = items.filter((i) => i.completed).length;
  const totalCount = items.length;
  const remainingCount = Math.max(0, totalCount - completedCount);
  const progressPct = totalCount ? Math.round((completedCount / totalCount) * 100) : 0;
  const currentItem =
    firstOpen !== null ? items[firstOpen] : items.find((i) => !i.comingSoon) ?? items[0] ?? null;

  return {
    subjectId,
    subject: label,
    items,
    completedCount,
    totalCount,
    remainingCount,
    progressPct,
    currentItem,
    estimatedRemainingMin: remainingCount * MIN_PER_LESSON,
    hasWeak: weak.length > 0,
  };
}

export function findSubjectItem(
  analysis: DiagnosticAnalysis,
  subjectId: DiagnosticSubject,
  lessonId: string,
): SubjectQueueItem | null {
  return buildSubjectPlan(analysis, subjectId).items.find((i) => i.id === lessonId) ?? null;
}
