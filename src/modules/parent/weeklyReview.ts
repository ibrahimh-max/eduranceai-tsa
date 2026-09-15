// Weekly Progress & Reassessment System — Reading/Writing's equivalent of
// what the Weekly Pulse Check already does for the Grades 6-10 diagnostic:
// before/after per reviewed skill, on a weekly cadence. Distinct from
// modules/parent/insights.ts's 4-week trend — this is the middle
// timescale, "did this week's reviews actually happen and did they help."
//
// ARCHITECTURAL CONTRACT — a PURE CONSUMER, same as every parent-facing
// module in this app. It does not recompute a review schedule or a
// mastery delta:
//
//   - Spaced Repetition (modules/review/scheduler.ts via ChildMasteryModel.reviews)
//     already flags which historical attempts were reviews (`wasReview`) and
//     already exposes the CURRENT mastery (`storedMastery`) for "now".
//   - Student Learning History (modules/mastery/learningHistory.ts) already
//     recorded the mastery score immediately before each of those attempts
//     (`masteryChanges[].previousScore`).
//
// This module's only job is to JOIN those two already-computed facts by
// `attemptId` and read off "before" vs "now" — never a second mastery/
// review calculation.

import type { ChildMasteryModel } from "../mastery/types";
import type { LearningHistoryEntry } from "../mastery/learningHistory";
import type { CanonicalSkillId, LearningDomain } from "../adaptive/types";
import { skillDisplayName } from "./summary";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const round = (value: number) => Math.round(value * 100) / 100;

export type WeeklyReviewStatus = "reviewed" | "due_not_reviewed" | "nothing_due";

export interface ReviewedSkillOutcome {
  skillId: CanonicalSkillId;
  domain: LearningDomain;
  skillName: string;
  before: number;
  after: number;
  delta: number;
  wentDown: boolean;
}

export interface WeeklyReview {
  studentId: string;
  generatedAt: string;
  from: string;
  to: string;
  status: WeeklyReviewStatus;
  /** Sorted by domain then skill — stable, not by outcome size. */
  outcomes: ReviewedSkillOutcome[];
  /** Never more than one, even on a tie — same single-badge rule as the
   *  diagnostic Pulse Check's "Strongest Improvement" callout. */
  strongestImprovement: ReviewedSkillOutcome | null;
}

export interface WeeklyReviewInput {
  model: ChildMasteryModel;
  history: readonly LearningHistoryEntry[];
  /** Explicit clock keeps the projection reproducible, as elsewhere. */
  asOf: string;
}

export function buildWeeklyReview(input: WeeklyReviewInput): WeeklyReview {
  const asOfMs = Date.parse(input.asOf);
  if (!Number.isFinite(asOfMs)) throw new Error("Weekly review asOf must be a valid timestamp");
  const fromMs = asOfMs - WEEK_MS;

  // A read, not a calculation: join Spaced Repetition's own `wasReview`
  // flag (per historical attempt, on model.reviews[].history) with Student
  // Learning History's own before/after mastery for that same attempt.
  // Keyed by attemptId + skillId, not attemptId alone: a single attempt
  // (e.g. a reading-discrimination choice) can carry mastery changes for
  // TWO skills at once, and looking up by attemptId only would silently
  // return whichever of the two happened to be written last.
  const masteryByAttempt = new Map<string, { previousScore: number; masteryScore: number }>();
  for (const entry of input.history) {
    for (const change of entry.masteryChanges) {
      masteryByAttempt.set(`${change.attemptId}::${change.skillId}`, {
        previousScore: change.previousScore,
        masteryScore: change.masteryScore,
      });
    }
  }
  const domainBySkill = new Map<CanonicalSkillId, LearningDomain>(
    input.model.skills.map((skill) => [skill.skillId, skill.domain]),
  );

  const outcomes: ReviewedSkillOutcome[] = [];
  for (const review of input.model.reviews) {
    const reviewedThisWeek = review.history.filter(
      (event) =>
        event.wasReview &&
        Date.parse(event.occurredAt) >= fromMs &&
        Date.parse(event.occurredAt) <= asOfMs,
    );
    if (reviewedThisWeek.length === 0) continue;
    // "Before" is the mastery immediately ahead of THIS week's first
    // review attempt — not the skill's all-time starting point.
    const mastery = masteryByAttempt.get(`${reviewedThisWeek[0].attemptId}::${review.skillId}`);
    const domain = domainBySkill.get(review.skillId);
    if (!mastery || !domain) continue; // no matching evidence — skip rather than guess
    const before = mastery.previousScore;
    const after = review.storedMastery;
    outcomes.push({
      skillId: review.skillId,
      domain,
      skillName: skillDisplayName(review.skillId),
      before,
      after,
      delta: round(after - before),
      wentDown: after < before,
    });
  }
  outcomes.sort((a, b) => a.domain.localeCompare(b.domain) || a.skillId.localeCompare(b.skillId));

  const anythingDue =
    input.model.signals.dueReviews.length > 0 ||
    input.model.signals.overdueReviews.length > 0 ||
    input.model.signals.relearning.length > 0;
  const status: WeeklyReviewStatus =
    outcomes.length > 0 ? "reviewed" : anythingDue ? "due_not_reviewed" : "nothing_due";

  const strongestImprovement =
    [...outcomes]
      .filter((outcome) => outcome.delta > 0)
      .sort((a, b) => b.delta - a.delta || a.skillId.localeCompare(b.skillId))[0] ?? null;

  return {
    studentId: input.model.studentId,
    generatedAt: input.asOf,
    from: new Date(fromMs).toISOString(),
    to: input.asOf,
    status,
    outcomes,
    strongestImprovement,
  };
}
