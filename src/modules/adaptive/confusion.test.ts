import { describe, expect, it } from "vitest";
import { getChildMasteryModel } from "../mastery/model";
import {
  createReadingAttempt,
  createReadingDiscriminationAttempt,
  createWritingAttempt,
  finalizeLearningAttempt,
} from "./attempts";
import {
  detectConfusions,
  explainConfusion,
  getActiveConfusions,
  getBidirectionalConfusions,
  getConfusionSeverity,
  getConfusionState,
  getRemediationTargets,
  type ConfusionRelationship,
} from "./confusion";
import { createSkillGraph } from "./prerequisites";
import type { LearningAttempt, MathSkillId, ReadingSkillId } from "./types";

const STUDENT = "student-confusion-test";
const B = "reading.letter.lowercase.b" as const;
const D = "reading.letter.lowercase.d" as const;

function instant(index: number): string {
  return `2026-09-14T10:00:${String(index).padStart(2, "0")}.000Z`;
}

function mismatch(
  source: ReadingSkillId,
  response: ReadingSkillId,
  index: number,
  input: { category?: "learning" | "review"; technical?: boolean; manual?: boolean; aborted?: boolean } = {},
): LearningAttempt {
  const sourceText = source.split(".").at(-1)!;
  const responseText = response.split(".").at(-1)!;
  return finalizeLearningAttempt(
    createReadingAttempt({
      skillId: source,
      expectedText: sourceText,
      transcript: input.technical ? null : responseText,
      matchType: input.manual || input.aborted ? "unmeasured" : "no_match",
      provider: input.manual ? "manual" : "sarvam",
      technicalFailureReason: input.technical ? "transcription" : undefined,
      aborted: input.aborted,
      confusedWithSkillId: response,
      category: input.category,
      attemptNumber: 1,
      startedAt: instant(index),
      completedAt: instant(index),
      responseTimeMs: input.technical ? null : 500,
    }),
    STUDENT,
    `reading-${index}`,
    instant(index),
  );
}

function recover(index: number, selected: "b" | "d" = index % 2 ? "b" : "d"): LearningAttempt {
  return finalizeLearningAttempt(
    createReadingDiscriminationAttempt({
      activityId: selected === "b" ? "reading.discrimination.b_d.01" : "reading.discrimination.b_d.02",
      targetSkillIds: [B, D],
      prompt: `Tap ${selected}`,
      choices: ["b", "d"],
      correctChoice: selected,
      selectedChoice: selected,
      attemptNumber: 1,
      startedAt: instant(index),
      completedAt: instant(index),
      responseTimeMs: 400,
    }),
    STUDENT,
    `recovery-${index}`,
    instant(index),
  );
}

function genericAttempt(
  sourceSkillId: MathSkillId,
  confusedWithSkillId: MathSkillId,
  index: number,
  category: "learning" | "review" = "learning",
): LearningAttempt {
  return {
    id: `math-${index}`,
    studentId: STUDENT,
    skillId: sourceSkillId,
    domain: "math",
    activityType: "math_symbol_choice",
    startedAt: instant(index),
    completedAt: instant(index),
    responseTimeMs: 300,
    success: false,
    attemptNumber: 1,
    assistanceLevel: "none",
    outcome: "incorrect",
    createdAt: instant(index),
    metadata: { kind: "math", category, confusedWithSkillId },
  };
}

describe("canonical confusion evidence", () => {
  it("retains one mistake as isolated without activating persistent confusion", () => {
    const attempt = mismatch(B, D, 1);
    expect(detectConfusions([attempt])).toEqual([]);
    expect(getConfusionState([attempt], B, D)).toMatchObject({
      state: "isolated",
      active: false,
      incorrectCount: 1,
    });
  });

  it("moves repeated evidence through emerging and confirmed thresholds", () => {
    const attempts = [mismatch(B, D, 1), mismatch(B, D, 2), mismatch(B, D, 3)];
    expect(detectConfusions(attempts.slice(0, 2))[0]).toMatchObject({
      state: "emerging",
      active: true,
      incorrectCount: 2,
      severity: "low",
    });
    expect(detectConfusions(attempts)[0]).toMatchObject({
      state: "confirmed",
      active: true,
      incorrectCount: 3,
      severity: "moderate",
    });
  });

  it("keeps b→d separate from d→b and supports a derived bidirectional view", () => {
    const attempts = [
      mismatch(B, D, 1), mismatch(B, D, 2),
      mismatch(D, B, 3), mismatch(D, B, 4),
    ];
    const signals = detectConfusions(attempts);
    expect(signals.map((signal) => `${signal.sourceSkillId}->${signal.confusedWithSkillId}`)).toEqual([
      `${B}->${D}`,
      `${D}->${B}`,
    ]);
    expect(getConfusionState(attempts, B, D)?.incorrectCount).toBe(2);
    expect(getConfusionState(attempts, D, B)?.incorrectCount).toBe(2);
    expect(getBidirectionalConfusions(signals)).toHaveLength(1);
  });

  it.each([
    ["reading.letter.lowercase.b", "reading.letter.lowercase.p"],
    ["reading.letter.lowercase.m", "reading.letter.lowercase.n"],
  ] as const)("supports the registered %s→%s Reading relationship", (source, response) => {
    expect(detectConfusions([mismatch(source, response, 1), mismatch(source, response, 2)]))
      .toHaveLength(1);
  });

  it("ignores unregistered responses and relationships with unknown graph skills", () => {
    const unregistered = "reading.letter.lowercase.z" as ReadingSkillId;
    expect(detectConfusions([mismatch(B, unregistered, 1), mismatch(B, unregistered, 2)]))
      .toEqual([]);
    const relationship: ConfusionRelationship = {
      sourceSkillId: "math.digit.6",
      confusedWithSkillId: "math.digit.9",
      domain: "math",
    };
    const graph = createSkillGraph([{
      skillId: "math.digit.6", name: "6", domain: "math", conceptId: "math.digits",
      level: "symbol", prerequisiteSkillIds: [],
    }]);
    const attempts = [
      genericAttempt("math.digit.6", "math.digit.9", 1),
      genericAttempt("math.digit.6", "math.digit.9", 2),
    ];
    expect(detectConfusions(attempts, { relationships: [relationship], skillGraph: graph }))
      .toEqual([]);
  });

  it("filters technical, manual, aborted, and malformed speech evidence", () => {
    const malformed = mismatch(B, D, 4);
    if (malformed.metadata.kind !== "reading") throw new Error("Expected Reading metadata");
    malformed.metadata.transcript = "";
    const history = [
      mismatch(B, D, 1, { technical: true }),
      mismatch(B, D, 2, { manual: true }),
      mismatch(B, D, 3, { aborted: true }),
      malformed,
    ];
    expect(detectConfusions(history)).toEqual([]);
    expect(getConfusionState(history, B, D)).toBeNull();
  });

  it("deduplicates outbox replays and rejects conflicting duplicate evidence", () => {
    const first = mismatch(B, D, 1);
    const second = mismatch(B, D, 2);
    expect(detectConfusions([first, first, second])[0]?.incorrectCount).toBe(2);
    expect(() => detectConfusions([first, { ...first, outcome: "technical_failure" }]))
      .toThrow(/Conflicting duplicate/);
  });

  it("uses real review errors but ignores technical review failures", () => {
    expect(detectConfusions([
      mismatch(B, D, 1, { category: "review" }),
      mismatch(B, D, 2, { category: "review" }),
      mismatch(B, D, 3, { category: "review", technical: true }),
    ])[0]?.incorrectCount).toBe(2);
  });
});

describe("confusion recovery and explainability", () => {
  const errors = [mismatch(B, D, 1), mismatch(B, D, 2), mismatch(B, D, 3)];

  it("moves through improving to resolved without erasing history", () => {
    const improving = detectConfusions([...errors, recover(4)])[0];
    expect(improving).toMatchObject({ state: "improving", active: true, recoveryCount: 1 });
    const resolved = detectConfusions([...errors, recover(4), recover(5), recover(6)], {
      asOf: instant(7),
    })[0];
    expect(resolved).toMatchObject({
      state: "resolved",
      active: false,
      resolved: true,
      recentlyResolved: true,
      incorrectCount: 3,
      recoveryCount: 3,
      evidenceCount: 6,
    });
    expect(resolved.recentEvidence).toHaveLength(6);
  });

  it("does not turn an isolated mistake into a resolved confusion through later practice", () => {
    const history = [mismatch(B, D, 1), recover(2), recover(3), recover(4)];
    expect(detectConfusions(history)).toEqual([]);
    expect(getConfusionState(history, B, D)).toMatchObject({
      state: "isolated",
      active: false,
      resolved: false,
      incorrectCount: 1,
      recoveryCount: 0,
      evidenceCount: 1,
    });
  });

  it("reactivates deterministically when confusion recurs after resolution", () => {
    const history = [...errors, recover(4), recover(5), recover(6), mismatch(B, D, 7)];
    expect(detectConfusions(history)[0]).toMatchObject({
      state: "confirmed",
      active: true,
      recurring: true,
      recurrenceCount: 1,
      incorrectCount: 4,
      recoveryCount: 0,
    });
  });

  it("calculates configurable severity and exposes stable remediation/explanation APIs", () => {
    const signal = detectConfusions(errors, { thresholds: { highSeverityEvidence: 3 } })[0];
    expect(getConfusionSeverity(signal)).toBe("high");
    expect(getActiveConfusions([signal])).toEqual([signal]);
    expect(getRemediationTargets(signal)).toEqual([B, D]);
    expect(explainConfusion(signal)).toMatchObject({
      sourceSkillId: B,
      confusedWithSkillId: D,
      state: "confirmed",
      severity: "high",
      evidenceCount: 3,
    });
  });

  it("is deterministic for reordered histories and identical timestamps", () => {
    const sameTimeA = mismatch(B, D, 1);
    const sameTimeB = { ...mismatch(B, D, 2), completedAt: instant(1), startedAt: instant(1) };
    expect(detectConfusions([sameTimeB, sameTimeA])).toEqual(
      detectConfusions([sameTimeA, sameTimeB]),
    );
  });

  it("exposes recently resolved and recurring views through Child Mastery Model", () => {
    const registry = {
      concepts: [{ conceptId: "reading.letters", domain: "reading" as const, skillIds: [B, D] }],
    };
    const resolvedAttempts = [...errors, recover(4), recover(5), recover(6)];
    const resolvedModel = getChildMasteryModel({
      studentId: STUDENT,
      attempts: resolvedAttempts,
      masteries: [],
      registry,
      asOf: instant(7),
    });
    expect(resolvedModel.signals.activeConfusions).toEqual([]);
    expect(resolvedModel.signals.recentlyResolvedConfusions[0]).toMatchObject({
      sourceSkillId: B,
      state: "resolved",
    });

    const recurringModel = getChildMasteryModel({
      studentId: STUDENT,
      attempts: [...resolvedAttempts, mismatch(B, D, 7)],
      masteries: [],
      registry,
      asOf: instant(8),
    });
    expect(recurringModel.signals.recurringConfusions[0]).toMatchObject({
      sourceSkillId: B,
      recurring: true,
      active: true,
    });
  });
});

describe("domain-agnostic integration", () => {
  const SIX = "math.digit.6" as const;
  const NINE = "math.digit.9" as const;
  const relationship: ConfusionRelationship = {
    sourceSkillId: SIX,
    confusedWithSkillId: NINE,
    domain: "math",
    conceptId: "math.digit.orientation",
    context: "digit orientation",
    remediationActivityIds: ["math.discrimination.6_9"],
  };
  const graph = createSkillGraph([
    { skillId: SIX, name: "6", domain: "math", conceptId: "math.digits", level: "symbol", prerequisiteSkillIds: [] },
    { skillId: NINE, name: "9", domain: "math", conceptId: "math.digits", level: "symbol", prerequisiteSkillIds: [] },
  ]);
  const attempts = [genericAttempt(SIX, NINE, 1), genericAttempt(SIX, NINE, 2)];

  it("detects a future Math relationship by registry without Reading assumptions", () => {
    expect(detectConfusions(attempts, { relationships: [relationship], skillGraph: graph })[0])
      .toMatchObject({ sourceSkillId: SIX, confusedWithSkillId: NINE, domain: "math", active: true });
  });

  it("exposes the same canonical state through Child Mastery Model without recalculation", () => {
    const model = getChildMasteryModel({
      studentId: STUDENT,
      attempts,
      masteries: [],
      registry: { concepts: [{ conceptId: "math.digits", domain: "math", skillIds: [SIX, NINE] }] },
      asOf: instant(10),
      confusionOptions: { relationships: [relationship], skillGraph: graph },
    });
    expect(model.signals.activeConfusions).toEqual(model.signals.unresolvedConfusions);
    expect(model.signals.activeConfusions[0]).toMatchObject({ sourceSkillId: SIX, severity: "low" });
    expect(model.domains[0].unresolvedConfusions[0].sourceSkillId).toBe(SIX);
  });

  it("does not mutate the canonical prerequisite graph", () => {
    detectConfusions(attempts, { relationships: [relationship], skillGraph: graph });
    expect(graph.skills.every((skill) => skill.prerequisiteSkillIds.length === 0)).toBe(true);
  });

  it("accepts measurable Writing evidence without requiring a new Writing UI flow", () => {
    const source = "writing.letter.uppercase.A" as const;
    const target = "writing.letter.uppercase.B" as const;
    const relationship: ConfusionRelationship = {
      sourceSkillId: source,
      confusedWithSkillId: target,
      domain: "writing",
      context: "letter formation",
    };
    const attempts = [1, 2].map((index) =>
      finalizeLearningAttempt(
        createWritingAttempt({
          skillId: source,
          passed: false,
          attemptNumber: 1,
          startedAt: instant(index),
          completedAt: instant(index),
          responseTimeMs: 800,
          containmentScore: 25,
          coverageScore: 30,
          strokeCount: 2,
          usedDemonstration: false,
          confusedWithSkillId: target,
          confusionContext: "letter formation",
        }),
        STUDENT,
        `writing-${index}`,
        instant(index),
      ),
    );
    expect(detectConfusions(attempts, { relationships: [relationship] })[0]).toMatchObject({
      sourceSkillId: source,
      confusedWithSkillId: target,
      domain: "writing",
      state: "emerging",
    });
  });
});
