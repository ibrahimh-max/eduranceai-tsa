import { describe, expect, it } from "vitest";
import {
  createReadingAttempt,
  createReadingDiscriminationAttempt,
  createWritingAttempt,
  finalizeLearningAttempt,
} from "../adaptive/attempts";
import { updateMastery } from "../adaptive/mastery";
import { updateDiscriminationMasteries } from "../adaptive/discrimination";
import type {
  CanonicalSkillId,
  LearningAttempt,
  ReadingSkillId,
  StudentSkillMastery,
} from "../adaptive/types";
import {
  createMasteryRegistry,
  DEFAULT_MASTERY_REGISTRY,
  getChildMasteryModel,
  getConceptMastery,
  getDomainMastery,
  getLearningSignals,
  getMasteryHistory,
  getMasteryStatus,
  getSkillMastery,
} from ".";

const studentId = "00000000-0000-4000-8000-000000000001";
const asOf = "2026-09-12T12:00:00.000Z";
const readingSkill = "reading.letter.uppercase.A" as const;
const writingSkill = "writing.letter.uppercase.A" as const;

function reading(
  outcome: "success" | "incorrect" | "retry" | "fallback" | "technical" | "unmeasured",
  n: number,
  skill: ReadingSkillId = readingSkill,
): LearningAttempt {
  const success = outcome === "success" || outcome === "retry";
  return finalizeLearningAttempt(
    createReadingAttempt({
      skillId: skill,
      expectedText: skill.at(-1)!,
      transcript: outcome === "unmeasured" ? null : success ? skill.at(-1)! : "x",
      matchType: outcome === "unmeasured" ? "unmeasured" : success ? "match" : "no_match",
      attemptNumber: outcome === "retry" ? 2 : 1,
      startedAt: `2026-09-0${n}T10:00:00.000Z`,
      completedAt: `2026-09-0${n}T10:00:04.000Z`,
      responseTimeMs: outcome === "technical" ? null : 4000,
      finalFallback: outcome === "fallback",
      technicalFailureReason: outcome === "technical" ? "transcription" : undefined,
    }),
    studentId,
    `10000000-0000-4000-8000-${n.toString().padStart(12, "0")}`,
  );
}

function writing(
  outcome: "success" | "incorrect" | "assisted" | "fallback" | "unmeasured",
  n: number,
): LearningAttempt {
  return finalizeLearningAttempt(
    createWritingAttempt({
      skillId: writingSkill,
      passed: outcome === "success" || outcome === "assisted",
      attemptNumber: 1,
      startedAt: `2026-09-0${n}T11:00:00.000Z`,
      completedAt: `2026-09-0${n}T11:00:05.000Z`,
      responseTimeMs: 5000,
      containmentScore: outcome === "unmeasured" ? null : 90,
      coverageScore: outcome === "unmeasured" ? null : 90,
      strokeCount: outcome === "unmeasured" ? null : 3,
      usedDemonstration: outcome === "assisted",
      finalFallback: outcome === "fallback",
      unmeasured: outcome === "unmeasured",
    }),
    studentId,
    `20000000-0000-4000-8000-${n.toString().padStart(12, "0")}`,
  );
}

function derive(attempts: LearningAttempt[]): StudentSkillMastery[] {
  const result: StudentSkillMastery[] = [];
  for (const attempt of [...attempts].sort((a, b) => a.completedAt.localeCompare(b.completedAt))) {
    const index = result.findIndex((entry) => entry.skillId === attempt.skillId);
    const next = updateMastery(index >= 0 ? result[index] : null, attempt);
    if (index >= 0) result[index] = next;
    else result.push(next);
  }
  return result;
}

function model(
  attempts: LearningAttempt[],
  masteries = derive(attempts),
  registry = DEFAULT_MASTERY_REGISTRY,
) {
  return getChildMasteryModel({ studentId, attempts, masteries, registry, asOf });
}

describe("Child Mastery Model", () => {
  it("counts both remediation targets for confidence and history", () => {
    const attempts = ["b", "d"].map((choice, i) =>
      finalizeLearningAttempt(
        createReadingDiscriminationAttempt({
          activityId: `reading.discrimination.b_d.0${i + 1}`,
          targetSkillIds: ["reading.letter.lowercase.b", "reading.letter.lowercase.d"],
          prompt: `Tap ${choice}`,
          choices: ["b", "d"],
          correctChoice: choice,
          selectedChoice: choice,
          attemptNumber: 1,
          startedAt: `2026-09-0${i + 1}T10:00:00Z`,
          completedAt: `2026-09-0${i + 1}T10:00:04Z`,
          responseTimeMs: 4000,
        }),
        studentId,
        `remediation-${i}`,
      ),
    );
    let masteries: StudentSkillMastery[] = [];
    for (const attempt of attempts) {
      if (attempt.activityType !== "reading_discrimination") throw new Error("fixture");
      masteries = updateDiscriminationMasteries(masteries, attempt);
    }
    const result = model(attempts, masteries);
    for (const id of ["reading.letter.lowercase.b", "reading.letter.lowercase.d"] as const) {
      expect(getSkillMastery(result, id)).toMatchObject({ confidence: 0.2, recentAttemptCount: 2 });
      expect(result.history.filter((event) => event.skillId === id)).toHaveLength(2);
    }
  });
  it("does not treat technical-only skills as assessed or include their initial scores in aggregates", () => {
    const success = reading("success", 1);
    const neutral = reading("technical", 2, "reading.letter.uppercase.B");
    const result = model([success, neutral]);
    expect(getDomainMastery(result, "reading")?.assessedSkillCount).toBe(1);
    expect(getDomainMastery(result, "reading")?.masteryScore).toBe(
      derive([success])[0].masteryScore,
    );
    expect(
      getConceptMastery(model([neutral]), "uppercase_letter_recognition")?.masteryScore,
    ).toBeNull();
  });

  it("deduplicates evidence in history, confidence and trend", () => {
    const attempt = reading("success", 1);
    expect(model([attempt, attempt], derive([attempt]))).toEqual(model([attempt]));
    expect(() => getMasteryHistory([attempt, { ...attempt, responseTimeMs: 8000 }])).toThrow(
      "Conflicting duplicate",
    );
  });

  it("orders equivalent instants by ID and different offsets by actual time", () => {
    const first = { ...reading("success", 1), completedAt: "2026-09-01T12:00:00+05:30" };
    const second = { ...reading("incorrect", 2), completedAt: "2026-09-01T07:00:00Z" };
    expect(getMasteryHistory([second, first]).map((e) => e.attemptId)).toEqual([
      first.id,
      second.id,
    ]);
    const tied = { ...second, completedAt: "2026-09-01T06:30:00Z" };
    expect(getMasteryHistory([tied, first]).map((e) => e.attemptId)).toEqual([first.id, tied.id]);
  });

  it("rejects mixed-owner standalone history", () => {
    expect(() =>
      getMasteryHistory([reading("success", 1), { ...reading("success", 2), studentId: "other" }]),
    ).toThrow("one student");
  });

  it("does not turn technical errors into confusion evidence", () => {
    const attempts = [1, 2].map((n) => {
      const a = reading("technical", n, "reading.letter.uppercase.B");
      if (a.activityType !== "reading_pronunciation") throw new Error("fixture");
      a.metadata.confusedWithSkillId = "reading.letter.uppercase.D";
      return a;
    });
    expect(model(attempts).signals.unresolvedConfusions).toEqual([]);
  });

  it("does not describe old gains as recent improvement or refresh old evidence with technical failures", () => {
    const attempts = [
      reading("success", 1),
      reading("success", 2),
      { ...reading("technical", 3), completedAt: "2027-01-12T11:00:00Z" },
    ];
    const result = getChildMasteryModel({
      studentId,
      attempts,
      masteries: derive(attempts),
      registry: DEFAULT_MASTERY_REGISTRY,
      asOf: "2027-01-12T12:00:00Z",
    });
    expect(result.signals.recentImprovement).toEqual([]);
    expect(result.signals.staleSkills).toContain(readingSkill);
  });

  it("replays Math attempt history using the existing generic scoring rules", () => {
    const a: LearningAttempt = {
      ...reading("success", 1),
      domain: "math",
      activityType: "math_addition",
      skillId: "math.addition.within_10",
      metadata: { kind: "math" },
    };
    const registry = createMasteryRegistry([
      { conceptId: "addition", domain: "math", skillIds: [a.skillId] },
    ]);
    const result = model([a], derive([a]), registry);
    expect(result.history[0].masteryScore).toBe(45.71);
    expect(result.domains[0].domain).toBe("math");
  });

  it("uses documented deterministic status thresholds", () => {
    expect(getMasteryStatus(null, 0)).toBe("not_assessed");
    expect(getMasteryStatus(99, 1)).toBe("emerging");
    expect(getMasteryStatus(60, 3)).toBe("developing");
    expect(getMasteryStatus(85, 3)).toBe("strong");
    expect(getMasteryStatus(92, 3)).toBe("mastered");
  });

  it("represents a child with no evidence without invented mastery", () => {
    const result = model([]);
    expect(
      result.skills.every((skill) => skill.status === "not_assessed" && skill.confidence === 0),
    ).toBe(true);
    expect(getDomainMastery(result, "reading")?.masteryScore).toBeNull();
  });

  it("keeps one success emerging and low-confidence", () => {
    const skill = getSkillMastery(model([reading("success", 1)]), readingSkill)!;
    expect(skill.status).toBe("emerging");
    expect(skill.sufficientEvidence).toBe(false);
    expect(skill.confidence).toBeLessThanOrEqual(0.1);
  });

  it("summarizes multiple independent successes as improving", () => {
    const skill = getSkillMastery(
      model([reading("success", 1), reading("success", 2), reading("success", 3)]),
      readingSkill,
    )!;
    expect(skill.evidenceCount).toBe(3);
    expect(skill.trend).toBe("improving");
    expect(skill.status).toBe("developing");
  });

  it("detects a declining trend from repeated incorrect attempts", () => {
    const skill = getSkillMastery(
      model([reading("incorrect", 1), reading("incorrect", 2), reading("incorrect", 3)]),
      readingSkill,
    )!;
    expect(skill.trend).toBe("declining");
    expect(
      getLearningSignals(model([reading("incorrect", 1), reading("incorrect", 2)]))
        .repeatedIncorrect[0].count,
    ).toBe(2);
  });

  it("detects stable measured evidence", () => {
    expect(
      getSkillMastery(model([reading("fallback", 1), reading("fallback", 2)]), readingSkill)?.trend,
    ).toBe("stable");
  });

  it("measures retry dependence", () => {
    const result = model([reading("retry", 1), reading("success", 2)]);
    expect(getSkillMastery(result, readingSkill)?.assistanceDependence).toBe(0.5);
    expect(result.signals.retryDependence[0].ratio).toBe(0.5);
  });

  it("measures assisted-success dependence", () => {
    const result = model([writing("assisted", 1), writing("success", 2)]);
    expect(result.signals.assistedSuccessDependence[0].ratio).toBe(0.5);
  });

  it("records fallback without increasing mastery", () => {
    const events = getMasteryHistory([reading("fallback", 1)]);
    expect(events[0]).toMatchObject({ delta: 0, change: "stable", evidenceIncluded: true });
  });

  it("excludes technical failures from mastery and confidence", () => {
    const result = model([reading("technical", 1)]);
    expect(getSkillMastery(result, readingSkill)).toMatchObject({
      evidenceCount: 0,
      confidence: 0,
      status: "not_assessed",
    });
    expect(result.history[0]).toMatchObject({ delta: 0, evidenceIncluded: false });
    expect(result.signals.technicalFailureCount).toBe(1);
  });

  it("excludes unmeasured attempts from mastery and confidence", () => {
    const result = model([reading("unmeasured", 1)]);
    expect(getSkillMastery(result, readingSkill)?.evidenceCount).toBe(0);
    expect(result.history[0].evidenceIncluded).toBe(false);
    expect(result.signals.unmeasuredAttemptCount).toBe(1);
  });

  it("aggregates concepts with coverage-aware confidence", () => {
    const registry = createMasteryRegistry([
      {
        conceptId: "letters",
        domain: "reading",
        skillIds: [readingSkill, "reading.letter.uppercase.B"],
      },
    ]);
    const concept = getConceptMastery(
      model([reading("success", 1)], undefined, registry),
      "letters",
    )!;
    expect(concept).toMatchObject({
      assessedSkillCount: 1,
      totalKnownSkillCount: 2,
      status: "emerging",
    });
    expect(concept.confidence).toBe(0.05);
  });

  it("aggregates mixed strong and weak skills at domain level", () => {
    const weak = "reading.letter.uppercase.B" as const;
    const registry = createMasteryRegistry([
      { conceptId: "letters", domain: "reading", skillIds: [readingSkill, weak] },
    ]);
    const base = derive([reading("success", 1)]);
    const masteries = [
      { ...base[0], masteryScore: 85, evidenceCount: 5, confidence: 0.5 },
      { ...base[0], skillId: weak, masteryScore: 35, evidenceCount: 5, confidence: 0.5 },
    ];
    const domain = getDomainMastery(model([], masteries, registry), "reading")!;
    expect(domain.strengths).toContain(readingSkill);
    expect(domain.weaknesses).toContain(weak);
    expect(domain.masteryScore).toBe(60);
  });

  it("does not make high-confidence domain claims from sparse coverage", () => {
    const domain = getDomainMastery(model([reading("success", 1)]), "reading")!;
    expect(domain.status).toBe("emerging");
    expect(domain.confidence).toBeLessThan(0.01);
  });

  it("exposes unresolved reading confusions", () => {
    const confused = (n: number) => {
      const value = reading("incorrect", n, "reading.letter.uppercase.B");
      if (value.activityType === "reading_pronunciation")
        value.metadata.confusedWithSkillId = "reading.letter.uppercase.D";
      return value;
    };
    expect(model([confused(1), confused(2)]).signals.unresolvedConfusions[0].skillIds).toEqual([
      "reading.letter.lowercase.b",
      "reading.letter.lowercase.d",
    ]);
  });

  it("orders longitudinal history deterministically", () => {
    const result = getMasteryHistory([reading("success", 2), reading("incorrect", 1)]);
    expect(result.map((event) => event.occurredAt)).toEqual(
      [...result.map((event) => event.occurredAt)].sort(),
    );
    expect(result.every((event) => event.attemptId && event.reason)).toBe(true);
  });

  it("returns identical output for identical evidence and asOf", () => {
    const attempts = [reading("success", 1), reading("incorrect", 2)];
    expect(model(attempts)).toEqual(model([...attempts]));
  });

  it("never includes evidence supplied for another student", () => {
    const source = reading("success", 1);
    if (source.activityType !== "reading_pronunciation") throw new Error("invalid fixture");
    const other: LearningAttempt = {
      ...source,
      studentId: "00000000-0000-4000-8000-000000000002",
      skillId: "reading.letter.uppercase.Z" as const,
    };
    const result = model([other]);
    expect(result.history).toEqual([]);
    expect(getSkillMastery(result, other.skillId)?.status).toBe("not_assessed");
  });

  it("supports the Reading curriculum registry", () => {
    const concept = getConceptMastery(
      model([reading("success", 1)]),
      "uppercase_letter_recognition",
    )!;
    expect(concept.domain).toBe("reading");
    expect(concept.totalKnownSkillCount).toBe(26);
  });

  it("supports the Writing curriculum registry", () => {
    const concept = getConceptMastery(
      model([writing("success", 1)]),
      "uppercase_letter_formation",
    )!;
    expect(concept.domain).toBe("writing");
    expect(concept.assessedSkillCount).toBe(1);
  });

  it("supports a future Math registry without model changes", () => {
    const skillId = "math.addition.within_10" as CanonicalSkillId;
    const registry = createMasteryRegistry([
      { conceptId: "addition", domain: "math", skillIds: [skillId] },
    ]);
    const mastery: StudentSkillMastery = {
      studentId,
      skillId,
      domain: "math",
      masteryScore: 72,
      attemptCount: 4,
      successfulAttemptCount: 3,
      evidenceCount: 4,
      confidence: 0.4,
      lastAttemptAt: asOf,
      lastSuccessAt: asOf,
      updatedAt: asOf,
    };
    expect(getDomainMastery(model([], [mastery], registry), "math")).toMatchObject({
      domain: "math",
      masteryScore: 72,
    });
  });

  it("reports response-time patterns, low evidence, and stale evidence", () => {
    const oldAsOf = "2027-01-12T12:00:00.000Z";
    const result = getChildMasteryModel({
      studentId,
      attempts: [reading("success", 1), reading("success", 2)],
      masteries: derive([reading("success", 1), reading("success", 2)]),
      registry: DEFAULT_MASTERY_REGISTRY,
      asOf: oldAsOf,
    });
    expect(getSkillMastery(result, readingSkill)?.responseTimePattern).toBe("fast");
    expect(result.signals.lowEvidenceSkills).toContain(readingSkill);
    expect(result.signals.staleSkills).toContain(readingSkill);
  });

  it("rejects cross-domain and duplicate concept registrations", () => {
    expect(() =>
      createMasteryRegistry([{ conceptId: "bad", domain: "reading", skillIds: [writingSkill] }]),
    ).toThrow();
    expect(() =>
      createMasteryRegistry([
        { conceptId: "same", domain: "reading", skillIds: [readingSkill] },
        { conceptId: "same", domain: "reading", skillIds: [readingSkill] },
      ]),
    ).toThrow();
    expect(() =>
      createMasteryRegistry([{ conceptId: "empty", domain: "math", skillIds: [] }]),
    ).toThrow();
  });
});
