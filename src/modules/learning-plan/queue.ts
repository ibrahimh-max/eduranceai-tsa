// Learning Queue — derived from the student's weak concepts identified in the
// diagnostic. Each queue item is a full lesson bundle (subject, concept,
// title, video, notes, reflection). Math items are surfaced as "Coming Soon"
// but stay in the queue so parents can see the intent.

import type { DiagnosticAnalysis } from "@/modules/diagnostic/analysis";
import { buildCatalogLesson, type CatalogLesson } from "./lesson-catalog";

export interface QueueItem extends CatalogLesson {
  order: number;
  accuracy: number;
}

export function buildLearningQueue(analysis: DiagnosticAnalysis): QueueItem[] {
  const items: QueueItem[] = [];
  let order = 1;
  for (const s of analysis.subjects) {
    for (const topic of s.weak) {
      const lesson = buildCatalogLesson(s.subject, topic.topic);
      items.push({ ...lesson, order: order++, accuracy: topic.accuracy });
    }
  }
  return items;
}

export function findQueueItem(
  analysis: DiagnosticAnalysis,
  id: string,
): QueueItem | null {
  return buildLearningQueue(analysis).find((i) => i.id === id) ?? null;
}

export function firstOpenQueueItem(
  analysis: DiagnosticAnalysis,
): QueueItem | null {
  const q = buildLearningQueue(analysis);
  return q.find((i) => !i.comingSoon) ?? q[0] ?? null;
}
