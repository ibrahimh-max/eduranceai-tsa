import {
  DISCRIMINATION_INCORRECT_DELTA,
  DISCRIMINATION_SUCCESS_DELTA,
  EVIDENCE_FOR_FULL_CONFIDENCE,
  INITIAL_MASTERY_SCORE,
} from "./constants";
import { classifyAttemptEvidence } from "./attempts";
import type {
  AdaptiveCandidate,
  DiscriminationActivity,
  ReadingDiscriminationLearningAttempt,
  ReadingSkillId,
  StudentSkillMastery,
} from "./types";

const skill = (letter: string): ReadingSkillId => `reading.letter.lowercase.${letter}`;

export const READING_DISCRIMINATION_ACTIVITIES: readonly DiscriminationActivity[] = [
  {
    id: "reading.discrimination.b_d.01",
    type: "discrimination",
    targetSkillIds: [skill("b"), skill("d")],
    prompt: "Tap lowercase b",
    choices: ["b", "d"],
    correctChoice: "b",
    domain: "reading",
    order: 10,
  },
  {
    id: "reading.discrimination.b_d.02",
    type: "discrimination",
    targetSkillIds: [skill("b"), skill("d")],
    prompt: "Tap lowercase d",
    choices: ["b", "d"],
    correctChoice: "d",
    domain: "reading",
    order: 20,
  },
  {
    id: "reading.discrimination.b_p.01",
    type: "discrimination",
    targetSkillIds: [skill("b"), skill("p")],
    prompt: "Tap lowercase b",
    choices: ["b", "p"],
    correctChoice: "b",
    domain: "reading",
    order: 30,
  },
  {
    id: "reading.discrimination.b_p.02",
    type: "discrimination",
    targetSkillIds: [skill("b"), skill("p")],
    prompt: "Tap lowercase p",
    choices: ["b", "p"],
    correctChoice: "p",
    domain: "reading",
    order: 40,
  },
  {
    id: "reading.discrimination.m_n.01",
    type: "discrimination",
    targetSkillIds: [skill("m"), skill("n")],
    prompt: "Tap lowercase m",
    choices: ["m", "n"],
    correctChoice: "m",
    domain: "reading",
    order: 50,
  },
  {
    id: "reading.discrimination.m_n.02",
    type: "discrimination",
    targetSkillIds: [skill("m"), skill("n")],
    prompt: "Tap lowercase n",
    choices: ["m", "n"],
    correctChoice: "n",
    domain: "reading",
    order: 60,
  },
] as const;

export function getDiscriminationActivity(id: string): DiscriminationActivity | null {
  return READING_DISCRIMINATION_ACTIVITIES.find((activity) => activity.id === id) ?? null;
}

export function discriminationCandidates(): AdaptiveCandidate[] {
  return READING_DISCRIMINATION_ACTIVITIES.map((activity) => ({
    activityId: activity.id,
    skillId: skill(activity.correctChoice),
    domain: activity.domain,
    activityType: "reading_discrimination",
    order: activity.order,
    difficulty: 1,
    conceptId: "reading.letter.lowercase.confusion",
    contentType: "reading_discrimination",
    sequenceIndex: activity.order,
    prerequisiteIds: [],
    reviewEligible: false,
    remediationEligible: true,
    sessionCompatibility: ["ADAPTIVE", "REMEDIATION", "MIXED"],
    kind: "discrimination",
    targetSkillIds: [...activity.targetSkillIds],
  }));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export function updateDiscriminationMasteries(
  previous: StudentSkillMastery[],
  attempt: ReadingDiscriminationLearningAttempt,
): StudentSkillMastery[] {
  const evidence = classifyAttemptEvidence(attempt);
  const delta = evidence.affectsMastery
    ? attempt.success
      ? DISCRIMINATION_SUCCESS_DELTA
      : DISCRIMINATION_INCORRECT_DELTA
    : 0;

  return attempt.metadata.targetSkillIds.map((skillId) => {
    const current = previous.find((mastery) => mastery.skillId === skillId);
    const evidenceCount = (current?.evidenceCount ?? 0) + (evidence.affectsMastery ? 1 : 0);
    const successfulAttemptCount =
      (current?.successfulAttemptCount ?? 0) + (evidence.affectsMastery && attempt.success ? 1 : 0);
    return {
      studentId: attempt.studentId,
      skillId,
      domain: "reading",
      masteryScore: round(clamp((current?.masteryScore ?? INITIAL_MASTERY_SCORE) + delta, 0, 100)),
      attemptCount: (current?.attemptCount ?? 0) + 1,
      successfulAttemptCount,
      evidenceCount,
      confidence: round(clamp(evidenceCount / EVIDENCE_FOR_FULL_CONFIDENCE, 0, 1)),
      lastAttemptAt: attempt.completedAt,
      lastSuccessAt:
        evidence.affectsMastery && attempt.success
          ? attempt.completedAt
          : (current?.lastSuccessAt ?? null),
      updatedAt: attempt.completedAt,
    };
  });
}
