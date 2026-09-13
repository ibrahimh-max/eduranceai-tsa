import { EVIDENCE_FOR_FULL_CONFIDENCE, SPEED_EXPECTATIONS } from "../adaptive/constants";
import { classifyAttemptEvidence } from "../adaptive/attempts";
import { detectConfusions, getActiveConfusions } from "../adaptive/confusion";
import { deriveAdaptiveReviews } from "../review/adaptive";
import type {
  CanonicalSkillId,
  LearningAttempt,
  LearningDomain,
  ConfusionSignal,
  StudentSkillMastery,
} from "../adaptive/types";
import {
  affectsSkill,
  getMasteryHistory,
  isMeasurableAttempt,
  orderedUniqueAttempts,
} from "./history";
import type {
  ChildMasteryInput,
  ChildMasteryModel,
  ConceptMasteryView,
  DomainMasteryView,
  LearningSignals,
  MasteryHistoryEvent,
  MasteryStatus,
  MasteryTrend,
  ResponseTimePattern,
  SkillMasteryView,
} from "./types";

const MIN_SUFFICIENT_EVIDENCE = 3;
const RECENT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const STALE_AFTER_MS = 60 * 24 * 60 * 60 * 1000;
const round = (value: number) => Math.round(value * 100) / 100;
const clamp = (value: number) => Math.max(0, Math.min(1, value));

export function getMasteryStatus(
  masteryScore: number | null,
  evidenceCount: number,
  sufficientEvidence = evidenceCount >= MIN_SUFFICIENT_EVIDENCE,
): MasteryStatus {
  if (masteryScore === null || evidenceCount === 0) return "not_assessed";
  if (!sufficientEvidence || masteryScore < 45) return "emerging";
  if (masteryScore < 80) return "developing";
  if (masteryScore < 90) return "strong";
  return "mastered";
}

function trendFromHistory(history: readonly MasteryHistoryEvent[]): MasteryTrend {
  const measurable = history.filter((event) => event.evidenceIncluded).slice(-6);
  if (measurable.length < 2) return "insufficient_evidence";
  const movement = round(measurable.reduce((sum, event) => sum + event.delta, 0));
  return movement > 2 ? "improving" : movement < -2 ? "declining" : "stable";
}

function responsePattern(attempts: readonly LearningAttempt[]): ResponseTimePattern {
  const timed = attempts.filter(
    (attempt) =>
      isMeasurableAttempt(attempt) &&
      attempt.responseTimeMs !== null &&
      Number.isFinite(attempt.responseTimeMs) &&
      SPEED_EXPECTATIONS[attempt.activityType],
  );
  if (timed.length < 2) return "insufficient_evidence";
  const fast = timed.filter(
    (attempt) =>
      attempt.responseTimeMs! <= SPEED_EXPECTATIONS[attempt.activityType]!.fastAtOrBelowMs,
  ).length;
  const slow = timed.filter(
    (attempt) => attempt.responseTimeMs! > SPEED_EXPECTATIONS[attempt.activityType]!.slowAboveMs,
  ).length;
  return fast / timed.length >= 0.6 ? "fast" : slow / timed.length >= 0.6 ? "slow" : "typical";
}

function effectiveConfidence(mastery: StudentSkillMastery, attempts: readonly LearningAttempt[]) {
  const relevant = attempts.filter(
    (attempt) => affectsSkill(attempt, mastery.skillId) && isMeasurableAttempt(attempt),
  );
  if (relevant.length === 0)
    return round(
      clamp(Math.min(mastery.confidence, mastery.evidenceCount / EVIDENCE_FOR_FULL_CONFIDENCE)),
    );
  const quality = relevant.reduce(
    (sum, attempt) => sum + classifyAttemptEvidence(attempt).weight,
    0,
  );
  return round(clamp(Math.min(mastery.confidence, quality / EVIDENCE_FOR_FULL_CONFIDENCE)));
}

function skillView(
  skillId: CanonicalSkillId,
  mastery: StudentSkillMastery | undefined,
  attempts: readonly LearningAttempt[],
  history: readonly MasteryHistoryEvent[],
  asOfMs: number,
): SkillMasteryView {
  const skillAttempts = attempts.filter((attempt) => affectsSkill(attempt, skillId));
  const measured = skillAttempts.filter(isMeasurableAttempt);
  const assisted = measured.filter((attempt) => attempt.assistanceLevel !== "none").length;
  const evidenceCount = mastery?.evidenceCount ?? measured.length;
  const sufficientEvidence = evidenceCount >= MIN_SUFFICIENT_EVIDENCE;
  return {
    skillId,
    domain:
      mastery?.domain ?? skillAttempts[0]?.domain ?? (skillId.split(".")[0] as LearningDomain),
    masteryScore: mastery?.masteryScore ?? null,
    evidenceCount,
    confidence: mastery ? effectiveConfidence(mastery, attempts) : 0,
    status: getMasteryStatus(mastery?.masteryScore ?? null, evidenceCount, sufficientEvidence),
    lastAttemptAt: mastery?.lastAttemptAt ?? skillAttempts.at(-1)?.completedAt ?? null,
    lastSuccessAt: mastery?.lastSuccessAt ?? null,
    trend: trendFromHistory(
      history.filter(
        (event) =>
          event.skillId === skillId &&
          asOfMs - Date.parse(event.occurredAt) >= 0 &&
          asOfMs - Date.parse(event.occurredAt) <= RECENT_WINDOW_MS,
      ),
    ),
    recentAttemptCount: skillAttempts.filter((attempt) => {
      const age = asOfMs - Date.parse(attempt.completedAt);
      return age >= 0 && age <= RECENT_WINDOW_MS;
    }).length,
    assistanceDependence: measured.length ? round(assisted / measured.length) : 0,
    sufficientEvidence,
    responseTimePattern: responsePattern(skillAttempts),
  };
}

function aggregateTrend(trends: readonly MasteryTrend[]): MasteryTrend {
  const useful = trends.filter((trend) => trend !== "insufficient_evidence");
  if (useful.length === 0) return "insufficient_evidence";
  const value = useful.reduce(
    (sum, trend) => sum + (trend === "improving" ? 1 : trend === "declining" ? -1 : 0),
    0,
  );
  return value > 0 ? "improving" : value < 0 ? "declining" : "stable";
}

function rank(skills: readonly SkillMasteryView[], direction: "strong" | "weak") {
  return skills
    .filter((skill) => skill.masteryScore !== null)
    .sort((a, b) =>
      direction === "strong"
        ? b.masteryScore! - a.masteryScore! || a.skillId.localeCompare(b.skillId)
        : a.masteryScore! - b.masteryScore! || a.skillId.localeCompare(b.skillId),
    )
    .slice(0, 5)
    .map((skill) => skill.skillId);
}

function conceptView(
  definition: ChildMasteryInput["registry"]["concepts"][number],
  skills: readonly SkillMasteryView[],
): ConceptMasteryView {
  const members = definition.skillIds
    .map((id) => skills.find((skill) => skill.skillId === id))
    .filter(Boolean) as SkillMasteryView[];
  const assessed = members.filter(
    (skill) => skill.masteryScore !== null && skill.evidenceCount > 0,
  );
  const score = assessed.length
    ? round(assessed.reduce((sum, skill) => sum + skill.masteryScore!, 0) / assessed.length)
    : null;
  const coverage = assessed.length / Math.max(1, definition.skillIds.length);
  const confidence = assessed.length
    ? round(
        clamp(
          (assessed.reduce((sum, skill) => sum + skill.confidence, 0) / assessed.length) * coverage,
        ),
      )
    : 0;
  const evidenceCount = assessed.reduce((sum, skill) => sum + skill.evidenceCount, 0);
  const sufficient = evidenceCount >= MIN_SUFFICIENT_EVIDENCE && coverage >= 0.2;
  return {
    conceptId: definition.conceptId,
    domain: definition.domain,
    masteryScore: score,
    confidence,
    evidenceCount,
    status: getMasteryStatus(score, evidenceCount, sufficient),
    strongestSkills: rank(assessed, "strong"),
    weakestSkills: rank(assessed, "weak"),
    trend: aggregateTrend(assessed.map((skill) => skill.trend)),
    assessedSkillCount: assessed.length,
    totalKnownSkillCount: definition.skillIds.length,
  };
}

function domainView(
  domain: LearningDomain,
  skills: readonly SkillMasteryView[],
  confusions: readonly ConfusionSignal[],
): DomainMasteryView {
  const known = skills.filter((skill) => skill.domain === domain);
  const assessed = known.filter((skill) => skill.masteryScore !== null && skill.evidenceCount > 0);
  const score = assessed.length
    ? round(assessed.reduce((sum, skill) => sum + skill.masteryScore!, 0) / assessed.length)
    : null;
  const coverage = assessed.length / Math.max(1, known.length);
  const confidence = assessed.length
    ? round(
        clamp(
          (assessed.reduce((sum, skill) => sum + skill.confidence, 0) / assessed.length) * coverage,
        ),
      )
    : 0;
  const evidence = assessed.reduce((sum, skill) => sum + skill.evidenceCount, 0);
  const sufficient = evidence >= MIN_SUFFICIENT_EVIDENCE && coverage >= 0.2;
  return {
    domain,
    masteryScore: score,
    confidence,
    assessedSkillCount: assessed.length,
    totalKnownSkillCount: known.length,
    status: getMasteryStatus(score, evidence, sufficient),
    strengths: rank(
      assessed.filter((skill) => skill.masteryScore! >= 80),
      "strong",
    ),
    weaknesses: rank(
      assessed.filter((skill) => skill.masteryScore! < 60),
      "weak",
    ),
    unresolvedConfusions: getActiveConfusions(confusions).filter(
      (confusion) => confusion.domain === domain,
    ),
    trend: aggregateTrend(assessed.map((skill) => skill.trend)),
  };
}

function learningSignals(
  skills: readonly SkillMasteryView[],
  attempts: readonly LearningAttempt[],
  asOfMs: number,
  confusions: readonly ConfusionSignal[],
): LearningSignals {
  const ids = [...new Set(attempts.map((attempt) => attempt.skillId))];
  const bySkill = (id: CanonicalSkillId) => attempts.filter((attempt) => attempt.skillId === id);
  const repeatedIncorrect = ids
    .map((skillId) => {
      const failures = bySkill(skillId).filter(
        (attempt) => isMeasurableAttempt(attempt) && attempt.outcome === "incorrect",
      );
      return failures.length >= 2
        ? { skillId, count: failures.length, lastObservedAt: failures.at(-1)!.completedAt }
        : null;
    })
    .filter(Boolean) as LearningSignals["repeatedIncorrect"];
  const dependence = (predicate: (attempt: LearningAttempt) => boolean) =>
    ids
      .map((skillId) => {
        const measured = bySkill(skillId).filter(isMeasurableAttempt);
        const count = measured.filter(predicate).length;
        return measured.length && count
          ? { skillId, ratio: round(count / measured.length), attemptCount: measured.length }
          : null;
      })
      .filter(Boolean) as LearningSignals["retryDependence"];
  const responseTimePatterns = ids.map((skillId) => {
    const timed = bySkill(skillId).filter(
      (attempt) => isMeasurableAttempt(attempt) && attempt.responseTimeMs !== null,
    );
    return {
      skillId,
      pattern: responsePattern(timed),
      measuredAttemptCount: timed.length,
      averageResponseTimeMs: timed.length
        ? Math.round(
            timed.reduce((sum, attempt) => sum + attempt.responseTimeMs!, 0) / timed.length,
          )
        : null,
    };
  });
  return {
    unresolvedConfusions: getActiveConfusions(confusions),
    activeConfusions: getActiveConfusions(confusions),
    recentlyResolvedConfusions: confusions.filter((signal) => signal.recentlyResolved),
    recurringConfusions: confusions.filter((signal) => signal.recurring),
    repeatedIncorrect,
    retryDependence: dependence((attempt) => attempt.outcome === "retry_success"),
    assistedSuccessDependence: dependence((attempt) => attempt.outcome === "assisted_success"),
    technicalFailureCount: attempts.filter((attempt) => attempt.outcome === "technical_failure")
      .length,
    unmeasuredAttemptCount: attempts.filter((attempt) => attempt.outcome === "unmeasured").length,
    recentImprovement: skills
      .filter((skill) => skill.trend === "improving")
      .map((skill) => skill.skillId),
    recentRegression: skills
      .filter((skill) => skill.trend === "declining")
      .map((skill) => skill.skillId),
    responseTimePatterns,
    lowEvidenceSkills: skills
      .filter((skill) => skill.evidenceCount > 0 && !skill.sufficientEvidence)
      .map((skill) => skill.skillId),
    staleSkills: skills
      .filter((skill) => {
        const latest = attempts
          .filter((attempt) => affectsSkill(attempt, skill.skillId) && isMeasurableAttempt(attempt))
          .at(-1);
        return latest ? asOfMs - Date.parse(latest.completedAt) > STALE_AFTER_MS : false;
      })
      .map((skill) => skill.skillId),
    dueReviews: [],
    overdueReviews: [],
    retentionRisk: [],
    recentlyStrengthened: [],
    relearning: [],
  };
}

export function getChildMasteryModel(input: ChildMasteryInput): ChildMasteryModel {
  const generatedAt = input.asOf;
  const asOfMs = Date.parse(generatedAt);
  if (!Number.isFinite(asOfMs)) throw new Error("Child mastery asOf must be a valid timestamp");
  const masteries = input.masteries.filter((mastery) => mastery.studentId === input.studentId);
  const attempts = orderedUniqueAttempts(
    input.attempts.filter((attempt) => attempt.studentId === input.studentId),
  );
  const history = getMasteryHistory(attempts);
  const knownIds = new Set<CanonicalSkillId>();
  input.registry.concepts.forEach((concept) => concept.skillIds.forEach((id) => knownIds.add(id)));
  masteries.forEach((mastery) => knownIds.add(mastery.skillId));
  attempts.forEach((attempt) => knownIds.add(attempt.skillId));
  const masteryMap = new Map(masteries.map((mastery) => [mastery.skillId, mastery]));
  const skills = [...knownIds]
    .sort()
    .map((id) => skillView(id, masteryMap.get(id), attempts, history, asOfMs));
  const concepts = input.registry.concepts.map((definition) => conceptView(definition, skills));
  const confusions = detectConfusions(attempts, {
    ...input.confusionOptions,
    asOf: input.asOf,
  });
  const domains = [...new Set(skills.map((skill) => skill.domain))]
    .sort()
    .map((domain) => domainView(domain, skills, confusions));
  const reviews = deriveAdaptiveReviews({ ...input, masteries, attempts, confusions });
  const signals = learningSignals(skills, attempts, asOfMs, confusions);
  signals.dueReviews = reviews.filter((r) => r.state === "due").map((r) => r.skillId);
  signals.overdueReviews = reviews.filter((r) => r.state === "overdue").map((r) => r.skillId);
  signals.retentionRisk = reviews.filter((r) => r.retentionRisk > 0).map((r) => r.skillId);
  signals.recentlyStrengthened = reviews
    .filter((r) => r.recentlyStrengthened)
    .map((r) => r.skillId);
  signals.relearning = reviews.filter((r) => r.state === "relearning").map((r) => r.skillId);
  return {
    studentId: input.studentId,
    generatedAt,
    skills,
    concepts,
    domains,
    signals,
    reviews,
    history,
  };
}

export const getSkillMastery = (model: ChildMasteryModel, skillId: CanonicalSkillId) =>
  model.skills.find((skill) => skill.skillId === skillId) ?? null;
export const getConceptMastery = (model: ChildMasteryModel, conceptId: string) =>
  model.concepts.find((concept) => concept.conceptId === conceptId) ?? null;
export const getDomainMastery = (model: ChildMasteryModel, domain: LearningDomain) =>
  model.domains.find((entry) => entry.domain === domain) ?? null;
export const getLearningSignals = (model: ChildMasteryModel) => model.signals;
