import { describe, expect, it } from "vitest";
import {
  classifyAttemptEvidence,
  createMathSpokenAttempt,
  createMathTapAttempt,
  finalizeLearningAttempt,
  validateAttempt,
} from "./attempts";
import type { LearningAttempt } from "./types";

const STUDENT = "00000000-0000-4000-8000-000000000001";
const START = "2026-09-16T08:00:00.000Z";
const END = "2026-09-16T08:00:04.000Z";

function spoken(
  id: string,
  options: Partial<Parameters<typeof createMathSpokenAttempt>[0]> = {},
): LearningAttempt {
  return finalizeLearningAttempt(
    createMathSpokenAttempt({
      skillId: "math.number.6",
      expectedAnswer: "6",
      transcript: "6",
      matchType: "match",
      attemptNumber: 1,
      startedAt: START,
      completedAt: END,
      responseTimeMs: 4_000,
      activityId: "number-6-recognize",
      ...options,
    }),
    STUDENT,
    id,
    END,
  );
}

function tap(
  id: string,
  options: Partial<Parameters<typeof createMathTapAttempt>[0]> = {},
): LearningAttempt {
  return finalizeLearningAttempt(
    createMathTapAttempt({
      skillId: "math.number.6",
      selectedAnswer: "6",
      expectedAnswer: "6",
      attemptNumber: 1,
      startedAt: START,
      completedAt: END,
      responseTimeMs: 3_000,
      activityId: "number-6-count-tap",
      ...options,
    }),
    STUDENT,
    id,
    END,
  );
}

describe("createMathSpokenAttempt", () => {
  it("classifies a matched transcript as independent positive evidence", () => {
    const attempt = spoken("s1");
    expect(attempt.outcome).toBe("independent_success");
    expect(attempt.success).toBe(true);
    expect(classifyAttemptEvidence(attempt).kind).toBe("positive");
    expect(validateAttempt(attempt).valid).toBe(true);
  });

  it("treats a real but non-matching transcript as measured incorrect", () => {
    const attempt = spoken("s2", { transcript: "nine", matchType: "no_match" });
    expect(attempt.outcome).toBe("incorrect");
    expect(attempt.success).toBe(false);
    expect(classifyAttemptEvidence(attempt).kind).toBe("negative");
  });

  it("degrades a missing/unusable transcript to a neutral technical failure", () => {
    const attempt = spoken("s3", { transcript: null, matchType: "no_match" });
    expect(attempt.outcome).toBe("technical_failure");
    expect(attempt.success).toBeNull();
    expect(classifyAttemptEvidence(attempt).measurable).toBe(false);
  });

  it("records a manual 'I said it' fallback as unmeasured, never celebrated", () => {
    const attempt = spoken("s4", {
      transcript: null,
      matchType: "unmeasured",
      provider: "manual",
    });
    expect(attempt.outcome).toBe("unmeasured");
    expect(attempt.success).toBeNull();
  });

  it("carries confusedWithSkillId through to canonical confusion evidence", () => {
    const attempt = spoken("s5", {
      transcript: "seventeen",
      matchType: "no_match",
      confusedWithSkillId: "math.number.17",
    });
    if (attempt.metadata.kind !== "math") throw new Error("fixture");
    expect(attempt.metadata.confusedWithSkillId).toBe("math.number.17");
  });
});

describe("createMathTapAttempt", () => {
  it("is a measured independent success when the tapped numeral matches", () => {
    const attempt = tap("t1");
    expect(attempt.outcome).toBe("independent_success");
    expect(attempt.success).toBe(true);
    expect(validateAttempt(attempt).valid).toBe(true);
  });

  it("is a gentle measured incorrect on a mis-tap, never a technical failure", () => {
    const attempt = tap("t2", { selectedAnswer: "9", attemptNumber: 1 });
    expect(attempt.outcome).toBe("incorrect");
    expect(attempt.success).toBe(false);
    expect(classifyAttemptEvidence(attempt).kind).toBe("negative");
  });

  it("reveals the answer as fallback_completed after the final attempt", () => {
    const attempt = tap("t3", { selectedAnswer: "9", attemptNumber: 2, finalFallback: true });
    expect(attempt.outcome).toBe("fallback_completed");
    expect(attempt.success).toBe(false);
    expect(classifyAttemptEvidence(attempt).affectsMastery).toBe(true);
  });

  it("carries the tapped numeral's own skill as confusion evidence on a mis-tap", () => {
    const attempt = tap("t4", { selectedAnswer: "9", confusedWithSkillId: "math.number.9" });
    if (attempt.metadata.kind !== "math") throw new Error("fixture");
    expect(attempt.metadata.confusedWithSkillId).toBe("math.number.9");
    expect(attempt.metadata.responseMode).toBe("tap");
  });
});
