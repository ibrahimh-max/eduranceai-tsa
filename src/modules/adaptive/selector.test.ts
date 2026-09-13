import { describe, expect, it } from "vitest";
import { createReadingAttempt, finalizeLearningAttempt } from "./attempts";
import { discriminationCandidates } from "./discrimination";
import { selectNextActivity } from "./selector";
import type { AdaptiveCandidate, StudentSkillMastery } from "./types";

const studentId = "00000000-0000-4000-8000-000000000001";
const now = "2026-09-03T10:00:04.000Z";
const candidates: AdaptiveCandidate[] = [
  {
    activityId: "letter-a",
    skillId: "reading.letter.uppercase.A",
    domain: "reading",
    activityType: "reading_pronunciation",
    order: 10,
    difficulty: 1,
  },
  {
    activityId: "letter-b",
    skillId: "reading.letter.uppercase.B",
    domain: "reading",
    activityType: "reading_pronunciation",
    order: 20,
    difficulty: 1,
  },
  {
    activityId: "letter-d",
    skillId: "reading.letter.uppercase.D",
    domain: "reading",
    activityType: "reading_pronunciation",
    order: 30,
    difficulty: 1,
  },
];

function mastery(
  skillId: StudentSkillMastery["skillId"],
  score: number,
  evidence = 3,
): StudentSkillMastery {
  return {
    studentId,
    skillId,
    domain: "reading",
    masteryScore: score,
    attemptCount: evidence,
    successfulAttemptCount: evidence,
    evidenceCount: evidence,
    confidence: evidence / 10,
    lastAttemptAt: now,
    lastSuccessAt: now,
    updatedAt: now,
  };
}

function attempt(
  skillId:
    "reading.letter.uppercase.A" | "reading.letter.uppercase.B" | "reading.letter.uppercase.D",
  transcript: string,
  confusedWithSkillId?: "reading.letter.uppercase.B" | "reading.letter.uppercase.D",
) {
  return finalizeLearningAttempt(
    createReadingAttempt({
      skillId,
      expectedText: skillId.split(".").at(-1)!,
      transcript,
      matchType: transcript === skillId.split(".").at(-1) ? "match" : "no_match",
      attemptNumber: 1,
      startedAt: "2026-09-03T10:00:00.000Z",
      completedAt: now,
      responseTimeMs: 4_000,
      confusedWithSkillId,
    }),
    studentId,
  );
}

describe("adaptive selector", () => {
  it("revisits a weak current skill after an incorrect attempt", () => {
    const result = selectNextActivity({
      mode: "ADAPTIVE",
      asOf: now,
      currentSkillId: "reading.letter.uppercase.A",
      candidates,
      masteries: [mastery("reading.letter.uppercase.A", 35)],
      recentHistory: [attempt("reading.letter.uppercase.A", "B", "reading.letter.uppercase.B")],
    });
    expect(result.candidate.skillId).toBe("reading.letter.uppercase.A");
    expect(result.reason).toBe("weak_mastery");
  });

  it("advances a strong skill with enough evidence", () => {
    const result = selectNextActivity({
      mode: "ADAPTIVE",
      asOf: now,
      currentSkillId: "reading.letter.uppercase.A",
      candidates,
      masteries: [mastery("reading.letter.uppercase.A", 84)],
      recentHistory: [],
    });
    expect(result.candidate.skillId).toBe("reading.letter.uppercase.B");
    expect(result.reason).toBe("new_learning_ready");
  });

  it("reinforces an unresolved prerequisite before advancement", () => {
    const wordCandidate: AdaptiveCandidate = {
      activityId: "word-bad",
      skillId: "reading.word.cvc.bad",
      domain: "reading",
      activityType: "reading_pronunciation",
      order: 20,
      difficulty: 3,
    };
    const result = selectNextActivity({
      mode: "PREREQUISITE",
      asOf: now,
      currentSkillId: "reading.letter.uppercase.A",
      candidates: [candidates[0], wordCandidate, candidates[2]],
      masteries: [mastery("reading.letter.uppercase.A", 84)],
      recentHistory: [],
      prerequisites: [
        {
          skillId: "reading.word.cvc.bad",
          prerequisiteSkillIds: ["reading.letter.uppercase.D"],
        },
      ],
    });
    expect(result.candidate.skillId).toBe("reading.letter.uppercase.D");
    expect(result.reason).toBe("prerequisite_gap");
  });

  it("prioritizes a real discrimination candidate after repeated confusion", () => {
    const history = [
      attempt("reading.letter.uppercase.B", "D", "reading.letter.uppercase.D"),
      attempt("reading.letter.uppercase.B", "D", "reading.letter.uppercase.D"),
    ];
    const result = selectNextActivity({
      mode: "REMEDIATION",
      asOf: now,
      currentSkillId: "reading.letter.uppercase.B",
      candidates: [...candidates, ...discriminationCandidates()],
      masteries: [
        mastery("reading.letter.uppercase.B", 45),
        mastery("reading.letter.uppercase.D", 47),
        mastery("reading.letter.uppercase.A", 83),
      ],
      recentHistory: history,
    });
    expect(result.candidate.activityId).toBe("reading.discrimination.b_d.01");
    expect(result.reason).toBe("active_remediation");
  });

  it("uses stable progression when matching remediation content is unavailable", () => {
    const history = [
      attempt("reading.letter.uppercase.B", "D", "reading.letter.uppercase.D"),
      attempt("reading.letter.uppercase.B", "D", "reading.letter.uppercase.D"),
    ];
    const result = selectNextActivity({
      mode: "REMEDIATION",
      asOf: now,
      currentSkillId: "reading.letter.uppercase.B",
      candidates,
      masteries: [
        mastery("reading.letter.uppercase.B", 45),
        mastery("reading.letter.uppercase.D", 47),
        mastery("reading.letter.uppercase.A", 83),
      ],
      recentHistory: history,
    });
    expect(result.candidate.skillId).toBe("reading.letter.uppercase.D");
    expect(result.reason).toBe("fallback_static_order");
  });

  it("uses stable static order when adaptive state is unavailable", () => {
    const result = selectNextActivity({
      mode: "ADAPTIVE",
      asOf: now,
      currentSkillId: "reading.letter.uppercase.A",
      candidates,
      masteries: null,
      recentHistory: [],
    });
    expect(result.candidate.skillId).toBe("reading.letter.uppercase.B");
    expect(result.reason).toBe("fallback_static_order");
  });

  it("does not let review state override explicit sequential progression", () => {
    const result = selectNextActivity({
      mode: "SEQUENTIAL",
      asOf: now,
      currentSkillId: "reading.letter.uppercase.A",
      currentActivityId: "letter-a",
      candidates,
      masteries: [mastery("reading.letter.uppercase.A", 48, 1)],
      recentHistory: [attempt("reading.letter.uppercase.A", "A")],
    });
    expect(result.candidate.activityId).toBe("letter-b");
    expect(result.reason).toBe("sequential_next");
  });
});
