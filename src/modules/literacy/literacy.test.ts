import { describe, expect, it } from "vitest";
import { createReadingAttempt, finalizeLearningAttempt } from "../adaptive/attempts";
import { discriminationCandidates } from "../adaptive/discrimination";
import { updateMastery } from "../adaptive/mastery";
import { buildReadingPrerequisites } from "../adaptive/skillGraphRegistry";
import { selectNextActivity } from "../adaptive/selector";
import { readingCandidates, writingCandidates } from "../adaptive/skills";
import type { AdaptiveCandidate, LearningAttempt, StudentSkillMastery } from "../adaptive/types";
import { DEFAULT_MASTERY_REGISTRY, getChildMasteryModel } from "../mastery";
import { getReadingItems } from "../reading";
import { getWritingItemBySkillAndSupport, getWritingItems } from "../writing";
import { sampleCharacterStrokes } from "../writing/strokeSampling";
import { buildLiteracySession, evaluateProgression, nextWritingSupport } from "./progression";

const studentId = "00000000-0000-4000-8000-000000000001";
const now = "2026-09-12T12:00:00.000Z";

function mastery(
  skillId: StudentSkillMastery["skillId"],
  score: number,
  evidenceCount: number,
  confidence = evidenceCount / 10,
): StudentSkillMastery {
  return {
    studentId,
    skillId,
    domain: skillId.startsWith("writing.") ? "writing" : "reading",
    masteryScore: score,
    attemptCount: evidenceCount,
    successfulAttemptCount: evidenceCount,
    evidenceCount,
    confidence,
    lastAttemptAt: now,
    lastSuccessAt: now,
    updatedAt: now,
  };
}

function emptyModel() {
  return getChildMasteryModel({
    studentId,
    masteries: [],
    attempts: [],
    registry: DEFAULT_MASTERY_REGISTRY,
    asOf: now,
  });
}

describe("Chapter 3 literacy registries", () => {
  it("provides every Reading level and keeps discrimination in the shared AE registry", () => {
    const items = getReadingItems();
    expect(new Set(items.map((item) => item.level))).toEqual(
      new Set([
        "symbol_recognition",
        "letter_sound",
        "simple_blending",
        "word_recognition",
        "early_fluency",
      ]),
    );
    expect(items.some((item) => item.skillId === "reading.letter.uppercase.A")).toBe(true);
    expect(items.some((item) => item.skillId === "reading.letter.lowercase.a")).toBe(true);
    expect(items.some((item) => item.skillId === "reading.sound.a")).toBe(true);
    expect(items.some((item) => item.skillId === "reading.blend.cat")).toBe(true);
    expect(items.some((item) => item.skillId === "reading.word.cvc.cat")).toBe(true);
    expect(items.some((item) => item.skillId.startsWith("reading.fluency."))).toBe(true);
    expect(discriminationCandidates().map((candidate) => candidate.activityId)).toEqual(
      expect.arrayContaining([
        "reading.discrimination.b_d.01",
        "reading.discrimination.b_p.01",
        "reading.discrimination.m_n.01",
      ]),
    );
  });

  it("authors the sound-to-blend-to-word-to-fluency prerequisite chain", () => {
    const requirements = buildReadingPrerequisites(getReadingItems());
    const bySkill = new Map(
      requirements.map((requirement) => [requirement.skillId, requirement.prerequisiteSkillIds]),
    );
    expect(bySkill.get("reading.blend.cat")).toEqual([
      "reading.sound.c",
      "reading.sound.a",
      "reading.sound.t",
    ]);
    expect(bySkill.get("reading.word.cvc.cat")).toEqual(["reading.blend.cat"]);
    expect(bySkill.get("reading.fluency.i-see-a-cat")).toEqual(["reading.word.cvc.cat"]);
  });

  it("provides every Writing support level without creating duplicate mastery skills", () => {
    const items = getWritingItems();
    expect(new Set(items.map((item) => item.supportLevel))).toEqual(
      new Set(["trace", "faded", "guided", "independent", "word_copy"]),
    );
    expect(getWritingItemBySkillAndSupport("writing.letter.uppercase.A", "trace")?.id).toBe(
      "letter-a",
    );
    expect(getWritingItemBySkillAndSupport("writing.letter.uppercase.A", "independent")?.id).toBe(
      "letter-a-independent",
    );
    expect(items.filter((item) => item.skillId === "writing.letter.uppercase.A")).toHaveLength(4);
    const word = items.find((item) => item.skillId === "writing.word.cat");
    expect(word).toBeDefined();
    expect(sampleCharacterStrokes(word!).flat()).not.toHaveLength(0);
  });
});

describe("Chapter 3 progression and sessions", () => {
  it("requires mastery, confidence, and enough evidence before declaring progression-ready", () => {
    expect(evaluateProgression(mastery("reading.sound.a", 95, 1, 0.1))).toEqual({
      ready: false,
      reason: "sparse_evidence",
    });
    expect(evaluateProgression(mastery("reading.sound.a", 95, 3, 0.2))).toEqual({
      ready: false,
      reason: "low_confidence",
    });
    expect(evaluateProgression(mastery("reading.sound.a", 55, 3, 0.3))).toEqual({
      ready: false,
      reason: "low_score",
    });
    expect(evaluateProgression(mastery("reading.sound.a", 70, 3, 0.3))).toEqual({
      ready: true,
      reason: "sufficient_mastery",
    });
  });

  it("builds bounded sessions from shared CMM signals and AE candidates", () => {
    const candidates = readingCandidates(getReadingItems());
    const session = buildLiteracySession({
      candidates,
      model: emptyModel(),
      anchorActivityId: "letter-a",
      size: 5,
    });
    expect(session.activities).toHaveLength(5);
    expect(session.activities[0]).toMatchObject({
      candidate: { activityId: "letter-a" },
      intent: "new",
    });
    expect(new Set(session.activities.map((entry) => entry.candidate.activityId)).size).toBe(5);
    expect(session.activities.every((entry) => entry.candidate.kind !== "discrimination")).toBe(
      true,
    );
    expect(
      buildLiteracySession({
        ...{ candidates, model: emptyModel(), anchorActivityId: "letter-a" },
        size: 1,
      }).activities,
    ).toHaveLength(3);
    expect(
      buildLiteracySession({
        ...{ candidates, model: emptyModel(), anchorActivityId: "letter-a" },
        size: 20,
      }).activities,
    ).toHaveLength(7);
  });

  it("advances and temporarily lowers Writing support deterministically", () => {
    expect(nextWritingSupport("trace", "success")).toBe("faded");
    expect(nextWritingSupport("faded", "success")).toBe("guided");
    expect(nextWritingSupport("guided", "success")).toBe("independent");
    expect(nextWritingSupport("independent", "struggle")).toBe("guided");
    expect(nextWritingSupport("trace", "struggle")).toBe("trace");
  });

  it("disambiguates same-skill Writing support activities during AE selection", () => {
    const candidates = writingCandidates(
      getWritingItems().filter((item) => item.skillId === "writing.letter.uppercase.A"),
    );
    const selection = selectNextActivity({
      mode: "SEQUENTIAL",
      asOf: "2026-09-13T00:00:00.000Z",
      currentSkillId: "writing.letter.uppercase.A",
      currentActivityId: "letter-a",
      candidates,
      masteries: [],
      recentHistory: [],
    });
    expect(selection.candidate.activityId).toBe("letter-a-faded");
  });
});

describe("Chapter 3 evidence safety", () => {
  it("keeps technical and unmeasured completion neutral for new Reading skills", () => {
    const base = {
      skillId: "reading.sound.a" as const,
      activityType: "listen_and_repeat" as const,
      activityId: "sound-a",
      learningLevel: "letter_sound" as const,
      expectedText: "a",
      transcript: null,
      attemptNumber: 1,
      startedAt: now,
      completedAt: now,
      responseTimeMs: null,
    };
    const technical = finalizeLearningAttempt(
      createReadingAttempt({
        ...base,
        matchType: "no_match",
        technicalFailureReason: "transcription",
      }),
      studentId,
      "10000000-0000-4000-8000-000000000001",
    );
    const unmeasured = finalizeLearningAttempt(
      createReadingAttempt({ ...base, matchType: "unmeasured", provider: "manual" }),
      studentId,
      "10000000-0000-4000-8000-000000000002",
    );
    expect(updateMastery(null, technical)).toMatchObject({ evidenceCount: 0, masteryScore: 40 });
    expect(updateMastery(null, unmeasured)).toMatchObject({ evidenceCount: 0, masteryScore: 40 });
  });

  it("keeps Reading and Writing candidates domain-independent", () => {
    const reading: AdaptiveCandidate[] = readingCandidates(getReadingItems());
    const writing: AdaptiveCandidate[] = writingCandidates(getWritingItems());
    expect(reading.every((candidate) => candidate.domain === "reading")).toBe(true);
    expect(writing.every((candidate) => candidate.domain === "writing")).toBe(true);
    const writingSkills = new Set(writing.map((candidate) => candidate.skillId));
    expect(reading.some((candidate) => writingSkills.has(candidate.skillId))).toBe(false);
  });

  it("derives Chapter 3 mastery from the existing attempt/mastery evidence only", () => {
    const attempt = finalizeLearningAttempt(
      createReadingAttempt({
        skillId: "reading.blend.cat",
        activityType: "blend_word",
        activityId: "blend-cat",
        learningLevel: "simple_blending",
        expectedText: "cat",
        transcript: "cat",
        matchType: "match",
        attemptNumber: 1,
        startedAt: now,
        completedAt: now,
        responseTimeMs: 3000,
      }),
      studentId,
      "10000000-0000-4000-8000-000000000003",
    );
    const model = getChildMasteryModel({
      studentId,
      attempts: [attempt as LearningAttempt],
      masteries: [updateMastery(null, attempt)],
      registry: DEFAULT_MASTERY_REGISTRY,
      asOf: now,
    });
    expect(model.skills.find((skill) => skill.skillId === "reading.blend.cat")).toMatchObject({
      evidenceCount: 1,
      status: "emerging",
      sufficientEvidence: false,
    });
  });
});
