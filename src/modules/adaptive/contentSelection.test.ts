import { describe, expect, it } from "vitest";
import { createReadingAttempt, finalizeLearningAttempt } from "./attempts";
import type { AdaptiveSkillReview } from "../review/adaptive";
import type {
  ChildMasteryModel,
  LearningSignals,
  MasteryTrend,
  SkillMasteryView,
} from "../mastery/types";
import { rankCandidates, selectNextContent } from "./selector";
import type {
  AdaptiveCandidate,
  CanonicalSkillId,
  ConfusionSignal,
  LearningAttempt,
  LearningDomain,
  SelectionHistoryEntry,
  StudentSkillMastery,
} from "./types";

const AS_OF = "2026-09-13T12:00:00.000Z";
const STUDENT = "00000000-0000-4000-8000-000000000001";

function activeConfusion(lastObservedAt: string, incorrectCount = 2): ConfusionSignal {
  const sourceSkillId = "reading.letter.lowercase.b";
  const confusedWithSkillId = "reading.letter.lowercase.d";
  return {
    sourceSkillId,
    confusedWithSkillId,
    domain: "reading",
    state: incorrectCount >= 3 ? "confirmed" : "emerging",
    severity: incorrectCount >= 3 ? "moderate" : "low",
    confidence: incorrectCount >= 3 ? 1 : 0.67,
    skillIds: [sourceSkillId, confusedWithSkillId],
    evidenceCount: incorrectCount,
    incorrectCount,
    recoveryCount: 0,
    firstObservedAt: lastObservedAt,
    lastObservedAt,
    lastUpdatedAt: lastObservedAt,
    resolvedAt: null,
    active: true,
    resolved: false,
    recurring: false,
    recurrenceCount: 0,
    recentlyResolved: false,
    recentEvidence: [],
    remediation: { targetSkillIds: [sourceSkillId, confusedWithSkillId], activityIds: [] },
    reason: "Test active confusion",
  };
}

function domainOf(skillId: CanonicalSkillId): LearningDomain {
  return skillId.split(".")[0] as LearningDomain;
}

function candidate(
  activityId: string,
  skillId: CanonicalSkillId,
  sequenceIndex: number,
  overrides: Partial<AdaptiveCandidate> = {},
): AdaptiveCandidate {
  const domain = domainOf(skillId);
  return {
    activityId,
    skillId,
    conceptId: `${domain}.test`,
    domain,
    difficulty: 1,
    prerequisiteIds: [],
    contentType: `${domain}_practice`,
    sequenceIndex,
    order: sequenceIndex,
    activityType:
      domain === "reading"
        ? "reading_pronunciation"
        : domain === "writing"
          ? "writing_trace"
          : "math_number_recognition",
    reviewEligible: true,
    remediationEligible: false,
    ...overrides,
  };
}

function skill(
  skillId: CanonicalSkillId,
  masteryScore: number | null,
  evidenceCount = masteryScore === null ? 0 : 3,
  confidence = evidenceCount ? 0.8 : 0,
  trend: MasteryTrend = evidenceCount > 1 ? "stable" : "insufficient_evidence",
): SkillMasteryView {
  return {
    skillId,
    domain: domainOf(skillId),
    masteryScore,
    evidenceCount,
    confidence,
    status: masteryScore === null ? "not_assessed" : masteryScore < 45 ? "emerging" : "developing",
    lastAttemptAt: evidenceCount ? "2026-09-12T12:00:00.000Z" : null,
    lastSuccessAt: evidenceCount ? "2026-09-12T12:00:00.000Z" : null,
    trend,
    recentAttemptCount: evidenceCount,
    assistanceDependence: 0,
    sufficientEvidence: evidenceCount >= 3,
    responseTimePattern: "typical",
  };
}

function review(
  skillId: CanonicalSkillId,
  state: AdaptiveSkillReview["state"],
  effectiveMastery = 80,
): AdaptiveSkillReview {
  return {
    skillId,
    state,
    nextReviewAt: "2026-09-13T00:00:00.000Z",
    intervalDays: 1,
    storedMastery: 80,
    effectiveMastery,
    retentionConfidence: 0.7,
    retentionRisk: state === "fresh" ? 0 : 0.3,
    priority: state === "overdue" ? 80 : 40,
    trend: state === "relearning" ? "declining" : "stable",
    recentlyStrengthened: false,
    history: [],
    reasons: [],
  };
}

const emptySignals = (): LearningSignals => ({
  unresolvedConfusions: [],
  activeConfusions: [],
  recentlyResolvedConfusions: [],
  recurringConfusions: [],
  repeatedIncorrect: [],
  retryDependence: [],
  assistedSuccessDependence: [],
  technicalFailureCount: 0,
  unmeasuredAttemptCount: 0,
  recentImprovement: [],
  recentRegression: [],
  responseTimePatterns: [],
  lowEvidenceSkills: [],
  staleSkills: [],
  dueReviews: [],
  overdueReviews: [],
  retentionRisk: [],
  recentlyStrengthened: [],
  relearning: [],
});

function model(input: {
  skills: SkillMasteryView[];
  reviews?: AdaptiveSkillReview[];
  signals?: Partial<LearningSignals>;
}): ChildMasteryModel {
  return {
    studentId: STUDENT,
    generatedAt: AS_OF,
    skills: input.skills,
    concepts: [],
    domains: [],
    history: [],
    reviews: input.reviews ?? [],
    signals: { ...emptySignals(), ...input.signals },
  };
}

function baseInput(candidates: AdaptiveCandidate[], masteryModel: ChildMasteryModel) {
  return {
    asOf: AS_OF,
    currentSkillId: candidates[0].skillId,
    candidates,
    masteryModel,
    recentHistory: [] as LearningAttempt[],
  };
}

describe("architecture review regressions", () => {
  const a = candidate("a", "reading.letter.uppercase.A", 0);
  const b = candidate("b", "reading.letter.uppercase.B", 1);
  const c = candidate("c", "reading.letter.uppercase.C", 2);
  it("preserveSequence uses sequence-compatible content and excludes generic remediation", () => {
    const sequential = [a, b, c].map((item) => ({
      ...item,
      sessionCompatibility: ["SEQUENTIAL" as const],
    }));
    const repair = candidate("repair", "reading.letter.uppercase.A", 0.5, {
      remediationEligible: true,
    });
    expect(
      selectNextContent({
        ...baseInput([...sequential, repair], model({ skills: [] })),
        mode: "ADAPTIVE",
        policy: { preserveSequence: true },
      }).candidate.activityId,
    ).toBe("b");
  });
  it("evidence from another domain cannot disable the sparse-evidence fallback", () => {
    const masteryModel = model({
      skills: [skill(a.skillId, 10, 1), skill("math.counting", 90, 10)],
    });
    expect(
      selectNextContent({ ...baseInput([a, b, c], masteryModel), mode: "ADAPTIVE" }),
    ).toMatchObject({ candidate: b, fallbackUsed: true });
  });
  const evidence = (id: string, completedAt = AS_OF) =>
    finalizeLearningAttempt(
      createReadingAttempt({
        skillId: "reading.letter.uppercase.A",
        activityId: "a",
        expectedText: "A",
        transcript: "A",
        matchType: "match",
        attemptNumber: 1,
        startedAt: completedAt,
        completedAt,
        responseTimeMs: 4000,
      }),
      STUDENT,
      id,
    );

  it.each(["SEQUENTIAL", "ADAPTIVE"] as const)("%s survives corrupt attempt evidence", (mode) => {
    const result = selectNextContent({
      mode,
      asOf: AS_OF,
      currentSkillId: a.skillId,
      candidates: [a, b, c],
      masteries: [],
      recentHistory: [evidence("bad", "invalid")],
    });
    expect(result.candidate).toBe(b);
    expect(result.reason).toBe(mode === "SEQUENTIAL" ? "sequential_next" : "fallback_static_order");
  });
  it("falls back for non-finite or structurally corrupt mastery models", () => {
    for (const masteryModel of [
      model({ skills: [skill(a.skillId, NaN)] }),
      {} as ChildMasteryModel,
    ]) {
      expect(
        selectNextContent({ ...baseInput([a, b, c], masteryModel), mode: "ADAPTIVE" }),
      ).toMatchObject({ candidate: b, fallbackUsed: true });
    }
  });
  it("does not reset to the first item when the activity anchor is unavailable", () => {
    expect(
      selectNextContent({
        ...baseInput([a, b, c], model({ skills: [] })),
        mode: "SEQUENTIAL",
        currentSkillId: b.skillId,
        currentActivityId: "removed-variant",
      }).candidate,
    ).toBe(c);
  });
  it("future evidence cannot change present selection", () => {
    const input = {
      mode: "ADAPTIVE" as const,
      asOf: AS_OF,
      candidates: [a, b, c],
      currentSkillId: a.skillId,
      masteries: [],
      recentHistory: [] as LearningAttempt[],
    };
    expect(
      selectNextContent({
        ...input,
        recentHistory: [evidence("future1", "2099-01-01"), evidence("future2", "2099-01-02")],
      }),
    ).toEqual(selectNextContent(input));
  });
  it("foreign evidence and duplicate IDs cannot change exposure or ranking", () => {
    const masteryModel = model({ skills: [skill(a.skillId, 35), skill(b.skillId, 55)] });
    const input = { ...baseInput([a, b, c], masteryModel), mode: "ADAPTIVE" as const };
    expect(
      selectNextContent({
        ...input,
        recentHistory: [{ ...evidence("foreign"), studentId: "other" }],
      }),
    ).toEqual(selectNextContent(input));
    const first = evidence("first");
    expect(rankCandidates({ ...input, recentHistory: [first, first] })).toEqual(
      rankCandidates({ ...input, recentHistory: [first] }),
    );
  });
  it.each(["due_soon", "due", "overdue"] as const)(
    "prior learning success cannot suppress %s review",
    (state) => {
      const masteryModel = model({
        skills: [skill(a.skillId, 80)],
        reviews: [review(a.skillId, state)],
      });
      expect(
        selectNextContent({
          ...baseInput([a, b, c], masteryModel),
          mode: "REVIEW",
          currentSkillId: b.skillId,
          recentHistory: [evidence("old", "2026-09-10T12:00:00Z")],
        }),
      ).toMatchObject({ candidate: a, reason: "overdue_review" });
    },
  );
  it.each(["ADAPTIVE", "REVIEW", "MIXED"] as const)(
    "%s checks prerequisites of an out-of-sequence review",
    (mode) => {
      const target = { ...a, prerequisiteIds: [b.skillId] };
      const masteryModel = model({
        skills: [skill(a.skillId, 80), skill(b.skillId, 10)],
        reviews: [review(a.skillId, "overdue")],
      });
      expect(
        selectNextContent({
          ...baseInput([target, b, c], masteryModel),
          mode,
          currentSkillId: c.skillId,
        }),
      ).toMatchObject({ candidate: b, reason: "prerequisite_gap" });
    },
  );
  it("disabled review interruptions cannot re-enter through effective-mastery scoring", () => {
    const masteryModel = model({
      skills: [skill(a.skillId, 90)],
      reviews: [review(a.skillId, "overdue", 30)],
    });
    expect(
      selectNextContent({
        ...baseInput([a, b, c], masteryModel),
        mode: "ADAPTIVE",
        policy: { allowReviewInterruptions: false },
      }).candidate,
    ).toBe(b);
  });
  it.each(["technical_failure", "unmeasured"] as const)(
    "%s cannot influence CMM derivation or break the repetition streak",
    (outcome) => {
      const history = ["1", "2", "3"].map((id) => {
        const attempt = evidence(id);
        if (attempt.metadata.kind !== "reading") throw new Error("fixture");
        return {
          ...attempt,
          outcome: "incorrect",
          success: false,
          metadata: { ...attempt.metadata, matchType: "no_match", transcript: "B" },
        } as LearningAttempt;
      });
      const input = {
        ...baseInput([a, b, c], model({ skills: [skill(a.skillId, 35), skill(b.skillId, 55)] })),
        mode: "ADAPTIVE" as const,
        recentHistory: history,
      };
      const neutral = { ...evidence("neutral"), outcome, success: null } as LearningAttempt;
      expect(selectNextContent({ ...input, recentHistory: [...history, neutral] })).toEqual(
        selectNextContent(input),
      );
      expect(selectNextContent(input).candidate).toBe(b);
      const raw = { ...input, masteryModel: undefined, masteries: [] };
      expect(selectNextContent({ ...raw, recentHistory: [...history, neutral] })).toEqual(
        selectNextContent(raw),
      );
    },
  );
  it("a crowded review session still selects new learning within its quota window", () => {
    const old = Array.from({ length: 8 }, (_, i) => candidate(`old-${i}`, `math.count.${i}`, i));
    const next = candidate("new", "math.count.new", 9);
    const masteryModel = model({
      skills: old.map((c) => skill(c.skillId, 80)),
      reviews: old.map((c) => review(c.skillId, "overdue")),
    });
    const sessionHistory: SelectionHistoryEntry[] = [];
    for (let i = 0; i < 4; i++) {
      const selected = selectNextContent({
        ...baseInput([...old, next], masteryModel),
        mode: "MIXED",
        sessionHistory,
      });
      sessionHistory.push({
        activityId: selected.candidate.activityId,
        skillId: selected.candidate.skillId,
        mode: selected.mode,
        reason: selected.reason,
      });
    }
    expect(sessionHistory.some((entry) => entry.activityId === "new")).toBe(true);
  });
  it("strengthens the ready leaf of a prerequisite chain", () => {
    const target = { ...a, prerequisiteIds: [b.skillId] };
    const middle = { ...b, prerequisiteIds: [c.skillId] };
    expect(
      selectNextContent({
        ...baseInput(
          [target, middle, c],
          model({
            skills: [skill(a.skillId, 80), skill(b.skillId, 10), skill(c.skillId, 10)],
            reviews: [review(a.skillId, "overdue")],
          }),
        ),
        mode: "REVIEW",
        currentSkillId: c.skillId,
      }),
    ).toMatchObject({ candidate: c, reason: "prerequisite_gap" });
  });
  it.each(["SEQUENTIAL", "ADAPTIVE"] as const)(
    "%s ranking agrees with selection under sparse evidence and repeat penalties",
    (mode) => {
      const input = {
        ...baseInput([a, b, c], model({ skills: [skill(a.skillId, 40, 1)] })),
        mode,
        sessionHistory: [
          {
            activityId: b.activityId,
            skillId: b.skillId,
            mode,
            reason: "sequential_next" as const,
          },
        ],
      };
      expect(rankCandidates(input)[0].candidate).toEqual(selectNextContent(input).candidate);
    },
  );
  it("quota penalties must not turn exhausted remediation into new learning", () => {
    const repairs = Array.from({ length: 6 }, (_, i) =>
      candidate(`repair-${i}`, "reading.letter.lowercase.b", i + 3, {
        kind: "discrimination",
        remediationEligible: true,
        targetSkillIds: ["reading.letter.lowercase.b", "reading.letter.lowercase.d"],
      }),
    );
    const masteryModel = model({
      skills: [skill(a.skillId, 80)],
      signals: {
        unresolvedConfusions: [activeConfusion(AS_OF)],
      },
    });
    const sessionHistory: SelectionHistoryEntry[] = [];
    for (let i = 0; i < 12; i++) {
      const selected = selectNextContent({
        ...baseInput([a, b, c, ...repairs], masteryModel),
        mode: "REMEDIATION",
        sessionHistory,
      });
      sessionHistory.push({
        activityId: selected.candidate.activityId,
        skillId: selected.candidate.skillId,
        mode: selected.mode,
        reason: selected.reason,
      });
      if (i >= 5) expect(selected.candidate.remediationEligible).toBe(false);
    }
  });
});

describe("adaptive content selection modes", () => {
  const a = candidate("a", "reading.letter.uppercase.A", 0);
  const b = candidate("b", "reading.letter.uppercase.B", 1);
  const c = candidate("c", "reading.letter.uppercase.C", 2);

  it("uses SEQUENTIAL mode without allowing an overdue review to jump backward", () => {
    const result = selectNextContent({
      ...baseInput(
        [a, b, c],
        model({
          skills: [skill(a.skillId, 90), skill(b.skillId, 80)],
          reviews: [review(a.skillId, "overdue")],
        }),
      ),
      mode: "SEQUENTIAL",
      currentSkillId: b.skillId,
    });
    expect(result).toMatchObject({ mode: "SEQUENTIAL", reason: "sequential_next", candidate: c });
  });

  it("uses ADAPTIVE mode for the weakest supported skill", () => {
    const result = selectNextContent({
      ...baseInput([a, b], model({ skills: [skill(a.skillId, 35), skill(b.skillId, null)] })),
      mode: "ADAPTIVE",
    });
    expect(result).toMatchObject({ mode: "ADAPTIVE", reason: "weak_mastery", candidate: a });
  });

  it.each(["due_soon", "due", "overdue", "relearning"] as const)(
    "uses REVIEW mode for %s scheduler state",
    (state) => {
      const result = selectNextContent({
        ...baseInput(
          [a, b, c],
          model({
            skills: [skill(a.skillId, 80), skill(b.skillId, 80)],
            reviews: [review(a.skillId, state)],
          }),
        ),
        mode: "REVIEW",
        currentSkillId: b.skillId,
      });
      expect(result.candidate).toBe(a);
      expect(result.reason).toBe("overdue_review");
    },
  );

  it("does not treat a fresh review as due", () => {
    const result = selectNextContent({
      ...baseInput(
        [a, b, c],
        model({
          skills: [skill(a.skillId, 80), skill(b.skillId, 80)],
          reviews: [review(a.skillId, "fresh")],
        }),
      ),
      mode: "REVIEW",
      currentSkillId: b.skillId,
    });
    expect(result.candidate).toBe(c);
    expect(result.reason).toBe("fallback_static_order");
  });

  it("uses REMEDIATION mode for an active confusion", () => {
    const repair = candidate("repair-b-d", "reading.letter.lowercase.b", 3, {
      kind: "discrimination",
      remediationEligible: true,
      reviewEligible: false,
      targetSkillIds: ["reading.letter.lowercase.b", "reading.letter.lowercase.d"],
    });
    const masteryModel = model({
      skills: [skill(a.skillId, 55, 2)],
      signals: {
        unresolvedConfusions: [activeConfusion("2026-09-12T12:00:00.000Z")],
      },
    });
    const result = selectNextContent({
      ...baseInput([a, b, repair], masteryModel),
      mode: "REMEDIATION",
    });
    expect(result).toMatchObject({
      mode: "REMEDIATION",
      reason: "active_remediation",
      candidate: repair,
    });
  });

  it("uses PREREQUISITE mode for a real prerequisite gap", () => {
    const prerequisite = candidate("count-one", "math.counting.to_5", 3);
    const target = candidate("compare", "math.comparison.within_5", 2);
    const start = candidate("start", "math.number_recognition.1", 0);
    const result = selectNextContent({
      ...baseInput(
        [start, target, prerequisite],
        model({ skills: [skill(start.skillId, 80), skill(prerequisite.skillId, 20)] }),
      ),
      mode: "PREREQUISITE",
      prerequisites: [{ skillId: target.skillId, prerequisiteSkillIds: [prerequisite.skillId] }],
    });
    expect(result).toMatchObject({
      mode: "PREREQUISITE",
      reason: "prerequisite_gap",
      candidate: prerequisite,
    });
  });

  it("uses MIXED mode but enforces the review quota so new work is not starved", () => {
    const masteryModel = model({
      skills: [skill(a.skillId, 80), skill(b.skillId, 80)],
      reviews: [review(a.skillId, "overdue")],
    });
    const sessionHistory: SelectionHistoryEntry[] = [
      {
        activityId: "prior-review",
        skillId: "reading.letter.uppercase.A",
        mode: "MIXED",
        reason: "overdue_review",
      },
    ];
    const result = selectNextContent({
      ...baseInput([a, b, c], masteryModel),
      mode: "MIXED",
      currentSkillId: b.skillId,
      sessionHistory,
    });
    expect(result.candidate).toBe(c);
    expect(result.reason).toBe("new_learning_ready");
  });
});

describe("adaptive selection evidence and stability", () => {
  const a = candidate("a", "reading.letter.uppercase.A", 0);
  const aVariation = candidate("a-variation", a.skillId, 1);
  const b = candidate("b", "reading.letter.uppercase.B", 2);

  it("falls back deterministically for empty and sparse learner state", () => {
    for (const masteryModel of [
      model({ skills: [skill(a.skillId, null), skill(b.skillId, null)] }),
      model({ skills: [skill(a.skillId, 40, 1, 0.1), skill(b.skillId, null)] }),
    ]) {
      expect(
        selectNextContent({ ...baseInput([a, b], masteryModel), mode: "ADAPTIVE" }),
      ).toMatchObject({
        candidate: b,
        reason: "fallback_static_order",
        fallbackUsed: true,
      });
    }
  });

  it("uses low confidence, declining trend, repeated failure and assisted-success CMM signals", () => {
    const masteryModel = model({
      skills: [skill(a.skillId, 70, 3, 0.2, "declining"), skill(b.skillId, null)],
      signals: {
        repeatedIncorrect: [{ skillId: a.skillId, count: 2, lastObservedAt: AS_OF }],
        assistedSuccessDependence: [{ skillId: a.skillId, ratio: 0.7, attemptCount: 3 }],
      },
    });
    const scored = rankCandidates({ ...baseInput([a, b], masteryModel), mode: "ADAPTIVE" }).find(
      (entry) => entry.candidate === a,
    )!;
    expect(scored.contributingSignals).toEqual(
      expect.arrayContaining([
        "low_confidence",
        "declining_trend",
        "repeated_recent_failure",
        "assisted_success",
      ]),
    );
  });

  it("uses improving trend as a deterministic de-prioritization signal", () => {
    const masteryModel = model({
      skills: [skill(a.skillId, 55, 3, 0.8, "improving"), skill(b.skillId, null)],
    });
    const scored = rankCandidates({ ...baseInput([a, b], masteryModel), mode: "ADAPTIVE" }).find(
      (entry) => entry.candidate === a,
    )!;
    expect(scored.contributingSignals).toContain("improving_trend");
    expect(scored.priorityScore).toBeLessThan(72);
  });

  it.each(["technical_failure", "unmeasured"] as const)("ignores %s attempts", (outcome) => {
    const masteryModel = model({ skills: [skill(a.skillId, 80, 2), skill(b.skillId, null)] });
    const neutral = {
      id: outcome,
      studentId: STUDENT,
      skillId: "reading.letter.uppercase.A",
      domain: "reading",
      activityType: "reading_pronunciation",
      startedAt: AS_OF,
      completedAt: AS_OF,
      responseTimeMs: null,
      success: null,
      attemptNumber: 1,
      assistanceLevel: "none",
      outcome,
      createdAt: AS_OF,
      metadata: {
        kind: "reading",
        expectedText: "A",
        transcript: null,
        matchType: "unmeasured",
        provider: "manual",
      },
    } satisfies LearningAttempt;
    const plain = selectNextContent({ ...baseInput([a, b], masteryModel), mode: "ADAPTIVE" });
    const withNeutral = selectNextContent({
      ...baseInput([a, b], masteryModel),
      mode: "ADAPTIVE",
      recentHistory: [neutral],
    });
    expect(withNeutral).toEqual(plain);
  });

  it("penalizes the same item and same skill within the session", () => {
    const masteryModel = model({ skills: [skill(a.skillId, 35), skill(b.skillId, 55)] });
    const sessionHistory: SelectionHistoryEntry[] = [
      {
        activityId: a.activityId,
        skillId: a.skillId,
        mode: "ADAPTIVE",
        reason: "weak_mastery",
      },
    ];
    const ranked = rankCandidates({
      ...baseInput([a, aVariation, b], masteryModel),
      mode: "ADAPTIVE",
      sessionHistory,
    });
    expect(ranked.find((entry) => entry.candidate === a)?.contributingSignals).toContain(
      "recent_item_penalty",
    );
    expect(ranked.find((entry) => entry.candidate === aVariation)?.contributingSignals).toContain(
      "same_skill_cooldown",
    );
    expect(ranked[0].candidate).toBe(b);
  });

  it("uses recent attempt activity metadata when transient session history is absent", () => {
    const masteryModel = model({ skills: [skill(a.skillId, 35), skill(b.skillId, 55)] });
    const recentAttempt = {
      id: "recent-a",
      studentId: STUDENT,
      skillId: "reading.letter.uppercase.A",
      domain: "reading",
      activityType: "reading_pronunciation",
      startedAt: "2026-09-13T11:59:00.000Z",
      completedAt: "2026-09-13T11:59:10.000Z",
      responseTimeMs: 10_000,
      success: false,
      attemptNumber: 1,
      assistanceLevel: "none",
      outcome: "incorrect",
      createdAt: "2026-09-13T11:59:10.000Z",
      metadata: {
        kind: "reading",
        expectedText: "A",
        transcript: "B",
        matchType: "no_match",
        provider: "sarvam",
        activityId: a.activityId,
      },
    } satisfies LearningAttempt;
    const ranked = rankCandidates({
      ...baseInput([a, b], masteryModel),
      mode: "ADAPTIVE",
      recentHistory: [recentAttempt],
    });
    expect(ranked.find((entry) => entry.candidate === a)?.contributingSignals).toContain(
      "recent_item_penalty",
    );
    expect(ranked[0].candidate).toBe(b);
  });

  it("uses stable sequence and activity ID tie-breaks", () => {
    const z = candidate("z", "math.tie.z", 5);
    const aTie = candidate("a", "math.tie.a", 5);
    const masteryModel = model({ skills: [skill(z.skillId, 40), skill(aTie.skillId, 40)] });
    const ranked = rankCandidates({ ...baseInput([z, aTie], masteryModel), mode: "ADAPTIVE" });
    expect(ranked.map((entry) => entry.candidate.activityId)).toEqual(["a", "z"]);
  });

  it("falls back safely when candidate metadata is malformed", () => {
    const malformed = { ...b, activityId: "" };
    const masteryModel = model({ skills: [skill(a.skillId, 40, 3), skill(b.skillId, 40, 3)] });
    expect(
      selectNextContent({ ...baseInput([a, malformed], masteryModel), mode: "ADAPTIVE" }),
    ).toMatchObject({
      candidate: a,
      reason: "fallback_static_order",
      fallbackUsed: true,
    });
  });

  it("is pure, deterministic and does not modify canonical mastery", () => {
    const masteries: StudentSkillMastery[] = [
      {
        studentId: STUDENT,
        skillId: a.skillId,
        domain: "reading",
        masteryScore: 35,
        attemptCount: 3,
        successfulAttemptCount: 1,
        evidenceCount: 3,
        confidence: 0.3,
        lastAttemptAt: AS_OF,
        lastSuccessAt: AS_OF,
        updatedAt: AS_OF,
      },
    ];
    const snapshot = structuredClone(masteries);
    const input = {
      mode: "ADAPTIVE" as const,
      asOf: AS_OF,
      currentSkillId: a.skillId,
      candidates: [a, b],
      masteries,
      recentHistory: [] as LearningAttempt[],
    };
    expect(selectNextContent(input)).toEqual(selectNextContent(input));
    expect(masteries).toEqual(snapshot);
  });
});

describe("domain integration and remediation escape", () => {
  it("protects both Reading and Writing sequential sessions", () => {
    const cases = [
      [
        candidate("reading-a", "reading.letter.uppercase.A", 0),
        candidate("reading-r", "reading.letter.uppercase.R", 17),
        candidate("reading-s", "reading.letter.uppercase.S", 18),
      ],
      [
        candidate("writing-a", "writing.letter.uppercase.A", 0),
        candidate("writing-r", "writing.letter.uppercase.R", 17),
        candidate("writing-s", "writing.letter.uppercase.S", 18),
      ],
    ] as const;
    for (const [old, current, next] of cases) {
      const masteryModel = model({
        skills: [skill(old.skillId, 90), skill(current.skillId, 75)],
        reviews: [review(old.skillId, "overdue")],
      });
      const result = selectNextContent({
        ...baseInput([old, current, next], masteryModel),
        mode: "SEQUENTIAL",
        currentSkillId: current.skillId,
      });
      expect(result.candidate).toBe(next);
    }
  });

  it("supports future Math candidates and prerequisite chains without selector changes", () => {
    const one = candidate("one", "math.number_recognition.1", 0);
    const count = candidate("count", "math.counting.to_5", 2);
    const compare = candidate("compare", "math.comparison.within_5", 1, {
      prerequisiteIds: [count.skillId],
    });
    const masteryModel = model({ skills: [skill(one.skillId, 85), skill(count.skillId, 20)] });
    const result = selectNextContent({
      ...baseInput([one, compare, count], masteryModel),
      mode: "PREREQUISITE",
    });
    expect(result.candidate).toBe(count);
    expect(result.reason).toBe("prerequisite_gap");
  });

  it("escapes remediation after recent variants exhaust the explicit repetition policy", () => {
    const start = candidate("start", "reading.letter.uppercase.B", 0);
    const next = candidate("next", "reading.letter.uppercase.D", 1);
    const repairOne = candidate("repair-1", "reading.letter.lowercase.b", 2, {
      remediationEligible: true,
      kind: "discrimination",
      targetSkillIds: ["reading.letter.lowercase.b", "reading.letter.lowercase.d"],
    });
    const repairTwo = { ...repairOne, activityId: "repair-2", sequenceIndex: 3, order: 3 };
    const masteryModel = model({
      skills: [skill(start.skillId, 45, 3)],
      signals: {
        unresolvedConfusions: [activeConfusion(AS_OF, 3)],
      },
    });
    const sessionHistory: SelectionHistoryEntry[] = [repairOne, repairTwo].map((item) => ({
      activityId: item.activityId,
      skillId: item.skillId,
      mode: "REMEDIATION",
      reason: "active_remediation",
    }));
    const result = selectNextContent({
      ...baseInput([start, next, repairOne, repairTwo], masteryModel),
      mode: "REMEDIATION",
      sessionHistory,
    });
    expect(result.candidate).toBe(next);
    expect(result.reason).not.toBe("active_remediation");
  });
});
