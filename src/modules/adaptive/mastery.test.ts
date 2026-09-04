import { describe, expect, it } from "vitest";
import { createReadingAttempt, createWritingAttempt, finalizeLearningAttempt } from "./attempts";
import { createInitialMastery, updateMastery } from "./mastery";

const studentId = "00000000-0000-4000-8000-000000000001";
const startedAt = "2026-09-03T10:00:00.000Z";
const completedAt = "2026-09-03T10:00:04.000Z";

function readingAttempt(options?: {
  attemptNumber?: number;
  matchType?: "match" | "close" | "no_match";
  finalFallback?: boolean;
  technical?: boolean;
}) {
  return finalizeLearningAttempt(
    createReadingAttempt({
      skillId: "reading.letter.uppercase.A",
      expectedText: "A",
      transcript: options?.technical ? null : options?.matchType === "no_match" ? "B" : "A",
      matchType: options?.matchType ?? (options?.technical ? "no_match" : "match"),
      attemptNumber: options?.attemptNumber ?? 1,
      startedAt,
      completedAt,
      responseTimeMs: 4_000,
      finalFallback: options?.finalFallback,
      technicalFailureReason: options?.technical ? "transcription" : undefined,
    }),
    studentId,
  );
}

describe("mastery updates", () => {
  it("increases mastery after a first-try independent success", () => {
    const attempt = readingAttempt();
    const updated = updateMastery(null, attempt);
    expect(updated.masteryScore).toBeGreaterThan(createInitialMastery(attempt).masteryScore);
    expect(updated.evidenceCount).toBe(1);
  });

  it("increases less for retry success than first-try success", () => {
    const firstTry = readingAttempt();
    const retry = readingAttempt({ attemptNumber: 2 });
    const initial = createInitialMastery(firstTry);
    const firstDelta = updateMastery(initial, firstTry).masteryScore - initial.masteryScore;
    const retryDelta = updateMastery(initial, retry).masteryScore - initial.masteryScore;
    expect(retryDelta).toBeGreaterThan(0);
    expect(retryDelta).toBeLessThan(firstDelta);
  });

  it("does not inflate mastery for fallback completion", () => {
    const fallback = readingAttempt({
      matchType: "no_match",
      attemptNumber: 2,
      finalFallback: true,
    });
    const initial = createInitialMastery(fallback);
    expect(updateMastery(initial, fallback).masteryScore).toBe(initial.masteryScore);
  });

  it("treats demonstrated success as much weaker evidence than independent success", () => {
    const independent = finalizeLearningAttempt(
      createWritingAttempt({
        skillId: "writing.letter.uppercase.A",
        passed: true,
        attemptNumber: 1,
        startedAt,
        completedAt,
        responseTimeMs: 5_000,
        containmentScore: 90,
        coverageScore: 90,
        strokeCount: 3,
        usedDemonstration: false,
      }),
      studentId,
    );
    const assisted = finalizeLearningAttempt(
      createWritingAttempt({
        skillId: "writing.letter.uppercase.A",
        passed: true,
        attemptNumber: 1,
        startedAt,
        completedAt,
        responseTimeMs: 5_000,
        containmentScore: 90,
        coverageScore: 90,
        strokeCount: 3,
        usedDemonstration: true,
      }),
      studentId,
    );
    const initial = createInitialMastery(independent);
    expect(updateMastery(initial, assisted).masteryScore).toBeLessThan(
      updateMastery(initial, independent).masteryScore,
    );
  });

  it("decreases mastery conservatively for an incorrect attempt", () => {
    const incorrect = readingAttempt({ matchType: "no_match" });
    const initial = { ...createInitialMastery(incorrect), masteryScore: 70 };
    const updated = updateMastery(initial, incorrect);
    expect(updated.masteryScore).toBeLessThan(70);
    expect(updated.masteryScore).toBeGreaterThan(60);
  });

  it("does not lower mastery for a technical failure", () => {
    const technical = readingAttempt({ technical: true });
    const initial = { ...createInitialMastery(technical), masteryScore: 67 };
    const updated = updateMastery(initial, technical);
    expect(updated.masteryScore).toBe(67);
    expect(updated.evidenceCount).toBe(0);
  });

  it("uses writing trace quality without discarding containment and coverage", () => {
    const strong = finalizeLearningAttempt(
      createWritingAttempt({
        skillId: "writing.letter.uppercase.A",
        passed: true,
        attemptNumber: 1,
        startedAt,
        completedAt,
        responseTimeMs: 6_000,
        containmentScore: 96,
        coverageScore: 93,
        strokeCount: 3,
        usedDemonstration: false,
      }),
      studentId,
    );
    const borderline = finalizeLearningAttempt(
      createWritingAttempt({
        skillId: "writing.letter.uppercase.A",
        passed: true,
        attemptNumber: 2,
        startedAt,
        completedAt,
        responseTimeMs: 9_000,
        containmentScore: 81,
        coverageScore: 71,
        strokeCount: 4,
        usedDemonstration: true,
      }),
      studentId,
    );
    const initial = createInitialMastery(strong);
    expect(updateMastery(initial, strong).masteryScore).toBeGreaterThan(
      updateMastery(initial, borderline).masteryScore,
    );
  });

  it("always clamps mastery between zero and one hundred", () => {
    let high = { ...createInitialMastery(readingAttempt()), masteryScore: 99 };
    let low = {
      ...createInitialMastery(readingAttempt({ matchType: "no_match" })),
      masteryScore: 1,
    };
    for (let index = 0; index < 30; index += 1) {
      high = updateMastery(high, readingAttempt());
      low = updateMastery(low, readingAttempt({ matchType: "no_match" }));
    }
    expect(high.masteryScore).toBeLessThanOrEqual(100);
    expect(low.masteryScore).toBeGreaterThanOrEqual(0);
  });
});
