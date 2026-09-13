import { describe, expect, it } from "vitest";
import type { ChildMasteryModel } from "../mastery/types";
import {
  createSkillGraph,
  getAllPrerequisites,
  getBlockedSkills,
  getDependents,
  getDescendants,
  getDirectPrerequisites,
  getNextPrerequisiteToStrengthen,
  getPrerequisiteGaps,
  getReadiness,
  getSkill,
  getSkillsUnlockedAfterMastery,
  getUnlockedSkills,
  SKILL_READINESS_THRESHOLDS,
  SkillGraphValidationError,
  validateSkillGraph,
  skillGraphFromCandidates,
  type PrerequisiteMasteryState,
  type SkillDefinition,
} from "./prerequisites";
import { DEFAULT_SKILL_GRAPH } from "./skillGraphRegistry";
import { getWritingItems } from "../writing";
import { writingCandidates } from "./skills";
import { selectNextContent } from "./selector";
import type { AdaptiveCandidate, CanonicalSkillId, LearningDomain } from "./types";

const A = "math.number_recognition" as CanonicalSkillId;
const B = "math.counting" as CanonicalSkillId;
const C = "math.quantity_comparison" as CanonicalSkillId;
const D = "math.addition_foundations" as CanonicalSkillId;

function definition(
  skillId: CanonicalSkillId,
  prerequisites: CanonicalSkillId[] = [],
  order = 1,
  overrides: Partial<SkillDefinition> = {},
): SkillDefinition {
  const domain = skillId.split(".")[0] as LearningDomain;
  return {
    skillId,
    name: skillId.split(".").at(-1)!,
    domain,
    conceptId: `${domain}.test`,
    level: "foundation",
    prerequisiteSkillIds: prerequisites,
    order,
    difficulty: order,
    ...overrides,
  };
}

const chain = () =>
  createSkillGraph([
    definition(A, [], 1),
    definition(B, [A], 2),
    definition(C, [B], 3),
    definition(D, [B, C], 4),
  ]);

function state(
  skillId: CanonicalSkillId,
  masteryScore = 80,
  evidenceCount = 3,
  confidence = 0.6,
  effectiveMastery: number | null = masteryScore,
): PrerequisiteMasteryState {
  return { skillId, masteryScore, evidenceCount, confidence, effectiveMastery };
}

function model(states: PrerequisiteMasteryState[], reviewMastery = new Map<string, number>()) {
  return {
    studentId: "student",
    generatedAt: "2026-09-13T00:00:00.000Z",
    skills: states.map((item) => ({
      skillId: item.skillId,
      domain: item.skillId.split(".")[0] as LearningDomain,
      masteryScore: item.masteryScore,
      evidenceCount: item.evidenceCount,
      confidence: item.confidence ?? 0,
      status: "developing",
      lastAttemptAt: null,
      lastSuccessAt: null,
      trend: "stable",
      recentAttemptCount: item.evidenceCount,
      assistanceDependence: 0,
      sufficientEvidence: item.evidenceCount > 0,
      responseTimePattern: "typical",
    })),
    reviews: states.map((item) => ({
      skillId: item.skillId,
      effectiveMastery: reviewMastery.get(item.skillId) ?? item.effectiveMastery ?? item.masteryScore ?? 0,
      state: "fresh",
    })),
    concepts: [],
    domains: [],
    history: [],
    signals: {
      unresolvedConfusions: [], repeatedIncorrect: [], retryDependence: [],
      activeConfusions: [], recentlyResolvedConfusions: [], recurringConfusions: [],
      assistedSuccessDependence: [], technicalFailureCount: 0, unmeasuredAttemptCount: 0,
      recentImprovement: [], recentRegression: [], responseTimePatterns: [], lowEvidenceSkills: [],
      staleSkills: [], dueReviews: [], overdueReviews: [], retentionRisk: [],
      recentlyStrengthened: [], relearning: [],
    },
  } as unknown as ChildMasteryModel;
}

function candidate(skillId: CanonicalSkillId, order: number): AdaptiveCandidate {
  return {
    activityId: `activity-${order}`,
    skillId,
    domain: "math",
    activityType: "math_practice",
    order,
    sequenceIndex: order,
    difficulty: order,
    conceptId: "math.test",
    contentType: "practice",
    prerequisiteIds: [],
    reviewEligible: true,
    remediationEligible: false,
  };
}

describe("canonical skill and prerequisite graph", () => {
  it.each([
    { masteryScore: NaN }, { masteryScore: Infinity }, { masteryScore: 101 },
    { effectiveMastery: NaN }, { effectiveMastery: Infinity },
    { evidenceCount: NaN }, { evidenceCount: Infinity },
    { confidence: NaN }, { confidence: Infinity }, { confidence: 2 },
  ])("rejects invalid canonical evidence %j", (invalid) => {
    expect(getReadiness(chain(), B, [{ ...state(A), ...invalid }]).status).toBe("INSUFFICIENT_EVIDENCE");
  });

  it("does not synthesize missing confidence or replace explicitly unknown retention", () => {
    expect(getReadiness(chain(), B, [{ ...state(A), confidence: undefined }]).status).toBe("INSUFFICIENT_EVIDENCE");
    expect(getReadiness(chain(), B, [{ ...state(A), effectiveMastery: null }]).status).toBe("NOT_READY");
  });

  it("rejects invalid raw graphs at query boundaries", () => {
    const invalid = { skills: [definition(B, [A])] };
    expect(() => getReadiness(invalid, B, [])).toThrow(SkillGraphValidationError);
    expect(() => getDirectPrerequisites(invalid, B)).toThrow(SkillGraphValidationError);
    expect(() => getDependents(invalid, A)).toThrow(SkillGraphValidationError);
    const cycle = { skills: [definition(A, [B]), definition(B, [A])] };
    expect(() => getAllPrerequisites(cycle, A)).toThrow(SkillGraphValidationError);
    expect(() => getDescendants(cycle, A)).toThrow(SkillGraphValidationError);
  });

  it("reports malformed graph containers, null activities, and invalid cross-domain opt-ins", () => {
    expect(validateSkillGraph(null as never).valid).toBe(false);
    expect(validateSkillGraph([definition(A, [], 1, { activities: [null as never] })]).valid).toBe(false);
    expect(validateSkillGraph([definition(A, [], 1, { allowCrossDomainPrerequisites: "false" as never })]).valid).toBe(false);
  });
  it("handles a skill with no prerequisites", () => {
    const graph = createSkillGraph([definition(A)]);
    expect(getReadiness(graph, A, [])).toMatchObject({ status: "READY", reason: "no_prerequisites" });
  });

  it("returns direct prerequisites", () => {
    expect(getDirectPrerequisites(chain(), D).map((skill) => skill.skillId)).toEqual([B, C]);
  });

  it("returns a full multi-level chain ancestor-first without duplicates", () => {
    expect(getAllPrerequisites(chain(), D).map((skill) => skill.skillId)).toEqual([A, B, C]);
  });

  it("returns direct dependents and all descendants", () => {
    expect(getDependents(chain(), B).map((skill) => skill.skillId)).toEqual([C, D]);
    expect(getDescendants(chain(), A).map((skill) => skill.skillId)).toEqual([B, C, D]);
  });

  it("distinguishes mastered, weak, and missing prerequisite evidence", () => {
    const readiness = getReadiness(chain(), D, [state(A), state(B, 10)]);
    expect(readiness).toMatchObject({
      status: "INSUFFICIENT_EVIDENCE",
      mastered: [A],
      weak: [B],
      missing: [C],
    });
    expect(readiness.gaps.map((gap) => gap.reason)).toEqual([
      "weak_mastery",
      "missing_evidence",
    ]);
  });

  it("reports weak complete evidence as NOT_READY", () => {
    expect(getReadiness(chain(), B, [state(A, 20)]).status).toBe("NOT_READY");
  });

  it("treats sparse evidence conservatively", () => {
    expect(getReadiness(chain(), B, [state(A, 100, 0, 1)]).status).toBe("INSUFFICIENT_EVIDENCE");
  });

  it("uses confidence from the Child Mastery Model", () => {
    const low = SKILL_READINESS_THRESHOLDS.minimumConfidence / 2;
    expect(getReadiness(chain(), B, model([state(A, 100, 4, low)])).status).toBe("INSUFFICIENT_EVIDENCE");
  });

  it("uses effective mastery without recalculating stored mastery", () => {
    const learner = model([state(A, 95, 5, 0.8)], new Map([[A, 20]]));
    expect(getReadiness(chain(), B, learner)).toMatchObject({ status: "NOT_READY", weak: [A] });
    expect(learner.skills[0].masteryScore).toBe(95);
  });

  it("does not let high effective mastery hide weak stored mastery", () => {
    const learner = model([state(A, 20, 5, 0.8)], new Map([[A, 90]]));
    expect(getReadiness(chain(), B, learner).gaps[0].reason).toBe("weak_mastery");
  });

  it("returns UNKNOWN for an unknown target", () => {
    expect(getReadiness(chain(), "math.unknown" as CanonicalSkillId, [])).toMatchObject({
      status: "UNKNOWN",
      reason: "unknown_target_skill",
    });
  });

  it("returns structured prerequisite gaps", () => {
    expect(getPrerequisiteGaps(chain(), C, [state(A)]).map((gap) => gap.skillId)).toEqual([B]);
  });

  it("calculates unlocked and blocked skills", () => {
    const graph = chain();
    expect(getUnlockedSkills(graph, [state(A)]).map((skill) => skill.skillId)).toEqual([A, B]);
    expect(getBlockedSkills(graph, [state(A)]).map((item) => item.targetSkillId)).toEqual([C, D]);
  });

  it("chooses the ready leaf to strengthen first", () => {
    expect(getNextPrerequisiteToStrengthen(chain(), C, [])?.skillId).toBe(A);
  });

  it("calculates what becomes available after mastery", () => {
    expect(getSkillsUnlockedAfterMastery(chain(), A, []).map((skill) => skill.skillId)).toEqual([B]);
  });

  it("rejects a nonexistent prerequisite", () => {
    const result = validateSkillGraph([definition(B, [A])]);
    expect(result.errors.map((error) => error.code)).toContain("missing_prerequisite");
  });

  it("rejects self-dependencies", () => {
    expect(validateSkillGraph([definition(A, [A])]).errors.map((error) => error.code)).toContain("self_dependency");
  });

  it("detects a two-node cycle", () => {
    const result = validateSkillGraph([definition(A, [B]), definition(B, [A])]);
    expect(result.errors.map((error) => error.code)).toContain("circular_dependency");
  });

  it("detects a longer cycle", () => {
    const result = validateSkillGraph([
      definition(A, [C]), definition(B, [A]), definition(C, [B]),
    ]);
    expect(result.errors.map((error) => error.code)).toContain("circular_dependency");
  });

  it("rejects duplicate skills and duplicate prerequisite edges", () => {
    const result = validateSkillGraph([
      definition(A), definition(A), definition(B, [A, A]),
    ]);
    expect(result.errors.map((error) => error.code)).toEqual(expect.arrayContaining([
      "duplicate_skill_id", "duplicate_prerequisite_edge",
    ]));
  });

  it("rejects malformed skills with clear errors", () => {
    const bad = definition(A, [], 1, { name: "" });
    expect(() => createSkillGraph([bad])).toThrow(SkillGraphValidationError);
    expect(validateSkillGraph([bad]).errors[0].message).toContain("malformed");
  });

  it("reports malformed prerequisite collections without crashing", () => {
    const bad = { ...definition(A), prerequisiteSkillIds: {} } as unknown as SkillDefinition;
    expect(validateSkillGraph([bad])).toMatchObject({
      valid: false,
      errors: [{ code: "malformed_skill" }],
    });
  });

  it("rejects cross-domain dependencies unless explicitly allowed", () => {
    const reading = "reading.letter.uppercase.A" as CanonicalSkillId;
    const rejected = validateSkillGraph([definition(A), definition(reading, [A])]);
    expect(rejected.errors.map((error) => error.code)).toContain("cross_domain_dependency");
    expect(validateSkillGraph([
      definition(A), definition(reading, [A], 2, { allowCrossDomainPrerequisites: true }),
    ]).valid).toBe(true);
  });

  it("is deterministic regardless of definition input order", () => {
    const forward = createSkillGraph([definition(A), definition(B, [A]), definition(C, [B])]);
    const reverse = createSkillGraph([definition(C, [B]), definition(B, [A]), definition(A)]);
    expect(getAllPrerequisites(forward, C).map((skill) => skill.skillId)).toEqual(
      getAllPrerequisites(reverse, C).map((skill) => skill.skillId),
    );
  });
});

describe("configured graph integrations", () => {
  it("rejects explicit edges that erase authored dependencies", () => {
    const candidates = [candidate(A, 1), { ...candidate(B, 2), prerequisiteIds: [A] }];
    expect(() => skillGraphFromCandidates(candidates, [{ skillId: B, prerequisiteSkillIds: [] }]))
      .toThrow("conflicting prerequisite definitions");
  });

  it("normalizes activity variants independently of input order", () => {
    const candidates = [candidate(A, 1), { ...candidate(A, 2), contentType: "advanced" }];
    expect(skillGraphFromCandidates(candidates)).toEqual(skillGraphFromCandidates([...candidates].reverse()));
  });
  it("gives selector candidates and the canonical graph identical Writing prerequisite edges", () => {
    const graph = skillGraphFromCandidates(writingCandidates(getWritingItems()));
    for (const item of getWritingItems()) {
      expect(getDirectPrerequisites(graph, item.skillId).map((s) => s.skillId)).toEqual(
        getDirectPrerequisites(DEFAULT_SKILL_GRAPH, item.skillId).map((s) => s.skillId),
      );
    }
    expect(getReadiness(graph, "writing.word.cat", []).status).toBe("INSUFFICIENT_EVIDENCE");
  });
  it("contains valid Reading chains and activity relationships", () => {
    expect(validateSkillGraph(DEFAULT_SKILL_GRAPH).valid).toBe(true);
    const word = "reading.word.cvc.cat" as CanonicalSkillId;
    expect(getAllPrerequisites(DEFAULT_SKILL_GRAPH, word).map((skill) => skill.skillId)).toEqual(
      expect.arrayContaining([
        "reading.letter.uppercase.C", "reading.letter.lowercase.c", "reading.sound.c",
        "reading.blend.cat",
      ]),
    );
    expect(getSkill(DEFAULT_SKILL_GRAPH, word)?.activities?.[0].activityId).toBe("word-cat");
  });

  it("contains Writing word prerequisites without changing support-level activities", () => {
    const word = "writing.word.cat" as CanonicalSkillId;
    expect(getDirectPrerequisites(DEFAULT_SKILL_GRAPH, word).map((skill) => skill.skillId)).toEqual([
      "writing.letter.uppercase.A", "writing.letter.uppercase.C", "writing.letter.uppercase.T",
    ]);
    expect(getSkill(DEFAULT_SKILL_GRAPH, "writing.letter.uppercase.A")?.activities).toHaveLength(4);
  });

  it("supports a future Math graph by configuration only", () => {
    const graph = chain();
    expect(getSkill(graph, D)).toMatchObject({ domain: "math", conceptId: "math.test" });
    expect(getNextPrerequisiteToStrengthen(graph, D, [state(A)])?.skillId).toBe(B);
  });

  it("makes Adaptive Content Selection consume graph readiness", () => {
    const candidates = [candidate(A, 1), candidate(B, 2), candidate(C, 3)];
    const graph = createSkillGraph([
      definition(A, [], 1), definition(B, [A], 2), definition(C, [B], 3),
    ]);
    const selection = selectNextContent({
      mode: "PREREQUISITE",
      currentSkillId: C,
      currentActivityId: "activity-3",
      candidates,
      skillGraph: graph,
      masteryModel: model([state(A), state(B, 10), state(C, 80)]),
      recentHistory: [],
      asOf: "2026-09-13T00:00:00.000Z",
    });
    expect(selection).toMatchObject({ candidate: { skillId: B }, reason: "prerequisite_gap" });
  });

  it("does not let an overdue review bypass prerequisite readiness", () => {
    const candidates = [candidate(A, 1), candidate(B, 2), candidate(C, 3)];
    const graph = createSkillGraph([
      definition(A, [], 1), definition(B, [A], 2), definition(C, [B], 3),
    ]);
    const learner = model([state(A), state(B, 10), state(C)]);
    learner.reviews.find((review) => review.skillId === C)!.state = "overdue";
    const selection = selectNextContent({
      mode: "REVIEW", currentSkillId: C, currentActivityId: "activity-3", candidates,
      skillGraph: graph, masteryModel: learner, recentHistory: [],
      asOf: "2026-09-13T00:00:00.000Z",
    });
    expect(selection.candidate.skillId).toBe(B);
  });

  it("keeps confusion signals separate from prerequisite edges", () => {
    const learner = model([state(A), state(B)]);
    learner.signals.unresolvedConfusions = [{
      sourceSkillId: A, confusedWithSkillId: B, domain: "math", state: "emerging",
      severity: "low", confidence: 0.67, skillIds: [A, B], evidenceCount: 2,
      incorrectCount: 2, recoveryCount: 0, firstObservedAt: "2026-09-12T00:00:00.000Z",
      lastObservedAt: "2026-09-12T00:00:00.000Z", lastUpdatedAt: "2026-09-12T00:00:00.000Z",
      resolvedAt: null, active: true, resolved: false, recurring: false, recurrenceCount: 0,
      recentlyResolved: false, recentEvidence: [],
      remediation: { targetSkillIds: [A, B], activityIds: [] }, reason: "Test confusion",
    }];
    expect(getDirectPrerequisites(chain(), A)).toEqual([]);
    expect(getReadiness(chain(), B, learner).status).toBe("READY");
  });

  it("keeps sequential mode stable even when a supplied graph is invalid", () => {
    const candidates = [candidate(A, 1), candidate(B, 2)];
    const invalid = { skills: [definition(B, ["math.missing" as CanonicalSkillId])] };
    const first = selectNextContent({
      mode: "SEQUENTIAL", currentSkillId: A, currentActivityId: "activity-1", candidates,
      skillGraph: invalid, masteryModel: null, recentHistory: [],
      asOf: "2026-09-13T00:00:00.000Z",
    });
    const second = selectNextContent({
      mode: "SEQUENTIAL", currentSkillId: A, currentActivityId: "activity-1", candidates,
      skillGraph: invalid, masteryModel: null, recentHistory: [],
      asOf: "2026-09-13T00:00:00.000Z",
    });
    expect(first).toEqual(second);
    expect(first).toMatchObject({ candidate: { skillId: B }, reason: "sequential_next" });
  });

  it("fails safely with structured errors when adaptive selection receives an invalid graph", () => {
    const candidates = [candidate(A, 1), candidate(B, 2)];
    const selection = selectNextContent({
      mode: "ADAPTIVE", currentSkillId: A, currentActivityId: "activity-1", candidates,
      skillGraph: { skills: [definition(B, ["math.missing" as CanonicalSkillId])] },
      masteryModel: model([state(A), state(B)]), recentHistory: [],
      asOf: "2026-09-13T00:00:00.000Z",
    });
    expect(selection).toMatchObject({ reason: "fallback_static_order", fallbackUsed: true });
    expect(selection.validationErrors?.[0]).toContain("missing prerequisite");
  });
});
