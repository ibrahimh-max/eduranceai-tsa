import {
  ASSISTANCE_MULTIPLIER,
  EVIDENCE_FOR_FULL_CONFIDENCE,
  INITIAL_MASTERY_SCORE,
  MASTERY_BANDS,
  OUTCOME_BASE_DELTA,
  SPEED_EXPECTATIONS,
} from "./constants";
import { classifyAttemptEvidence } from "./attempts";
import type {
  CanonicalSkillId,
  LearningAttempt,
  MasteryBand,
  MasteryGroupSummary,
  StudentSkillMastery,
} from "./types";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundScore(value: number): number {
  return Math.round(value * 100) / 100;
}

export function getMasteryBand(score: number): MasteryBand {
  if (score <= MASTERY_BANDS.needsSupportMax) return "needs_support";
  if (score <= MASTERY_BANDS.developingMax) return "developing";
  if (score <= MASTERY_BANDS.practisingMax) return "practising";
  if (score <= MASTERY_BANDS.strongMax) return "strong";
  return "mastered";
}

export function createInitialMastery(attempt: LearningAttempt): StudentSkillMastery {
  return {
    studentId: attempt.studentId,
    skillId: attempt.skillId,
    domain: attempt.domain,
    masteryScore: INITIAL_MASTERY_SCORE,
    attemptCount: 0,
    successfulAttemptCount: 0,
    evidenceCount: 0,
    confidence: 0,
    lastAttemptAt: null,
    lastSuccessAt: null,
    updatedAt: attempt.completedAt,
  };
}

function speedAdjustment(attempt: LearningAttempt): number {
  const expectation = SPEED_EXPECTATIONS[attempt.activityType];
  const duration = attempt.responseTimeMs;
  if (!expectation || duration == null || !Number.isFinite(duration) || attempt.success !== true)
    return 0;
  if (duration <= expectation.fastAtOrBelowMs) return expectation.maximumAdjustment;
  if (duration > expectation.slowAboveMs) return -expectation.maximumAdjustment;
  return 0;
}

function writingQualityAdjustment(attempt: LearningAttempt): number {
  if (attempt.domain !== "writing" || attempt.success !== true) return 0;
  const containment = attempt.metadata.containmentScore;
  const coverage = attempt.metadata.coverageScore;
  if (
    containment == null ||
    coverage == null ||
    !Number.isFinite(containment) ||
    !Number.isFinite(coverage)
  )
    return 0;
  const quality = (containment + coverage) / 2;
  if (quality >= 92) return 2;
  if (quality >= 82) return 1;
  if (quality < 75) return -1;
  return 0;
}

export function updateMastery(
  previous: StudentSkillMastery | null | undefined,
  attempt: LearningAttempt,
): StudentSkillMastery {
  const base = previous ?? createInitialMastery(attempt);
  const evidence = classifyAttemptEvidence(attempt);
  const rawDelta = evidence.affectsMastery ? OUTCOME_BASE_DELTA[attempt.outcome] : 0;
  const assistanceMultiplier = rawDelta > 0 ? ASSISTANCE_MULTIPLIER[attempt.assistanceLevel] : 1;
  let delta = rawDelta * assistanceMultiplier;
  if (evidence.affectsMastery) {
    delta += speedAdjustment(attempt);
    delta += writingQualityAdjustment(attempt) * assistanceMultiplier;
  }

  // Evidence near the top of the scale should move more slowly; negative
  // evidence remains modest and never erases substantial history at once.
  if (delta > 0) delta *= clamp(1 - base.masteryScore / 140, 0.25, 1);
  if (delta < 0) delta *= clamp(0.5 + base.masteryScore / 200, 0.5, 1);

  const evidenceCount = base.evidenceCount + (evidence.affectsMastery ? 1 : 0);
  const successfulAttemptCount =
    base.successfulAttemptCount + (evidence.affectsMastery && attempt.success === true ? 1 : 0);
  const masteryScore = roundScore(clamp(base.masteryScore + delta, 0, 100));

  return {
    ...base,
    studentId: attempt.studentId,
    skillId: attempt.skillId,
    domain: attempt.domain,
    masteryScore,
    attemptCount: base.attemptCount + 1,
    successfulAttemptCount,
    evidenceCount,
    confidence: roundScore(clamp(evidenceCount / EVIDENCE_FOR_FULL_CONFIDENCE, 0, 1)),
    lastAttemptAt: attempt.completedAt,
    lastSuccessAt:
      evidence.affectsMastery && attempt.success === true
        ? attempt.completedAt
        : base.lastSuccessAt,
    updatedAt: attempt.completedAt,
  };
}

export function summarizeMasteryGroup(
  groupId: string,
  childSkillIds: CanonicalSkillId[],
  masteries: StudentSkillMastery[],
): MasteryGroupSummary {
  const bySkill = new Map(masteries.map((mastery) => [mastery.skillId, mastery]));
  const observed = childSkillIds
    .map((id) => bySkill.get(id))
    .filter(Boolean) as StudentSkillMastery[];
  if (observed.length === 0) {
    return {
      groupId,
      masteryScore: null,
      confidence: 0,
      observedItems: 0,
      totalItems: childSkillIds.length,
      band: "unknown",
    };
  }

  const masteryScore = roundScore(
    observed.reduce((sum, mastery) => sum + mastery.masteryScore, 0) / observed.length,
  );
  const evidenceConfidence =
    observed.reduce((sum, mastery) => sum + mastery.confidence, 0) / observed.length;
  const coverage = observed.length / Math.max(1, childSkillIds.length);
  return {
    groupId,
    masteryScore,
    confidence: roundScore(evidenceConfidence * coverage),
    observedItems: observed.length,
    totalItems: childSkillIds.length,
    band: getMasteryBand(masteryScore),
  };
}
