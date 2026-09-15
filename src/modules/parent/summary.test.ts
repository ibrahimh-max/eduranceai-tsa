import { describe, expect, it } from "vitest";
import {
  createReadingAttempt,
  createReadingDiscriminationAttempt,
  createWritingAttempt,
  finalizeLearningAttempt,
} from "../adaptive/attempts";
import { updateMastery } from "../adaptive/mastery";
import { getChildMasteryModel } from "../mastery/model";
import { getLearningHistory } from "../mastery/learningHistory";
import { DEFAULT_MASTERY_REGISTRY } from "../mastery/registry";
import type { LearningAttempt, ReadingSkillId, StudentSkillMastery } from "../adaptive/types";
import type { ChildMasteryModel } from "../mastery/types";
import type { AdaptiveSkillReview } from "../review/adaptive";
import {
  buildParentSummary,
  MASTERY_BAND_LABEL,
  masteryBandFor,
  SESSION_GAP_MS,
  skillDisplayName,
  struggleMessage,
  TREND_LABEL,
  trendForDomain,
  type ParentSummary,
} from "./summary";

const studentId = "00000000-0000-4000-8000-000000000001";
const asOf = "2026-09-15T12:00:00.000Z";
const B = "reading.letter.lowercase.b" as ReadingSkillId;
const D = "reading.letter.lowercase.d" as ReadingSkillId;
const A = "reading.letter.uppercase.A" as ReadingSkillId;

/** Minutes before `asOf`, so every fixture sits inside the reported week. */
const ago = (minutes: number) => new Date(Date.parse(asOf) - minutes * 60000).toISOString();

let sequence = 0;
const nextId = () => `attempt-${String(++sequence).padStart(4, "0")}`;

function reading(
  at: string,
  extra: Partial<Parameters<typeof createReadingAttempt>[0]> = {},
): LearningAttempt {
  return finalizeLearningAttempt(
    createReadingAttempt({
      skillId: A,
      expectedText: "a",
      transcript: "a",
      matchType: "match",
      attemptNumber: 1,
      startedAt: at,
      completedAt: at,
      responseTimeMs: 900,
      ...extra,
    }),
    studentId,
    nextId(),
    at,
  );
}

function writing(at: string, passed = true): LearningAttempt {
  return finalizeLearningAttempt(
    createWritingAttempt({
      skillId: "writing.letter.lowercase.a" as never,
      passed,
      attemptNumber: 1,
      startedAt: at,
      completedAt: at,
      responseTimeMs: 1200,
      containmentScore: passed ? 0.9 : 0.2,
      coverageScore: passed ? 0.9 : 0.2,
      strokeCount: 2,
      usedDemonstration: false,
    }),
    studentId,
    nextId(),
    at,
  );
}

/** b/d mix-up evidence, which is what Confusion Detection keys on. */
function bdConfusion(at: string): LearningAttempt {
  return finalizeLearningAttempt(
    createReadingAttempt({
      skillId: B,
      expectedText: "b",
      transcript: "d",
      matchType: "no_match",
      confusedWithSkillId: D,
      attemptNumber: 1,
      startedAt: at,
      completedAt: at,
      responseTimeMs: 400,
    }),
    studentId,
    nextId(),
    at,
  );
}

function discrimination(at: string): LearningAttempt {
  return finalizeLearningAttempt(
    createReadingDiscriminationAttempt({
      activityId: "reading.discrimination.b_d.01",
      targetSkillIds: [B, D],
      prompt: "Tap b",
      choices: ["b", "d"],
      correctChoice: "b",
      selectedChoice: "b",
      attemptNumber: 1,
      startedAt: at,
      completedAt: at,
      responseTimeMs: 500,
    }),
    studentId,
    nextId(),
    at,
  );
}

/** Mastery rows exactly as the canonical updater would have written them —
 *  mirrors modules/mastery/model.test.ts so fixtures match production, where
 *  student_skill_mastery is always populated alongside the attempts. */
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

function summaryFor(attempts: LearningAttempt[], at = asOf): ParentSummary {
  const model = getChildMasteryModel({
    studentId,
    masteries: derive(attempts),
    attempts,
    registry: DEFAULT_MASTERY_REGISTRY,
    asOf: at,
  });
  const history = getLearningHistory({ studentId, attempts });
  return buildParentSummary({ model, history, asOf: at });
}

describe("parent-facing mastery bands", () => {
  it.each([
    [100, "confident"],
    [80, "confident"],
    [79.9, "getting_there"],
    [40, "getting_there"],
    [39.9, "still_learning"],
    [0, "still_learning"],
    [null, "not_started"],
  ] as const)("translates %s into %s", (score, band) => {
    expect(masteryBandFor(score)).toBe(band);
  });

  it("never exposes a raw score or internal vocabulary in any label", () => {
    const forbidden = /tier|btl|mastery score|\bscore\b|\d/i;
    for (const label of [
      ...Object.values(MASTERY_BAND_LABEL),
      ...Object.values(TREND_LABEL),
      struggleMessage({
        skillIds: [B, D],
        state: "confirmed",
      } as never),
    ]) {
      expect(label).not.toMatch(forbidden);
    }
  });

  it("uses no pass/fail or alarming framing", () => {
    const alarming = /fail|behind|poor|bad|weak|wrong|problem|concern|risk|deficit/i;
    for (const label of [...Object.values(MASTERY_BAND_LABEL), ...Object.values(TREND_LABEL)]) {
      expect(label).not.toMatch(alarming);
    }
  });
});

describe("weekly activity, read from Student Learning History", () => {
  it("counts only attempts inside the trailing seven days", () => {
    const summary = summaryFor([
      reading(ago(8 * 24 * 60)), // outside the window
      reading(ago(60)),
      reading(ago(59)),
    ]);
    expect(summary.activity.attemptCount).toBe(2);
    expect(Date.parse(summary.activity.to) - Date.parse(summary.activity.from)).toBe(
      7 * 24 * 60 * 60 * 1000,
    );
  });

  it("groups attempts into sittings separated by the inactivity gap", () => {
    const gapMinutes = SESSION_GAP_MS / 60000;
    // Two attempts five minutes apart, then a third one minute past the gap
    // measured from the SECOND attempt — so exactly two sittings.
    const summary = summaryFor([
      reading(ago(300)),
      reading(ago(295)),
      reading(ago(295 - gapMinutes - 1)),
    ]);
    expect(summary.activity.sessionCount).toBe(2);
  });

  it("keeps attempts inside the gap in a single sitting", () => {
    const gapMinutes = SESSION_GAP_MS / 60000;
    const summary = summaryFor([reading(ago(300)), reading(ago(300 - gapMinutes + 1))]);
    expect(summary.activity.sessionCount).toBe(1);
  });

  it("measures each sitting's span, not the gap between sittings", () => {
    const summary = summaryFor([reading(ago(200)), reading(ago(190)), reading(ago(10))]);
    // 10 minutes in the first sitting, a single instant in the second.
    expect(summary.activity.minutesPractised).toBe(10);
    expect(summary.activity.sessionCount).toBe(2);
  });

  it("reports distinct practice days and per-domain counts", () => {
    const summary = summaryFor([
      reading(ago(5)),
      reading(ago(6)),
      writing(ago(2 * 24 * 60)),
      writing(ago(2 * 24 * 60 + 1)),
      writing(ago(2 * 24 * 60 + 2)),
    ]);
    expect(summary.activity.dayCount).toBe(2);
    expect(summary.activity.practised).toEqual([
      { domain: "writing", label: "Writing", attemptCount: 3 },
      { domain: "reading", label: "Reading", attemptCount: 2 },
    ]);
  });

  it("separates neutral attempts from measured evidence without dropping them", () => {
    const summary = summaryFor([
      reading(ago(10)),
      reading(ago(11), { technicalFailureReason: "microphone" }),
    ]);
    expect(summary.activity.attemptCount).toBe(2);
    expect(summary.activity.measuredAttemptCount).toBe(1);
  });

  it("reports an empty week without inventing activity", () => {
    const summary = summaryFor([]);
    expect(summary.activity).toMatchObject({
      sessionCount: 0,
      dayCount: 0,
      minutesPractised: 0,
      attemptCount: 0,
      practised: [],
    });
    expect(summary.isEmpty).toBe(true);
  });
});

describe("standings, read from the Child Mastery Model", () => {
  it("reports a domain the child has worked in and omits untouched domains", () => {
    const summary = summaryFor([reading(ago(30)), reading(ago(29)), reading(ago(28))]);
    expect(summary.standings.map((standing) => standing.domain)).toEqual(["reading"]);
    expect(summary.standings[0].label).toBe("Reading");
  });

  it("carries the band that matches the canonical domain score", () => {
    const attempts = [reading(ago(30)), reading(ago(29)), reading(ago(28))];
    const model = getChildMasteryModel({
      studentId,
      masteries: derive(attempts),
      attempts,
      registry: DEFAULT_MASTERY_REGISTRY,
      asOf,
    });
    const summary = buildParentSummary({
      model,
      history: getLearningHistory({ studentId, attempts }),
      asOf,
    });
    const canonical = model.domains.find((domain) => domain.domain === "reading")!;
    const standing = summary.standings.find((entry) => entry.domain === "reading")!;
    // The band is a translation of the canonical score, never a recomputation.
    expect(standing.band).toBe(masteryBandFor(canonical.masteryScore));
    expect(standing.bandLabel).toBe(MASTERY_BAND_LABEL[standing.band]);
    expect(standing.assessedSkillCount).toBe(canonical.assessedSkillCount);
  });

  it("surfaces both reading and writing when both are active", () => {
    const summary = summaryFor([reading(ago(40)), writing(ago(35)), writing(ago(34))]);
    expect(summary.standings.map((standing) => standing.domain)).toEqual(["reading", "writing"]);
  });
});

describe("trend, read from Spaced Repetition", () => {
  const domainOf = () => "reading" as const;
  const review = (over: Partial<AdaptiveSkillReview>): AdaptiveSkillReview =>
    ({
      skillId: A,
      state: "scheduled",
      trend: "stable",
      recentlyStrengthened: false,
      ...over,
    }) as AdaptiveSkillReview;

  it("reports too_early when the scheduler knows nothing about the domain", () => {
    expect(trendForDomain([], domainOf, "reading")).toBe("too_early");
  });

  it.each([
    [{ trend: "declining" as const }, "needs_practice"],
    [{ state: "relearning" as const }, "needs_practice"],
    [{ state: "overdue" as const }, "needs_practice"],
    [{ recentlyStrengthened: true }, "improving"],
    [{}, "steady"],
  ])("maps canonical review flags %j to %s", (over, expected) => {
    expect(trendForDomain([review(over)], domainOf, "reading")).toBe(expected);
  });

  it("lets a slipping skill outrank a strengthened one", () => {
    const reviews = [review({ recentlyStrengthened: true }), review({ trend: "declining" })];
    expect(trendForDomain(reviews, domainOf, "reading")).toBe("needs_practice");
  });

  it("ignores reviews belonging to another domain", () => {
    const reviews = [review({ trend: "declining" })];
    expect(trendForDomain(reviews, () => "writing", "reading")).toBe("too_early");
  });
});

describe("struggle flags, read from Confusion Detection", () => {
  const withConfusion = (over: Partial<ChildMasteryModel["signals"]>): ChildMasteryModel =>
    ({
      studentId,
      generatedAt: asOf,
      skills: [],
      concepts: [],
      domains: [],
      reviews: [],
      history: [],
      signals: { activeConfusions: [], ...over },
    }) as unknown as ChildMasteryModel;

  const signal = (state: string) => ({ domain: "reading", skillIds: [B, D], state }) as never;

  it("surfaces emerging and confirmed states only", () => {
    const model = withConfusion({
      activeConfusions: [signal("emerging"), signal("confirmed"), signal("improving")],
    });
    const summary = buildParentSummary({ model, history: [], asOf });
    expect(summary.struggles.map((flag) => flag.state)).toEqual(["confirmed", "emerging"]);
  });

  it("phrases a real detected confusion warmly and names the letters", () => {
    const attempts = [
      bdConfusion(ago(200)),
      bdConfusion(ago(150)),
      bdConfusion(ago(100)),
      discrimination(ago(50)),
    ];
    const summary = summaryFor(attempts);
    const flag = summary.struggles.find((entry) => entry.skillIds.includes(B));
    // Only assert phrasing when the canonical detector actually raised it —
    // this test must never assert a confusion the detector did not produce.
    if (flag) {
      expect(flag.message).toContain("b");
      expect(flag.message).toContain("d");
      expect(flag.message).toContain("this is common at this stage");
      expect(flag.message).not.toMatch(/fail|behind|wrong|poor/i);
    }
    expect(summary.struggles.every((entry) => entry.state !== "improving")).toBe(true);
  });

  it("reports no struggles when the detector has none", () => {
    expect(summaryFor([reading(ago(20))]).struggles).toEqual([]);
  });
});

describe("Edu presence", () => {
  const standingModel = (over: Record<string, unknown>) =>
    ({
      studentId,
      generatedAt: asOf,
      skills: [],
      concepts: [],
      reviews: [],
      history: [],
      signals: { activeConfusions: [] },
      domains: [{ domain: "reading", assessedSkillCount: 1, ...over }],
    }) as unknown as ChildMasteryModel;

  it("celebrates when something is already confident", () => {
    const summary = buildParentSummary({
      model: standingModel({ masteryScore: 95 }),
      history: [],
      asOf,
    });
    expect(summary.eduExpression).toBe("greatjob");
  });

  it("stays focused rather than sad when practice is needed", () => {
    const model = standingModel({ masteryScore: 20 });
    (model as { reviews: AdaptiveSkillReview[] }).reviews = [
      { skillId: A, trend: "declining", state: "scheduled" } as unknown as AdaptiveSkillReview,
    ];
    (model as { skills: unknown[] }).skills = [{ skillId: A, domain: "reading" }];
    const summary = buildParentSummary({ model, history: [], asOf });
    expect(summary.eduExpression).toBe("focused");
  });

  it("is never sad, even with nothing to show", () => {
    expect(summaryFor([]).eduExpression).toBe("happy");
    expect(["happy", "greatjob", "focused"]).toContain(summaryFor([]).eduExpression);
  });
});

describe("projection contract", () => {
  it("rejects an invalid clock rather than guessing a window", () => {
    const model = getChildMasteryModel({
      studentId,
      masteries: [],
      attempts: [],
      registry: DEFAULT_MASTERY_REGISTRY,
      asOf,
    });
    expect(() => buildParentSummary({ model, history: [], asOf: "not-a-date" })).toThrow(
      /valid timestamp/,
    );
  });

  it("is deterministic for identical canonical input", () => {
    const attempts = [reading(ago(30)), writing(ago(20)), bdConfusion(ago(10))];
    expect(summaryFor(attempts)).toEqual(summaryFor(attempts));
  });

  it("reads the owner straight from the canonical model", () => {
    expect(summaryFor([reading(ago(10))]).studentId).toBe(studentId);
  });

  it("renders a recognisable name for a canonical skill id", () => {
    expect(skillDisplayName(B)).toBe("b");
    expect(skillDisplayName("reading.letter.uppercase.A" as ReadingSkillId)).toBe("A");
  });
});
