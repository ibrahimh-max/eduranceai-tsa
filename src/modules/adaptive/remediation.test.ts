import { describe, expect, it } from "vitest";
import {
  createReadingAttempt,
  createReadingDiscriminationAttempt,
  finalizeLearningAttempt,
} from "./attempts";
import { detectConfusions } from "./confusion";
import {
  discriminationCandidates,
  getDiscriminationActivity,
  updateDiscriminationMasteries,
} from "./discrimination";
import { selectNextActivity } from "./selector";
import type { AdaptiveCandidate, LearningAttempt, ReadingSkillId } from "./types";

const studentId = "00000000-0000-4000-8000-000000000001";
const standardCandidates: AdaptiveCandidate[] = ["A", "B", "D", "M", "N", "P"].map(
  (letter, index) => ({
    activityId: `letter-${letter.toLowerCase()}`,
    skillId: `reading.letter.uppercase.${letter}`,
    domain: "reading",
    activityType: "reading_pronunciation",
    order: (index + 1) * 10,
    difficulty: 1,
    kind: "practice",
  }),
);

function mismatch(
  expected: "B" | "M",
  heard: "D" | "P" | "N" | "M",
  second: number,
): LearningAttempt {
  return finalizeLearningAttempt(
    createReadingAttempt({
      skillId: `reading.letter.uppercase.${expected}`,
      expectedText: expected,
      transcript: heard,
      matchType: "no_match",
      attemptNumber: 1,
      startedAt: `2026-09-03T10:00:0${second}.000Z`,
      completedAt: `2026-09-03T10:00:0${second}.500Z`,
      responseTimeMs: 500,
      confusedWithSkillId: `reading.letter.uppercase.${heard}`,
    }),
    studentId,
    `00000000-0000-4000-8000-0000000000${second}`,
  );
}

function discriminationAttempt(
  activityId: string,
  choice: string,
  second: number,
): LearningAttempt {
  const activity = getDiscriminationActivity(activityId);
  if (!activity) throw new Error(`Missing test activity ${activityId}`);
  return finalizeLearningAttempt(
    createReadingDiscriminationAttempt({
      activityId,
      targetSkillIds: activity.targetSkillIds,
      prompt: activity.prompt,
      choices: activity.choices,
      correctChoice: activity.correctChoice,
      selectedChoice: choice,
      attemptNumber: second,
      startedAt: `2026-09-03T10:00:1${second}.000Z`,
      completedAt: `2026-09-03T10:00:1${second}.500Z`,
      responseTimeMs: 500,
    }),
    studentId,
    `10000000-0000-4000-8000-0000000000${second}`,
  );
}

function selectedActivity(history: LearningAttempt[]): string {
  return selectNextActivity({
    currentSkillId: history[0].skillId,
    progressionSkillId: history[0].skillId,
    candidates: [...standardCandidates, ...discriminationCandidates()],
    masteries: [],
    recentHistory: history,
  }).candidate.activityId;
}

describe("lowercase confusion detection", () => {
  it("does not trigger from one mistake", () => {
    expect(detectConfusions([mismatch("B", "D", 1)])).toEqual([]);
  });

  it.each([
    ["B", "D", "reading.discrimination.b_d.01"],
    ["B", "P", "reading.discrimination.b_p.01"],
    ["M", "N", "reading.discrimination.m_n.01"],
  ] as const)("routes repeated %s/%s confusion to its remediation", (expected, heard, id) => {
    expect(selectedActivity([mismatch(expected, heard, 1), mismatch(expected, heard, 2)])).toBe(id);
  });

  it("does not infer an unregistered pair from unrelated wrong answers", () => {
    expect(detectConfusions([mismatch("B", "M", 1), mismatch("B", "M", 2)])).toEqual([]);
  });
});

describe("discrimination remediation", () => {
  const confusion = [mismatch("B", "D", 1), mismatch("B", "D", 2)];

  it("alternates deterministic variations", () => {
    const first = discriminationAttempt("reading.discrimination.b_d.01", "b", 1);
    expect(selectedActivity([...confusion, first])).toBe("reading.discrimination.b_d.02");
  });

  it("updates both related lowercase skills with small evidence", () => {
    const attempt = discriminationAttempt("reading.discrimination.b_d.01", "b", 1);
    if (attempt.activityType !== "reading_discrimination") throw new Error("Unexpected attempt");
    const updated = updateDiscriminationMasteries([], attempt);
    expect(updated.map((mastery) => mastery.skillId)).toEqual([
      "reading.letter.lowercase.b",
      "reading.letter.lowercase.d",
    ]);
    expect(updated.every((mastery) => mastery.masteryScore === 42)).toBe(true);
  });

  it("exits remediation after three successful discrimination attempts", () => {
    const history = [
      ...confusion,
      discriminationAttempt("reading.discrimination.b_d.01", "b", 1),
      discriminationAttempt("reading.discrimination.b_d.02", "d", 2),
      discriminationAttempt("reading.discrimination.b_d.01", "b", 3),
    ];
    const result = selectNextActivity({
      currentSkillId: "reading.letter.lowercase.b",
      progressionSkillId: "reading.letter.uppercase.B",
      candidates: [...standardCandidates, ...discriminationCandidates()],
      masteries: [],
      recentHistory: history,
    });
    expect(result.candidate.kind).not.toBe("discrimination");
    expect(detectConfusions(history)[0]?.resolved).toBe(true);
  });

  it("returns to safe progression after five unsuccessful remediation attempts", () => {
    const failures = [1, 2, 3, 4, 5].map((index) =>
      discriminationAttempt(
        index % 2 ? "reading.discrimination.b_d.01" : "reading.discrimination.b_d.02",
        index % 2 ? "d" : "b",
        index,
      ),
    );
    const result = selectNextActivity({
      currentSkillId: "reading.letter.lowercase.b",
      progressionSkillId: "reading.letter.uppercase.B",
      candidates: [...standardCandidates, ...discriminationCandidates()],
      masteries: [],
      recentHistory: [...confusion, ...failures],
    });
    expect(result.candidate.kind).not.toBe("discrimination");
    expect(result.reason).toBe("remediation_attempt_limit_safe_progression");
  });

  it("uses static progression if remediation content is unavailable", () => {
    const result = selectNextActivity({
      currentSkillId: "reading.letter.uppercase.B",
      candidates: standardCandidates,
      masteries: [],
      recentHistory: confusion,
    });
    expect(result.candidate.kind).not.toBe("discrimination");
    expect(result.reason).toBe("confusion_detected_no_activity_available");
  });
});
