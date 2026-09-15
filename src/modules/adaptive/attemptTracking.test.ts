import { describe, expect, it } from "vitest";
import {
  classifyAttemptEvidence,
  createReadingAttempt,
  createWritingAttempt,
  dedupeAttempts,
  finalizeLearningAttempt,
  getAttemptCategory,
  isMeasuredAttempt,
  normalizeAttempt,
  orderedUniqueAttempts,
  sortAttempts,
  validateAttempt,
} from "./attempts";
import { detectConfusions } from "./confusion";
import { updateMastery } from "./mastery";
import { createSkillGraph } from "./prerequisites";
import { mergeAttempts } from "./reconciliation";
import type {
  AttemptCategory,
  CanonicalSkillId,
  LearningAttempt,
  LearningAttemptDraft,
} from "./types";
import { isReviewEvidence } from "../review/adaptive";
import { restoreSequentialCandidate } from "../literacy/sequential";

const STUDENT = "00000000-0000-4000-8000-000000000001";
const START = "2026-09-14T08:00:00.000Z";
const END = "2026-09-14T08:00:04.000Z";

function reading(
  id: string,
  options: {
    matchType?: "match" | "close" | "no_match" | "unmeasured";
    transcript?: string | null;
    provider?: "sarvam" | "manual";
    attemptNumber?: number;
    usedFallback?: boolean;
    technical?: boolean;
    aborted?: boolean;
    category?: AttemptCategory;
    completedAt?: string;
    responseTimeMs?: number | null;
    activityId?: string;
  } = {},
): LearningAttempt {
  const matchType = options.matchType ?? "match";
  const completedAt = options.completedAt ?? END;
  return finalizeLearningAttempt(
    createReadingAttempt({
      skillId: "reading.letter.uppercase.A",
      expectedText: "A",
      transcript:
        options.transcript === undefined
          ? matchType === "no_match"
            ? "B"
            : "A"
          : options.transcript,
      matchType,
      provider: options.provider,
      attemptNumber: options.attemptNumber ?? 1,
      startedAt: new Date(Date.parse(completedAt) - 4_000).toISOString(),
      completedAt,
      responseTimeMs: options.responseTimeMs === undefined ? 4_000 : options.responseTimeMs,
      finalFallback: options.usedFallback,
      technicalFailureReason: options.technical ? "transcription" : undefined,
      aborted: options.aborted,
      category: options.category,
      activityId: options.activityId ?? "letter-a",
    }),
    STUDENT,
    id,
    completedAt,
  );
}

function writing(id: string, passed: boolean, usedDemonstration = false): LearningAttempt {
  return finalizeLearningAttempt(
    createWritingAttempt({
      skillId: "writing.letter.uppercase.A",
      passed,
      attemptNumber: 1,
      startedAt: START,
      completedAt: END,
      responseTimeMs: 4_000,
      containmentScore: passed ? 92 : 60,
      coverageScore: passed ? 90 : 55,
      strokeCount: 3,
      usedDemonstration,
      activityId: "letter-a",
    }),
    STUDENT,
    id,
    END,
  );
}

const graph = createSkillGraph([
  {
    skillId: "reading.letter.uppercase.A",
    name: "A",
    domain: "reading",
    conceptId: "uppercase_letter_recognition",
    level: "symbol_recognition",
    prerequisiteSkillIds: [],
    activities: [{ activityId: "letter-a", activityType: "reading_pronunciation" }],
  },
]);

describe("canonical learning attempt evidence", () => {
  it("classifies independent, assisted, and incorrect measured evidence", () => {
    expect(classifyAttemptEvidence(reading("success")).kind).toBe("positive");
    expect(classifyAttemptEvidence(reading("retry", { attemptNumber: 2 })).kind).toBe(
      "assisted_positive",
    );
    expect(classifyAttemptEvidence(reading("incorrect", { matchType: "no_match" })).kind).toBe(
      "negative",
    );
    expect(classifyAttemptEvidence(writing("writing-assisted", true, true)).kind).toBe(
      "assisted_positive",
    );
    expect(classifyAttemptEvidence(writing("writing-failure", false)).kind).toBe("negative");
  });

  it.each(["review", "remediation", "prerequisite", "assessment"] as const)(
    "preserves explicit %s context without changing evidence meaning",
    (category) => {
      const attempt = reading(category, { category });
      expect(getAttemptCategory(attempt)).toBe(category);
      expect(classifyAttemptEvidence(attempt).kind).toBe("positive");
    },
  );

  it("keeps manual, aborted, muted, and STT failure attempts neutral", () => {
    const manual = reading("manual", {
      matchType: "unmeasured",
      transcript: null,
      provider: "manual",
    });
    const aborted = reading("aborted", { aborted: true, transcript: null });
    const stt = reading("stt", { technical: true, transcript: null });
    for (const attempt of [manual, aborted, stt]) {
      expect(classifyAttemptEvidence(attempt)).toMatchObject({
        kind: "neutral",
        measurable: false,
        affectsMastery: false,
        affectsReview: false,
      });
    }
    expect(getAttemptCategory(manual)).toBe("manual_fallback");
    expect(getAttemptCategory(aborted)).toBe("aborted");
    expect(getAttemptCategory(stt)).toBe("technical_failure");
  });

  it("distinguishes measured full-support completion from manual fallback", () => {
    const fallback = reading("supported", { matchType: "no_match", usedFallback: true });
    expect(classifyAttemptEvidence(fallback)).toMatchObject({
      kind: "neutral",
      measurable: true,
      affectsMastery: true,
      affectsReview: false,
    });
    expect(getAttemptCategory(fallback)).toBe("remediation");
  });

  it("returns identical evidence classification for identical input", () => {
    const attempt = reading("same");
    expect(classifyAttemptEvidence(attempt)).toEqual(
      classifyAttemptEvidence(structuredClone(attempt)),
    );
  });
});

describe("canonical attempt validation and normalization", () => {
  it("normalizes graph-owned concept and content context", () => {
    const attempt = reading("normalized");
    const normalized = normalizeAttempt(attempt, { graph });
    expect(normalized.metadata).toMatchObject({
      category: "learning",
      conceptId: "uppercase_letter_recognition",
      contentId: "letter-a",
    });
  });

  it("rejects unknown skills and activities through the canonical graph", () => {
    const unknownSkill = {
      ...reading("unknown-skill"),
      skillId: "reading.letter.uppercase.Z" as CanonicalSkillId,
    } as LearningAttempt;
    expect(validateAttempt(unknownSkill, { graph }).issues.map((issue) => issue.code)).toContain(
      "unknown_skill",
    );
    expect(() =>
      normalizeAttempt(reading("unknown-activity", { activityId: "made-up" }), { graph }),
    ).toThrow("does not belong");
  });

  it.each([NaN, Infinity, -1])("rejects malformed response time %s", (responseTimeMs) => {
    const attempt = reading(`response-${String(responseTimeMs)}`, { responseTimeMs });
    expect(validateAttempt(attempt).issues.map((issue) => issue.code)).toContain(
      "invalid_response_time",
    );
    expect(isMeasuredAttempt(attempt)).toBe(false);
  });

  it("rejects malformed, reversed, and implausibly future timestamps", () => {
    expect(validateAttempt({ ...reading("bad-time"), completedAt: "bad" }).valid).toBe(false);
    expect(
      validateAttempt({ ...reading("reversed"), startedAt: "2026-09-15T00:00:00Z" }).valid,
    ).toBe(false);
    expect(
      validateAttempt(reading("future", { completedAt: "2026-09-15T00:00:00Z" }), {
        asOf: END,
        maximumFutureMs: 0,
      }).issues.map((issue) => issue.code),
    ).toContain("future_timestamp");
  });

  it("never upgrades contradictory correctness or technical state into evidence", () => {
    const positive = reading("contradiction");
    const wrongCorrectness = { ...positive, success: false } as LearningAttempt;
    const fakeTechnical = { ...positive, outcome: "technical_failure" } as LearningAttempt;
    expect(classifyAttemptEvidence(wrongCorrectness)).toMatchObject({
      valid: false,
      measurable: false,
    });
    expect(classifyAttemptEvidence(fakeTechnical)).toMatchObject({
      valid: false,
      measurable: false,
    });
  });

  it("rejects malformed Writing measurements without poisoning mastery", () => {
    const malformed = {
      ...writing("nan-writing", true),
      metadata: { ...writing("nan-writing", true).metadata, containmentScore: NaN },
    } as LearningAttempt;
    expect(classifyAttemptEvidence(malformed).valid).toBe(false);
    expect(updateMastery(null, malformed)).toMatchObject({ masteryScore: 40, evidenceCount: 0 });
  });

  it("rejects missing measured Writing evidence and malformed assistance", () => {
    const missing = {
      ...writing("missing-writing", true),
      metadata: { ...writing("missing-writing", true).metadata, coverageScore: null },
    } as LearningAttempt;
    const assistance = {
      ...reading("bad-assistance"),
      assistanceLevel: "magic" as LearningAttempt["assistanceLevel"],
    };
    expect(classifyAttemptEvidence(missing)).toMatchObject({ valid: false, measurable: false });
    expect(validateAttempt(assistance).issues.map((issue) => issue.code)).toContain(
      "invalid_assistance",
    );
  });
});

describe("attempt ordering, deduplication, and downstream neutrality", () => {
  it("deduplicates retries and rejects conflicting duplicate IDs", () => {
    const attempt = reading("duplicate");
    expect(dedupeAttempts([attempt, structuredClone(attempt)])).toHaveLength(1);
    const legacy = structuredClone(attempt);
    delete legacy.metadata.category;
    delete legacy.metadata.contentId;
    expect(mergeAttempts([legacy], [attempt])).toHaveLength(1);
    expect(() => dedupeAttempts([attempt, { ...attempt, responseTimeMs: 8_000 }])).toThrow(
      "Conflicting duplicate",
    );
    expect(mergeAttempts([attempt], [attempt])).toHaveLength(1);
  });

  it("orders same timestamps by ID and late arrivals by event time", () => {
    const first = reading("a", { completedAt: "2026-09-14T09:00:00+01:00" });
    const second = reading("b", { completedAt: "2026-09-14T08:00:00Z" });
    const late = reading("late", { completedAt: "2026-09-13T08:00:00Z" });
    expect(sortAttempts([second, late, first]).map((attempt) => attempt.id)).toEqual([
      "late",
      "a",
      "b",
    ]);
    expect(orderedUniqueAttempts([second, first, first]).map((attempt) => attempt.id)).toEqual([
      "a",
      "b",
    ]);
  });

  it("technical and manual attempts cannot change mastery or review state", () => {
    const base = updateMastery(null, reading("base"));
    const technical = reading("technical", { technical: true, transcript: null });
    const manual = reading("manual-2", {
      matchType: "unmeasured",
      transcript: null,
      provider: "manual",
    });
    for (const attempt of [technical, manual]) {
      expect(updateMastery(base, attempt)).toMatchObject({
        masteryScore: base.masteryScore,
        evidenceCount: base.evidenceCount,
      });
      expect(isReviewEvidence(attempt)).toBe(false);
    }
  });

  it("allows manual progression but does not mark aborted work complete", () => {
    const candidates = ["A", "B"].map((letter, order) => ({
      activityId: `letter-${letter.toLowerCase()}`,
      skillId: `reading.letter.uppercase.${letter}` as CanonicalSkillId,
      domain: "reading" as const,
      activityType: "reading_pronunciation" as const,
      order,
      difficulty: 1,
    }));
    const manual = reading("manual-sequence", {
      matchType: "unmeasured",
      transcript: null,
      provider: "manual",
    });
    const aborted = reading("aborted-sequence", { aborted: true, transcript: null });
    expect(restoreSequentialCandidate(candidates, [], [manual])?.activityId).toBe("letter-b");
    expect(restoreSequentialCandidate(candidates, [], [aborted])?.activityId).toBe("letter-a");
  });

  it("only a real measured incorrect response can create confusion", () => {
    const incorrect = [1, 2].map((index) => {
      const attempt = reading(`incorrect-${index}`, {
        matchType: "no_match",
        completedAt: `2026-09-14T08:00:0${index}.000Z`,
      });
      if (attempt.metadata.kind !== "reading") throw new Error("fixture");
      attempt.skillId = "reading.letter.uppercase.B";
      attempt.metadata.confusedWithSkillId = "reading.letter.uppercase.D";
      return attempt;
    });
    const technical = reading("technical-confusion", { technical: true, transcript: null });
    if (technical.metadata.kind !== "reading") throw new Error("fixture");
    technical.skillId = "reading.letter.uppercase.B";
    technical.metadata.confusedWithSkillId = "reading.letter.uppercase.D";
    expect(detectConfusions([...incorrect, technical])).toHaveLength(1);
    expect(detectConfusions([technical, { ...technical, id: "technical-2" }])).toEqual([]);
  });

  it("supports a future domain through the same generic contract", () => {
    const draft: LearningAttemptDraft = {
      skillId: "math.addition.within_10",
      domain: "math",
      activityType: "math_addition",
      startedAt: START,
      completedAt: END,
      responseTimeMs: 2_000,
      success: true,
      attemptNumber: 1,
      assistanceLevel: "none",
      outcome: "independent_success",
      metadata: { kind: "math", activityId: "math-add-1", category: "assessment" },
    };
    const math = finalizeLearningAttempt(draft, STUDENT, "math", END);
    expect(classifyAttemptEvidence(math)).toMatchObject({ kind: "positive", valid: true });
    expect(getAttemptCategory(math)).toBe("assessment");
  });
});
