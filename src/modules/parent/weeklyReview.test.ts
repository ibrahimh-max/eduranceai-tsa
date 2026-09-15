// Targeted regression test for the attemptId+skillId join in
// buildWeeklyReview(). A single reading-discrimination attempt updates TWO
// skills' mastery at once (see modules/adaptive/discrimination.ts), sharing
// one attemptId. weeklyReview.ts previously joined Spaced Repetition's
// review history to Student Learning History's per-attempt mastery deltas
// by attemptId ALONE — which silently returned whichever skill's mastery
// change happened to be written last for that attemptId, for BOTH skills.
//
// This fixture deliberately gives the two target skills (b, d) different
// mastery going into a shared discrimination attempt that lands inside
// the "reviewed this week" window, so a wrong join is observable: the
// buggy code reports the same (wrong, for one of the two skills) before/
// after pair for both.

import { describe, expect, it } from "vitest";
import {
  createReadingAttempt,
  createReadingDiscriminationAttempt,
  finalizeLearningAttempt,
} from "../adaptive/attempts";
import { updateMastery } from "../adaptive/mastery";
import { updateDiscriminationMasteries } from "../adaptive/discrimination";
import { getChildMasteryModel } from "../mastery/model";
import { getLearningHistory } from "../mastery/learningHistory";
import { getMasteryHistory } from "../mastery/history";
import { DEFAULT_MASTERY_REGISTRY } from "../mastery/registry";
import type { LearningAttempt, ReadingSkillId, StudentSkillMastery } from "../adaptive/types";
import { buildWeeklyReview } from "./weeklyReview";

const studentId = "00000000-0000-4000-8000-000000000099";
const asOf = "2026-09-16T12:00:00.000Z";
const B = "reading.letter.lowercase.b" as ReadingSkillId;
const D = "reading.letter.lowercase.d" as ReadingSkillId;

const DAY_MS = 24 * 60 * 60 * 1000;
/** Days before `asOf`, as an ISO instant. Fractional days are allowed so
 *  fixtures can land just short of a review boundary. */
const daysAgo = (days: number) => new Date(Date.parse(asOf) - days * DAY_MS).toISOString();

let sequence = 0;
const nextId = () => `attempt-${String(++sequence).padStart(4, "0")}`;

function reading(skillId: ReadingSkillId, at: string): LearningAttempt {
  return finalizeLearningAttempt(
    createReadingAttempt({
      skillId,
      expectedText: skillId.endsWith(".b") ? "b" : "d",
      transcript: skillId.endsWith(".b") ? "b" : "d",
      matchType: "match",
      attemptNumber: 1,
      startedAt: at,
      completedAt: at,
      responseTimeMs: 900,
    }),
    studentId,
    nextId(),
    at,
  );
}

function discrimination(at: string): LearningAttempt {
  return finalizeLearningAttempt(
    createReadingDiscriminationAttempt({
      activityId: "reading.discrimination.b_d.01",
      targetSkillIds: [B, D],
      prompt: "Tap b",
      choices: ["b", "d"],
      correctChoice: "b",
      selectedChoice: "b",
      attemptNumber: 1,
      startedAt: at,
      completedAt: at,
      responseTimeMs: 500,
    }),
    studentId,
    nextId(),
    at,
  );
}

/** Mirrors modules/adaptive/service.ts's real branching between
 *  updateDiscriminationMasteries (two skills at once) and plain
 *  updateMastery (one skill) — the same branch production takes when
 *  writing student_skill_mastery, so these fixtures produce a realistic
 *  "current stored mastery" snapshot. */
function derive(attempts: LearningAttempt[]): StudentSkillMastery[] {
  let result: StudentSkillMastery[] = [];
  for (const attempt of [...attempts].sort((a, b) => a.completedAt.localeCompare(b.completedAt))) {
    if (attempt.domain === "reading" && attempt.activityType === "reading_discrimination") {
      result = updateDiscriminationMasteries(result, attempt);
    } else {
      const index = result.findIndex((entry) => entry.skillId === attempt.skillId);
      const next = updateMastery(index >= 0 ? result[index] : null, attempt);
      if (index >= 0) result[index] = next;
      else result.push(next);
    }
  }
  return result;
}

describe("buildWeeklyReview — attemptId+skillId join", () => {
  it("attributes the correct before/after mastery to each skill from a shared discrimination attempt", () => {
    // b and d each need one prior independent success to establish their
    // own spaced-repetition timeline (so a later event can land as
    // "wasReview"); d gets an EXTRA practice success first so its mastery
    // going into the discrimination attempt is genuinely different from
    // b's — this is what makes a wrong join observable.
    const seedB = reading(B, daysAgo(10)); // establishes b's next review ~daysAgo(9)
    const seedD1 = reading(D, daysAgo(10)); // establishes d's next review ~daysAgo(9)
    const seedD2 = reading(D, daysAgo(9.9)); // extra practice for d only, before d's next review — doesn't move the schedule, does raise d's mastery further above b's
    const disc = discrimination(daysAgo(3)); // inside "this week", past both b's and d's next-review time

    const attempts = [seedB, seedD1, seedD2, disc];
    const masteries = derive(attempts);
    const model = getChildMasteryModel({
      studentId,
      masteries,
      attempts,
      registry: DEFAULT_MASTERY_REGISTRY,
      asOf,
    });
    const history = getLearningHistory({ studentId, attempts });

    // Independent ground truth: the SAME production replay
    // (getMasteryHistory) used elsewhere in the app, queried directly by
    // attemptId AND skillId — not the code under test.
    const canonicalEvents = getMasteryHistory(attempts);
    const expectedB = canonicalEvents.find((e) => e.attemptId === disc.id && e.skillId === B);
    const expectedD = canonicalEvents.find((e) => e.attemptId === disc.id && e.skillId === D);
    expect(expectedB).toBeTruthy();
    expect(expectedD).toBeTruthy();
    // The fixture is only a valid test of the join if the two skills
    // genuinely differ going into the shared attempt.
    expect(expectedB!.previousScore).not.toBe(expectedD!.previousScore);

    const review = buildWeeklyReview({ model, history, asOf });
    expect(review.status).toBe("reviewed");

    const outcomeB = review.outcomes.find((o) => o.skillId === B);
    const outcomeD = review.outcomes.find((o) => o.skillId === D);
    expect(outcomeB).toBeTruthy();
    expect(outcomeD).toBeTruthy();

    // The regression: each skill must get ITS OWN before score, not
    // whichever of the two the shared attemptId happened to resolve to.
    expect(outcomeB!.before).toBe(expectedB!.previousScore);
    expect(outcomeD!.before).toBe(expectedD!.previousScore);
    expect(outcomeB!.before).not.toBe(outcomeD!.before);
  });
});
