import { describe, expect, it } from "vitest";
import {
  deriveSkillReview,
  getDueSkills,
  type ReviewEvidence,
  type ReviewInput,
} from "./scheduler";
import { deriveAdaptiveReviews } from "./adaptive";
import {
  createReadingAttempt,
  createWritingAttempt,
  finalizeLearningAttempt,
} from "../adaptive/attempts";
import { discriminationCandidates } from "../adaptive/discrimination";
import { buildLiteracySession } from "../literacy/progression";
import { updateMastery } from "../adaptive/mastery";
import { selectNextActivity } from "../adaptive/selector";
import { getChildMasteryModel } from "../mastery/model";
import { mergeAttempts } from "../adaptive/reconciliation";
import type { AdaptiveCandidate, LearningAttempt, StudentSkillMastery } from "../adaptive/types";
import { DAY_MS } from "./config";

const day = (n: number) => new Date(Date.UTC(2026, 0, 1) + n * DAY_MS).toISOString();
const event = (
  n: number,
  outcome: ReviewEvidence["outcome"] = "success",
  independent = true,
): ReviewEvidence => ({
  id: `event-${n}`,
  occurredAt: day(n),
  outcome,
  independent,
  previousMastery: 85,
});
const input = (overrides: Partial<ReviewInput> = {}): ReviewInput => ({
  skillId: "science.orbits",
  storedMastery: 85,
  confidence: 0.9,
  evidenceCount: 10,
  events: [event(0), event(0.1)],
  asOf: day(0.2),
  ...overrides,
});

describe("deterministic review timing", () => {
  it("does not schedule absent, sparse or failed-only evidence", () => {
    for (const events of [[], [event(0)], [event(0, "failure"), event(1, "failure")]])
      expect(deriveSkillReview(input({ events })).state).toBe("not_ready");
  });
  it.each([
    [0.2, "fresh"],
    [0.8, "due_soon"],
    [1, "due"],
    [2, "overdue"],
  ] as const)("state at UTC day %s is %s", (asOf, state) => {
    expect(deriveSkillReview(input({ asOf: day(asOf) })).state).toBe(state);
  });
  it("gives newly learned weak skills shorter intervals", () => {
    const strong = deriveSkillReview(input());
    const weak = deriveSkillReview(
      input({ storedMastery: 40, events: [{ ...event(0), previousMastery: 40 }, event(0.1)] }),
    );
    expect(weak.intervalDays).toBeLessThan(strong.intervalDays);
  });
  it("extends after a spaced independent success but not repeated massed practice", () => {
    const reviewed = deriveSkillReview(
      input({ events: [event(0), event(0.1), event(1)], asOf: day(1) }),
    );
    expect(reviewed.intervalDays).toBe(1.5);
    expect(reviewed.nextReviewAt).toBe(day(2.5));
    expect(reviewed.recentlyStrengthened).toBe(true);
    expect(
      deriveSkillReview(input({ events: [event(0), event(0.1), event(0.9)], asOf: day(0.9) }))
        .nextReviewAt,
    ).toBe(day(1));
  });
  it("shortens failed reviews and marks repeated failure of a strong skill relearning", () => {
    const one = deriveSkillReview(input({ events: [event(0), event(1, "failure")], asOf: day(1) }));
    const two = deriveSkillReview(
      input({ events: [event(0), event(1, "failure"), event(2, "failure")], asOf: day(2) }),
    );
    expect(one.intervalDays).toBe(0.5);
    expect(two.state).toBe("relearning");
    expect(two.retentionConfidence).toBeLessThan(one.retentionConfidence);
    expect(two.priority).toBeGreaterThan(one.priority);
    expect(two.history).toHaveLength(3);
  });
  it("relearning ends after successful measured recovery", () => {
    expect(
      deriveSkillReview(
        input({
          events: [event(0), event(1, "failure"), event(2, "failure"), event(3)],
          asOf: day(3),
        }),
      ).state,
    ).toBe("fresh");
  });
  it("supported success shortens rather than extends spacing", () => {
    expect(
      deriveSkillReview(input({ events: [event(0), event(1, "success", false)], asOf: day(1) }))
        .intervalDays,
    ).toBe(0.5);
  });
  it("bounds decay and sparse confidence without mutating stored mastery", () => {
    const source = input({ asOf: day(1000) });
    const copy = structuredClone(source);
    const result = deriveSkillReview(source);
    expect(result.effectiveMastery).toBe(55);
    expect(result.storedMastery).toBe(85);
    expect(result.retentionConfidence).toBeLessThanOrEqual(0.2);
    expect(source).toEqual(copy);
  });
  it("is deterministic with duplicate, shuffled, offset, future and invalid timestamps", () => {
    const base = input();
    const mixed = input({
      events: [event(4), event(0.1), event(0), event(0), { ...event(8), occurredAt: "invalid" }],
    });
    expect(deriveSkillReview(mixed)).toEqual(deriveSkillReview(base));
    expect(
      deriveSkillReview(
        input({ events: [{ ...event(0), occurredAt: "2025-12-31T19:00:00-05:00" }, event(0.1)] }),
      ),
    ).toEqual(deriveSkillReview(base));
    expect(() => deriveSkillReview(input({ asOf: "invalid" }))).toThrow();
  });
  it("rejects conflicting IDs and ranks overdue deterministically", () => {
    expect(() =>
      deriveSkillReview(input({ events: [event(0), { ...event(0), outcome: "failure" }] })),
    ).toThrow();
    const a = deriveSkillReview(input({ skillId: "a", asOf: day(4) }));
    const b = deriveSkillReview(input({ skillId: "b", asOf: day(4), unresolvedConfusion: true }));
    expect(getDueSkills([a, b]).map((r) => r.skillId)).toEqual(["b", "a"]);
  });
  it("uses stronger measured confidence for longer growth and caps intervals", () => {
    const sparse = deriveSkillReview(
      input({ events: [event(0), event(0.1), event(1)], asOf: day(1) }),
    );
    const rich = deriveSkillReview(
      input({
        events: [...Array.from({ length: 8 }, (_, i) => event(i / 100)), event(1)],
        asOf: day(1),
      }),
    );
    expect(rich.intervalDays).toBeGreaterThan(sparse.intervalDays);
    const long = deriveSkillReview(
      input({ events: Array.from({ length: 20 }, (_, i) => event(i * 65)), asOf: day(1300) }),
    );
    expect(long.intervalDays).toBe(60);
  });
});

const owner = "student-a";
function reading(
  n: number,
  skill: "reading.letter.uppercase.A" | "reading.letter.uppercase.B" = "reading.letter.uppercase.A",
) {
  return finalizeLearningAttempt(
    createReadingAttempt({
      skillId: skill,
      expectedText: "A",
      transcript: "A",
      matchType: "match",
      attemptNumber: 1,
      startedAt: day(n),
      completedAt: day(n),
      responseTimeMs: 4000,
    }),
    owner,
    `id-${skill}-${n}`,
  );
}
function masteries(attempts: LearningAttempt[]) {
  const result = new Map<string, StudentSkillMastery>();
  for (const a of attempts) result.set(a.skillId, updateMastery(result.get(a.skillId), a));
  return [...result.values()];
}
const attempts = [reading(0), reading(0.1)];
const derive = (extra: LearningAttempt[] = []) =>
  deriveAdaptiveReviews({
    studentId: owner,
    masteries: masteries(attempts),
    attempts: [...attempts, ...extra],
    asOf: day(10),
  });
const candidates: AdaptiveCandidate[] = ["A", "B", "C"].map((id, order) => ({
  activityId: id,
  skillId: `reading.letter.uppercase.${id}`,
  domain: "reading",
  activityType: "reading_pronunciation",
  order,
  difficulty: 1,
}));

describe("AE and CMM shared review evidence", () => {
  it.each([false, true])(
    "preserves slow-success reinforcement with recent review=%s",
    (recentReview) => {
      const history = [
        ...attempts,
        ...(recentReview ? [reading(9)] : []),
        { ...reading(10, "reading.letter.uppercase.B"), responseTimeMs: 12000 },
      ];
      const result = selectNextActivity({
        currentSkillId: "reading.letter.uppercase.B",
        candidates,
        masteries: masteries(history),
        recentHistory: history,
        asOf: day(10),
      });
      expect(result.reason).toBe("slow_success_reinforcement");
      expect(result.candidate.activityId).toBe("B");
    },
  );
  it.each([undefined, NaN, Infinity])("excludes invalid Writing measurement %s", (score) => {
    const valid = finalizeLearningAttempt(
      createWritingAttempt({
        skillId: "writing.letter.uppercase.A",
        passed: true,
        attemptNumber: 1,
        startedAt: day(0),
        completedAt: day(0),
        responseTimeMs: 4000,
        containmentScore: 94,
        coverageScore: 92,
        strokeCount: 3,
        usedDemonstration: false,
      }),
      owner,
      "writing-invalid-test",
    );
    const invalid = {
      ...valid,
      metadata: { ...valid.metadata, containmentScore: score },
    } as LearningAttempt;
    const result = deriveAdaptiveReviews({
      studentId: owner,
      masteries: masteries([valid]),
      attempts: [invalid],
      asOf: day(10),
    });
    expect(result[0].state).toBe("not_ready");
    expect(result[0].history).toEqual([]);
  });
  it.each(["technical_failure", "unmeasured", "fallback_completed"] as const)(
    "%s cannot change timing, decay, priority or retention",
    (outcome) => {
      const neutral = { ...reading(9), outcome, success: null } as LearningAttempt;
      expect(derive([neutral])).toEqual(derive());
    },
  );
  it("manual fallback cannot become review evidence even with a success flag", () => {
    const a = reading(9);
    if (a.metadata.kind !== "reading") throw new Error();
    expect(
      derive([{ ...a, metadata: { ...a.metadata, provider: "manual" } } as LearningAttempt]),
    ).toEqual(derive());
  });
  it("filters foreign ownership and preserves original inputs", () => {
    const foreign = { ...reading(9), studentId: "other" };
    expect(derive([foreign])).toEqual(derive());
  });
  it("CMM exposes scheduler results without replacing canonical mastery", () => {
    const stored = masteries(attempts);
    const model = getChildMasteryModel({
      studentId: owner,
      masteries: stored,
      attempts,
      registry: { concepts: [] },
      asOf: day(10),
    });
    expect(model.reviews).toEqual(derive());
    expect(model.signals.overdueReviews).toEqual([attempts[0].skillId]);
    expect(model.skills[0].masteryScore).toBe(stored[0].masteryScore);
  });
  it("selects overdue review and keeps prerequisite and incorrect remediation ahead", () => {
    const base = {
      currentSkillId: "reading.letter.uppercase.B" as const,
      candidates,
      masteries: masteries(attempts),
      recentHistory: attempts,
      asOf: day(10),
    };
    expect(selectNextActivity(base).candidate.activityId).toBe("A");
    expect(selectNextActivity(base).reason).toBe("review_due");
    expect(
      selectNextActivity({
        ...base,
        prerequisites: [
          {
            skillId: "reading.letter.uppercase.C",
            prerequisiteSkillIds: ["reading.letter.uppercase.B"],
          },
        ],
      }).reason,
    ).toBe("prerequisite_reinforcement");
    const failed = {
      ...reading(9, "reading.letter.uppercase.B"),
      outcome: "incorrect",
      success: false,
    } as LearningAttempt;
    expect(selectNextActivity({ ...base, recentHistory: [...attempts, failed] }).reason).toBe(
      "weak_current_skill_revisited",
    );
  });
  it("allows new work between reviews and does not reuse stale caller hints", () => {
    const reviewed = [...attempts, reading(10)];
    const result = selectNextActivity({
      currentSkillId: "reading.letter.uppercase.A",
      candidates,
      masteries: masteries(reviewed),
      recentHistory: reviewed,
      asOf: day(10),
      reviewDueSkillIds: [attempts[0].skillId],
    });
    expect(result.reason).not.toBe("review_due");
    expect(result.candidate.activityId).toBe("B");
  });
  it("restores the same schedule from serialized canonical evidence with late duplicate merges", () => {
    const restored = JSON.parse(JSON.stringify(attempts)) as LearningAttempt[];
    const history = mergeAttempts([restored[1]], [restored[0], restored[1]]);
    expect(
      deriveAdaptiveReviews({
        studentId: owner,
        masteries: masteries(attempts),
        attempts: history,
        asOf: day(10),
      }),
    ).toEqual(derive());
  });
  it("supports Writing, Math and arbitrary domain identifiers in the timing policy", () => {
    for (const skillId of ["writing.word.cat", "math.addition", "music.rhythm"])
      expect(deriveSkillReview(input({ skillId, asOf: day(10) })).state).toBe("overdue");
  });
  it("uses real Writing measurement evidence and excludes missing-quality attempts", () => {
    const writes = [0, 0.1].map((n) =>
      finalizeLearningAttempt(
        createWritingAttempt({
          skillId: "writing.letter.uppercase.A",
          passed: true,
          attemptNumber: 1,
          startedAt: day(n),
          completedAt: day(n),
          responseTimeMs: 4000,
          containmentScore: 94,
          coverageScore: 92,
          strokeCount: 3,
          usedDemonstration: false,
        }),
        owner,
        `write-${n}`,
      ),
    );
    const base = {
      studentId: owner,
      masteries: masteries(writes),
      attempts: writes,
      asOf: day(10),
    };
    expect(deriveAdaptiveReviews(base)[0].state).toBe("overdue");
    const invalid = {
      ...writes[0],
      id: "invalid-write",
      metadata: {
        kind: "writing",
        containmentScore: null,
        coverageScore: null,
        strokeCount: null,
        usedDemonstration: false,
      },
    } as LearningAttempt;
    expect(deriveAdaptiveReviews({ ...base, attempts: [...writes, invalid] })).toEqual(
      deriveAdaptiveReviews(base),
    );
  });
  it("confusion remediation outranks overdue reviews", () => {
    const confusions = [2, 3].map((n) =>
      finalizeLearningAttempt(
        createReadingAttempt({
          skillId: "reading.letter.lowercase.b",
          expectedText: "b",
          transcript: "d",
          matchType: "no_match",
          confusedWithSkillId: "reading.letter.lowercase.d",
          attemptNumber: 1,
          startedAt: day(n),
          completedAt: day(n),
          responseTimeMs: 4000,
        }),
        owner,
        `confusion-${n}`,
      ),
    );
    expect(
      selectNextActivity({
        currentSkillId: "reading.letter.uppercase.B",
        candidates: [...candidates, ...discriminationCandidates()],
        masteries: masteries(attempts),
        recentHistory: [...attempts, ...confusions],
        asOf: day(10),
      }).reason,
    ).toBe("confusion_activity_prioritized");
  });
  it("retains new learning in sessions crowded with reviews", () => {
    const model = getChildMasteryModel({
      studentId: owner,
      masteries: masteries(attempts),
      attempts,
      registry: { concepts: [] },
      asOf: day(10),
    });
    const session = buildLiteracySession({ candidates, model, anchorActivityId: "A", size: 3 });
    expect(session.activities.some((e) => e.intent === "new")).toBe(true);
    expect(session.reviewDueSkillIds).toEqual(["reading.letter.uppercase.A"]);
  });
});
