// Learning Engine — builds the Lecture Queue from a Learning MRI report.
// Uses concept prerequisite order (already computed in report.roadmap) and
// decorates each step with placeholder teacher / thumbnail / video data.

import {
  getConcept,
  getChapter,
  getLecturesForConcept,
  subjects as ALL_SUBJECTS,
} from "@/modules/content";
import type { BloomLevel, Difficulty } from "@/modules/content";
import type { LearningReport, MasteryBand } from "@/modules/reports";
import {
  PLACEHOLDER_TEACHERS,
  PLACEHOLDER_THUMBNAIL_GRADIENTS,
  PLACEHOLDER_VIDEO_URLS,
} from "./data/placeholders";
import { learningProgress } from "./storage";
import type { LearningQueue, LectureCard, LectureStatus } from "./types";

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function bandCompletion(band: MasteryBand): number {
  if (band === "strong") return 90;
  if (band === "improving") return 45;
  return 0;
}

function bandReason(band: MasteryBand, name: string): string {
  if (band === "weak") return `Priority learning — build ${name} from the ground up.`;
  if (band === "improving") return `Reinforce ${name} with focused practice.`;
  return `Stretch ${name} to mastery.`;
}

/**
 * Build the queue in roadmap (prerequisite) order.
 * Status rules for MVP:
 *  - completed if band === "strong"
 *  - current   = first non-completed card
 *  - locked    = any non-completed card AFTER the current one
 */
export function buildQueue(report: LearningReport): LearningQueue {
  const subjectName = (id: string) =>
    ALL_SUBJECTS.find((s) => s.id === id)?.name ?? "General";

  // Concept lookups by id for O(1) reads.
  const statByConcept = new Map<string, { band: MasteryBand; bloom: BloomLevel }>();
  [...report.strong, ...report.improving, ...report.weak].forEach((s) =>
    statByConcept.set(s.conceptId, { band: s.band, bloom: s.dominantBloom }),
  );

  const cards: LectureCard[] = report.roadmap.map((step, idx) => {
    const concept = getConcept(step.conceptId);
    const lecture = getLecturesForConcept(step.conceptId)[0];
    const stat = statByConcept.get(step.conceptId);
    const chapter = concept ? getChapter(concept.chapterId) : undefined;
    const seed = hash(step.conceptId);
    const teacher = PLACEHOLDER_TEACHERS[seed % PLACEHOLDER_TEACHERS.length];
    const gradient =
      PLACEHOLDER_THUMBNAIL_GRADIENTS[seed % PLACEHOLDER_THUMBNAIL_GRADIENTS.length];
    const video = PLACEHOLDER_VIDEO_URLS[seed % PLACEHOLDER_VIDEO_URLS.length];
    const band = step.band;
    const difficulty: Difficulty = concept?.difficulty ?? "medium";
    const bloom: BloomLevel = stat?.bloom ?? "understand";

    return {
      id: `lec-card-${step.conceptId}`,
      conceptId: step.conceptId,
      conceptName: step.conceptName,
      chapterName: chapter?.name ?? "Chapter",
      subjectName: concept ? subjectName(concept.subjectId) : "Science",
      title: lecture?.title ?? `Understanding ${step.conceptName}`,
      durationMin: lecture?.durationMin ?? concept?.estimatedTeachingTimeMin ?? 10,
      bloom,
      difficulty,
      status: "locked" as LectureStatus, // patched below
      completionPct: bandCompletion(band),
      band,
      order: idx + 1,
      teacherName: teacher.name,
      teacherAvatarInitial: teacher.initial,
      thumbnailGradient: gradient,
      videoUrl: video,
      reason: bandReason(band, step.conceptName),
    };
  });

  // Merge in local completions (student finished a lesson locally).
  const localCompleted = new Set(learningProgress.getCompleted());

  // Patch status. First non-completed = current; rest after = locked; already-strong or locally-completed = completed.
  let currentAssigned = false;
  let currentLectureId: string | null = null;
  cards.forEach((c) => {
    if (c.band === "strong" || localCompleted.has(c.conceptId)) {
      c.status = "completed";
      c.completionPct = 100;
      return;
    }
    if (!currentAssigned) {
      c.status = "current";
      currentAssigned = true;
      currentLectureId = c.id;
    } else {
      c.status = "locked";
    }
  });

  // Edge case: everything already strong — mark last card as current for retention.
  if (!currentAssigned && cards.length > 0) {
    const last = cards[cards.length - 1];
    last.status = "current";
    currentLectureId = last.id;
  }

  return {
    generatedAt: Date.now(),
    cards,
    currentLectureId,
  };
}
