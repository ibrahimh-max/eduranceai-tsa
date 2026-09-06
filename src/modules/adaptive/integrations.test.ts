import { describe, expect, it } from "vitest";
import { createReadingAttempt, createWritingAttempt } from "./attempts";

const timing = {
  startedAt: "2026-09-03T10:00:00.000Z",
  completedAt: "2026-09-03T10:00:04.000Z",
  responseTimeMs: 4_000,
};

describe("Reading attempt integration", () => {
  it("maps a first accepted result to independent success", () => {
    const result = createReadingAttempt({
      ...timing,
      skillId: "reading.letter.uppercase.A",
      expectedText: "A",
      transcript: "ay",
      matchType: "match",
      attemptNumber: 1,
    });
    expect(result.outcome).toBe("independent_success");
    expect(result.success).toBe(true);
  });

  it("maps an accepted retry to retry success", () => {
    const result = createReadingAttempt({
      ...timing,
      skillId: "reading.letter.uppercase.A",
      expectedText: "A",
      transcript: "ay",
      matchType: "close",
      attemptNumber: 2,
    });
    expect(result.outcome).toBe("retry_success");
    expect(result.assistanceLevel).toBe("retry");
  });

  it("maps a repeated mismatch to fallback completion without success", () => {
    const result = createReadingAttempt({
      ...timing,
      skillId: "reading.letter.uppercase.B",
      expectedText: "B",
      transcript: "D",
      matchType: "no_match",
      attemptNumber: 2,
      finalFallback: true,
      confusedWithSkillId: "reading.letter.uppercase.D",
    });
    expect(result.outcome).toBe("fallback_completed");
    expect(result.success).toBe(false);
    expect(result.metadata.confusedWithSkillId).toBe("reading.letter.uppercase.D");
  });

  it("maps STT failure to technical failure", () => {
    const result = createReadingAttempt({
      ...timing,
      skillId: "reading.letter.uppercase.A",
      expectedText: "A",
      transcript: null,
      matchType: "no_match",
      attemptNumber: 1,
      technicalFailureReason: "transcription",
    });
    expect(result.outcome).toBe("technical_failure");
    expect(result.success).toBeNull();
  });
});

describe("Writing attempt integration", () => {
  it("keeps a strong first trace as independent success with rich scores", () => {
    const result = createWritingAttempt({
      ...timing,
      skillId: "writing.letter.uppercase.A",
      passed: true,
      attemptNumber: 1,
      containmentScore: 96,
      coverageScore: 92,
      strokeCount: 3,
      usedDemonstration: false,
    });
    expect(result.outcome).toBe("independent_success");
    expect(result.metadata.containmentScore).toBe(96);
    expect(result.metadata.coverageScore).toBe(92);
  });

  it("retains borderline trace scores after a retry", () => {
    const result = createWritingAttempt({
      ...timing,
      skillId: "writing.letter.uppercase.A",
      passed: true,
      attemptNumber: 2,
      containmentScore: 81,
      coverageScore: 71,
      strokeCount: 4,
      usedDemonstration: true,
    });
    expect(result.outcome).toBe("retry_success");
    expect(result.assistanceLevel).toBe("demonstration");
  });

  it("maps a measured failed trace to incorrect", () => {
    const result = createWritingAttempt({
      ...timing,
      skillId: "writing.number.5",
      passed: false,
      attemptNumber: 1,
      containmentScore: 54,
      coverageScore: 42,
      strokeCount: 2,
      usedDemonstration: false,
    });
    expect(result.outcome).toBe("incorrect");
    expect(result.success).toBe(false);
  });

  it("maps supported final completion without claiming mastery", () => {
    const result = createWritingAttempt({
      ...timing,
      skillId: "writing.number.5",
      passed: false,
      attemptNumber: 2,
      containmentScore: 68,
      coverageScore: 60,
      strokeCount: 2,
      usedDemonstration: true,
      finalFallback: true,
    });
    expect(result.outcome).toBe("fallback_completed");
    expect(result.assistanceLevel).toBe("full_support");
  });
});
