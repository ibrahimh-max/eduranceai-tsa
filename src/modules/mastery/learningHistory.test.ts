import { describe, expect, it } from "vitest";
import { createReadingAttempt, createReadingDiscriminationAttempt, createWritingAttempt, finalizeLearningAttempt } from "../adaptive/attempts";
import { mergeAttempts } from "../adaptive/reconciliation";
import { getLearningHistory, getRecentLearningHistory, filterLearningHistory } from "./learningHistory";
import type { LearningAttempt } from "../adaptive/types";

const at = (n: number) => new Date(Date.UTC(2026, 8, 14, 10, 0, n)).toISOString();
const B = "reading.letter.lowercase.b" as const;
const D = "reading.letter.lowercase.d" as const;
function reading(n: number, extra: Partial<Parameters<typeof createReadingAttempt>[0]> = {}): LearningAttempt {
  return finalizeLearningAttempt(createReadingAttempt({
    skillId: B, expectedText: "b", transcript: "d", matchType: "no_match",
    confusedWithSkillId: D, attemptNumber: 1, startedAt: at(n), completedAt: at(n),
    responseTimeMs: 300, ...extra,
  }), "owner", `attempt-${n}`, at(n));
}
const input = (attempts: LearningAttempt[]) => ({ studentId: "owner", attempts });
function recovery(n: number) {
  return finalizeLearningAttempt(createReadingDiscriminationAttempt({
    activityId: "reading.discrimination.b_d.01", targetSkillIds: [B, D], prompt: "Tap b",
    choices: ["b", "d"], correctChoice: "b", selectedChoice: "b", attemptNumber: 1,
    startedAt: at(n), completedAt: at(n), responseTimeMs: 200,
  }), "owner", `attempt-${n}`, at(n));
}

describe("canonical student learning history", () => {
  it("orders by completion then ID, independently of arrival and creation time", () => {
    const a = reading(1), b = { ...reading(2), startedAt: at(1), completedAt: at(1) };
    const entries = getLearningHistory(input([b, a]));
    expect(entries.map(e => e.attemptId)).toEqual([a.id, b.id]);
    expect(entries).toEqual(getLearningHistory(input([a, b])));
  });
  it("deduplicates reconciled late/offline evidence and preserves deterministic changes", () => {
    const a = reading(1), b = reading(2), c = reading(3);
    const merged = mergeAttempts([c, a], [b, a]);
    expect(getLearningHistory(input(merged))).toEqual(getLearningHistory(input([a, b, c])));
    expect(getLearningHistory(input([a, a]))).toHaveLength(1);
    expect(() => getLearningHistory(input([a, { ...a, responseTimeMs: 400 }]))).toThrow(/Conflicting duplicate/);
  });
  it.each([
    ["match", 1, "success"], ["match", 2, "assisted_success"], ["no_match", 1, "failure"],
  ] as const)("represents %s attempt %s as %s", (matchType, attemptNumber, result) => {
    const entry = getLearningHistory(input([reading(1, { matchType, attemptNumber })]))[0];
    expect(entry.academicResult).toBe(result);
    expect(entry.masteryChanges).toHaveLength(1);
    expect(entry.masteryChanges[0].delta > 0).toBe(result !== "failure");
  });
  it.each([
    [{ technicalFailureReason: "microphone" as const }, "technical_failure"],
    [{ provider: "manual" as const }, "manual_fallback"],
    [{ aborted: true }, "aborted"],
  ])("keeps neutral attempt %j separate from academic failure", (extra, category) => {
    const entry = getLearningHistory(input([reading(1, extra)]))[0];
    expect(entry.category).toBe(category);
    expect(entry.academicResult).toBe("neutral");
    expect(entry.masteryChanges).toEqual([]);
    expect(entry.confusionChanges).toEqual([]);
    expect(entry.diagnosticOnly).toBe(category === "technical_failure");
  });
  it.each(["review", "remediation", "prerequisite", "assessment"] as const)("preserves %s intent", category => {
    const entry = getLearningHistory(input([reading(1, { category })]))[0];
    expect(entry.category).toBe(category);
    expect(entry.reviewResult).toBe(category === "review" ? "failure" : null);
  });
  it("never labels technical or unmeasured review as failed review", () => {
    const technical = reading(1, { technicalFailureReason: "transcription" });
    technical.metadata.category = "review";
    expect(getLearningHistory(input([technical]))[0]).toMatchObject({ reviewResult: "neutral", academicResult: "neutral" });
  });
  it("attaches canonical confusion emergence and resolution to their actual attempts", () => {
    const entries = getLearningHistory(input([reading(1), reading(2), recovery(3), recovery(4), recovery(5)]));
    expect(entries.flatMap(e => e.confusionChanges.map(c => c.current.state))).toEqual(["emerging", "improving", "resolved"]);
    expect(entries[4].confusionChanges[0].current.incorrectCount).toBe(2);
    expect(entries[2].masteryChanges.map(e => e.skillId)).toEqual([B, D]);
  });
  it("filters domain, related skill and inclusive dates after full derivation", () => {
    const full = getLearningHistory(input([reading(1), reading(2), recovery(3)]));
    expect(getLearningHistory(input([reading(1), reading(2), recovery(3)]), { from: at(2), to: at(2) })).toEqual([full[1]]);
    expect(filterLearningHistory(full, { domain: "writing" })).toEqual([]);
    expect(filterLearningHistory(full, { skillId: D }).map(e => e.attemptId)).toEqual(["attempt-2", "attempt-3"]);
    expect(getRecentLearningHistory(input([reading(2), reading(1)]), 1)[0].attemptId).toBe("attempt-2");
    expect(getRecentLearningHistory(input([reading(1)]), 0)).toEqual([]);
    expect(() => filterLearningHistory(full, { from: "invalid" })).toThrow();
  });
  it("isolates the resolved owner before deduplication", () => {
    const a = reading(1);
    expect(getLearningHistory(input([a, { ...a, studentId: "other", responseTimeMs: 999 }]))).toHaveLength(1);
    expect(() => getLearningHistory({ studentId: "", attempts: [] })).toThrow();
  });
  it("reads legacy categories and fails closed for malformed measurements and JSON", () => {
    const legacy = reading(1); delete legacy.metadata.category;
    expect(getLearningHistory(input([legacy]))[0].category).toBe("learning");
    for (const bad of [{ ...legacy, responseTimeMs: NaN }, { ...legacy, metadata: null }])
      expect(() => getLearningHistory(input([bad as unknown as LearningAttempt]))).toThrow(/invalid attempt evidence/);
  });
  it("preserves Writing assisted results and explicit manual fallback without mutating attempts", () => {
    const attempt = finalizeLearningAttempt(createWritingAttempt({
      skillId: "writing.letter.uppercase.A", passed: true, usedDemonstration: true,
      containmentScore: 90, coverageScore: 90, strokeCount: 2, attemptNumber: 1,
      startedAt: at(1), completedAt: at(1), responseTimeMs: 1000,
    }), "owner", "writing", at(1));
    const before = JSON.stringify(attempt);
    expect(getLearningHistory(input([attempt]))[0].academicResult).toBe("assisted_success");
    expect(JSON.stringify(attempt)).toBe(before);
    const manual = { ...attempt, outcome: "unmeasured", success: null, metadata: { ...attempt.metadata, category: "manual_fallback" } } as LearningAttempt;
    expect(getLearningHistory(input([manual]))[0]).toMatchObject({ category: "manual_fallback", academicResult: "neutral", masteryChanges: [] });
  });
});
