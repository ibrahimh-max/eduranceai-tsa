// Learning Engine — types.
// A LectureCard is a placeholder-rich, presentation-ready record built from
// content-module concepts + lectures + the diagnostic report. The Admin
// Dashboard will one day replace the mock decoration (teacher, thumbnail,
// video) without touching this shape.

import type { BloomLevel, Difficulty } from "@/modules/content";
import type { MasteryBand } from "@/modules/reports";

export type LectureStatus = "locked" | "current" | "completed";

export interface LectureCard {
  /** Deterministic id derived from the concept — safe to link. */
  id: string;
  conceptId: string;
  conceptName: string;
  chapterName: string;
  subjectName: string;
  title: string;
  /** Estimated minutes of teaching + practice. */
  durationMin: number;
  bloom: BloomLevel;
  difficulty: Difficulty;
  status: LectureStatus;
  /** 0..100 — completion progress on this concept. */
  completionPct: number;
  band: MasteryBand;
  /** Roadmap order (1-based). */
  order: number;

  // ----- Placeholder decoration (Admin Dashboard will replace) -----
  teacherName: string;
  teacherAvatarInitial: string;
  /** Tailwind-style CSS gradient class for the placeholder thumbnail. */
  thumbnailGradient: string;
  /** Placeholder YouTube URL — a real video URL will replace it. */
  videoUrl: string;
  /** Short reason we prioritized this lecture. */
  reason: string;
}

export interface LearningQueue {
  generatedAt: number;
  cards: LectureCard[];
  /** ID of the first non-completed, non-locked card — the "current" one. */
  currentLectureId: string | null;
}
