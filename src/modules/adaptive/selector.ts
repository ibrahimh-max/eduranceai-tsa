import {
  ADVANCEMENT_MASTERY_SCORE,
  CONFUSION_RESOLUTION_SUCCESSES,
  MAX_REMEDIATION_ATTEMPTS_PER_CONFUSION,
  MIN_EVIDENCE_TO_ADVANCE_BY_MASTERY,
  REPEATED_NO_PROGRESS_COUNT,
  SPEED_EXPECTATIONS,
  WEAK_MASTERY_SCORE,
} from "./constants";
import { detectConfusions } from "./confusion";
import { deriveAdaptiveReviews, isReviewEvidence } from "../review/adaptive";
import { getDueSkills } from "../review/scheduler";
import { REVIEW_CONFIG } from "../review/config";
import { unresolvedPrerequisites } from "./prerequisites";
import type {
  AdaptiveCandidate,
  AdaptiveSelection,
  CanonicalSkillId,
  LearningAttempt,
  SkillPrerequisite,
  StudentSkillMastery,
} from "./types";

export interface SelectNextActivityInput {
  currentSkillId: CanonicalSkillId;
  currentActivityId?: string;
  progressionSkillId?: CanonicalSkillId;
  candidates: AdaptiveCandidate[];
  masteries: StudentSkillMastery[] | null;
  recentHistory: LearningAttempt[];
  prerequisites?: SkillPrerequisite[];
  reviewDueSkillIds?: CanonicalSkillId[];
  /** Clock is provided by the application boundary, never read in this selector. */
  asOf?: string;
}

function orderedCandidates(candidates: AdaptiveCandidate[]): AdaptiveCandidate[] {
  return [...candidates].sort(
    (a, b) => a.order - b.order || a.activityId.localeCompare(b.activityId),
  );
}

function staticNext(
  currentSkillId: CanonicalSkillId,
  candidates: AdaptiveCandidate[],
  currentActivityId?: string,
): AdaptiveCandidate {
  const ordered = orderedCandidates(candidates);
  const currentIndex = ordered.findIndex((candidate) =>
    currentActivityId
      ? candidate.activityId === currentActivityId
      : candidate.skillId === currentSkillId,
  );
  if (currentIndex < 0) return ordered[0];
  return ordered[currentIndex + 1] ?? ordered[currentIndex];
}

function selection(
  candidate: AdaptiveCandidate,
  reason: AdaptiveSelection["reason"],
  details: string,
): AdaptiveSelection {
  return { candidate, reason, details };
}

export function selectNextActivity(input: SelectNextActivityInput): AdaptiveSelection {
  if (input.candidates.length === 0)
    throw new Error("Adaptive selector requires at least one candidate");
  const standardCandidates = input.candidates.filter(
    (candidate) => candidate.kind !== "discrimination",
  );
  const progressionSkillId = input.progressionSkillId ?? input.currentSkillId;
  const fallback = staticNext(
    progressionSkillId,
    standardCandidates.length > 0 ? standardCandidates : input.candidates,
    input.currentActivityId,
  );
  if (input.masteries === null) {
    return selection(
      fallback,
      "adaptive_state_unavailable_static_fallback",
      "Mastery state was unavailable, so the stable content order was used.",
    );
  }

  const bySkill = new Map(input.masteries.map((mastery) => [mastery.skillId, mastery]));
  const currentCandidate =
    standardCandidates.find((candidate) =>
      input.currentActivityId
        ? candidate.activityId === input.currentActivityId
        : candidate.skillId === progressionSkillId,
    ) ?? fallback;
  const currentMastery = bySkill.get(progressionSkillId);
  const lastAttempt = [...input.recentHistory]
    .reverse()
    .find((attempt) => attempt.skillId === progressionSkillId);

  const confusion = detectConfusions(input.recentHistory).find((signal) => !signal.resolved);
  if (confusion) {
    const remediationAttempts = input.recentHistory.filter(
      (attempt) =>
        attempt.domain === "reading" &&
        attempt.activityType === "reading_discrimination" &&
        attempt.completedAt > confusion.lastObservedAt &&
        confusion.skillIds.every((skillId) =>
          attempt.metadata.targetSkillIds.some((targetSkillId) => targetSkillId === skillId),
        ),
    );
    const remediationSuccesses = remediationAttempts.filter(
      (attempt) => attempt.outcome === "independent_success",
    ).length;
    if (
      remediationAttempts.length >= MAX_REMEDIATION_ATTEMPTS_PER_CONFUSION &&
      remediationSuccesses < CONFUSION_RESOLUTION_SUCCESSES
    ) {
      return selection(
        fallback,
        "remediation_attempt_limit_safe_progression",
        "The remediation attempt limit was reached, so stable progression prevents an endless loop.",
      );
    }

    const discriminationActivities = input.candidates
      .filter(
        (candidate) =>
          candidate.kind === "discrimination" &&
          confusion.skillIds.every((skillId) => candidate.targetSkillIds?.includes(skillId)),
      )
      .sort((a, b) => a.order - b.order || a.activityId.localeCompare(b.activityId));
    const discrimination =
      discriminationActivities[remediationAttempts.length % discriminationActivities.length];
    if (discrimination) {
      return selection(
        discrimination,
        "confusion_activity_prioritized",
        `Repeated confusion between ${confusion.skillIds.join(" and ")} has targeted practice.`,
      );
    }
    return selection(
      fallback,
      "confusion_detected_no_activity_available",
      `Confusion between ${confusion.skillIds.join(" and ")} was detected, but no discrimination activity exists; stable progression was selected.`,
    );
  }

  const recentForCurrent = input.recentHistory.filter(
    (attempt) => attempt.skillId === progressionSkillId,
  );
  const noProgressCount = recentForCurrent
    .slice(-REPEATED_NO_PROGRESS_COUNT)
    .filter((attempt) =>
      ["incorrect", "fallback_completed", "assisted_success"].includes(attempt.outcome),
    ).length;
  if (noProgressCount >= REPEATED_NO_PROGRESS_COUNT) {
    const unresolved = unresolvedPrerequisites(
      progressionSkillId,
      input.prerequisites ?? [],
      input.masteries,
    );
    const prerequisiteCandidate = unresolved
      .map((skillId) => input.candidates.find((candidate) => candidate.skillId === skillId))
      .filter(Boolean)
      .sort(
        (a, b) =>
          (bySkill.get(a!.skillId)?.masteryScore ?? 0) -
          (bySkill.get(b!.skillId)?.masteryScore ?? 0),
      )[0];
    if (prerequisiteCandidate) {
      return selection(
        prerequisiteCandidate,
        "no_progress_prerequisite_fallback",
        "Repeated supported attempts showed no progress, so an unresolved prerequisite was selected.",
      );
    }
    return selection(
      fallback,
      "no_progress_safe_progression",
      "Repeated supported attempts showed no progress and no lower prerequisite activity exists, so safe order progression prevents a loop.",
    );
  }

  if (lastAttempt?.outcome === "incorrect") {
    return selection(
      currentCandidate,
      "weak_current_skill_revisited",
      "The current skill remains weak after a measured incorrect attempt.",
    );
  }

  const unresolvedForNext = unresolvedPrerequisites(
    fallback.skillId,
    input.prerequisites ?? [],
    input.masteries,
  );
  if (unresolvedForNext.length > 0) {
    const prerequisiteCandidate = unresolvedForNext
      .map((skillId) => input.candidates.find((candidate) => candidate.skillId === skillId))
      .find(Boolean);
    if (prerequisiteCandidate) {
      return selection(
        prerequisiteCandidate,
        "prerequisite_reinforcement",
        `${fallback.skillId} remains locked until ${prerequisiteCandidate.skillId} has measured evidence.`,
      );
    }
  }

  const reviews =
    input.asOf && input.masteries.length
      ? deriveAdaptiveReviews({
          studentId: input.masteries[0].studentId,
          masteries: input.masteries,
          attempts: input.recentHistory,
          asOf: input.asOf,
        })
      : [];
  const ranked = getDueSkills(reviews);
  const lastReview = reviews
    .flatMap((r) => r.history.filter((e) => e.wasReview))
    .sort(
      (a, b) =>
        Date.parse(a.occurredAt) - Date.parse(b.occurredAt) ||
        a.attemptId.localeCompare(b.attemptId),
    )
    .at(-1);
  const learningSinceReview = lastReview
    ? input.recentHistory.filter(
        (a) => isReviewEvidence(a) && Date.parse(a.completedAt) > Date.parse(lastReview.occurredAt),
      ).length
    : Infinity;
  const speedExpectation = lastAttempt ? SPEED_EXPECTATIONS[lastAttempt.activityType] : undefined;
  const needsSlowReinforcement =
    lastAttempt?.outcome === "independent_success" &&
    lastAttempt.responseTimeMs != null &&
    speedExpectation &&
    lastAttempt.responseTimeMs > speedExpectation.slowAboveMs &&
    !(
      currentMastery &&
      currentMastery.masteryScore >= ADVANCEMENT_MASTERY_SCORE &&
      currentMastery.evidenceCount >= MIN_EVIDENCE_TO_ADVANCE_BY_MASTERY
    );
  const safeToReview =
    !needsSlowReinforcement &&
    (!lastAttempt ||
      ![
        "technical_failure",
        "unmeasured",
        "fallback_completed",
        "assisted_success",
        "retry_success",
      ].includes(lastAttempt.outcome));
  // Deprecated caller hints are used only by callers without an injected clock.
  const reviewIds = input.asOf ? ranked.map((r) => r.skillId) : input.reviewDueSkillIds;
  const dueReview = reviewIds
    ?.filter((id) => input.asOf || id !== progressionSkillId)
    .map((id) => {
      const previous = input.recentHistory
        .filter((a) => a.skillId === id && isReviewEvidence(a))
        .at(-1);
      const activityId =
        previous && "activityId" in previous.metadata ? previous.metadata.activityId : undefined;
      return (
        standardCandidates.find((c) => c.skillId === id && c.activityId === activityId) ??
        standardCandidates.find((c) => c.skillId === id)
      );
    })
    .find(Boolean);
  if (dueReview && safeToReview && learningSinceReview >= REVIEW_CONFIG.minLearningBetweenReviews) {
    if (currentMastery && currentMastery.masteryScore < WEAK_MASTERY_SCORE) {
      return selection(
        currentCandidate,
        "weak_current_skill_revisited",
        "Current measured weakness precedes scheduled review.",
      );
    }
    const reviewPrerequisite = unresolvedPrerequisites(
      dueReview.skillId,
      input.prerequisites ?? [],
      input.masteries,
    )
      .map((id) => standardCandidates.find((c) => c.skillId === id))
      .find(Boolean);
    if (reviewPrerequisite)
      return selection(
        reviewPrerequisite,
        "prerequisite_reinforcement",
        "A scheduled review has an unresolved prerequisite; reinforce it first.",
      );
    return selection(
      dueReview,
      "review_due",
      ranked.find((r) => r.skillId === dueReview.skillId)?.reasons.join(" ") ??
        "A previously learned skill was explicitly marked due for review.",
    );
  }
  if (lastReview && safeToReview && learningSinceReview < REVIEW_CONFIG.minLearningBetweenReviews) {
    const newCandidate = orderedCandidates(standardCandidates).find(
      (c) =>
        !bySkill.get(c.skillId)?.evidenceCount &&
        unresolvedPrerequisites(c.skillId, input.prerequisites ?? [], input.masteries ?? [])
          .length === 0,
    );
    if (newCandidate)
      return selection(
        newCandidate,
        "independent_success_progression",
        "New learning is reserved between scheduled reviews.",
      );
  }

  if (
    currentMastery &&
    currentMastery.masteryScore >= ADVANCEMENT_MASTERY_SCORE &&
    currentMastery.evidenceCount >= MIN_EVIDENCE_TO_ADVANCE_BY_MASTERY
  ) {
    return selection(
      fallback,
      "mastery_threshold_reached",
      "The current skill is strong across enough evidence to advance.",
    );
  }

  if (lastAttempt?.outcome === "independent_success") {
    const speed = SPEED_EXPECTATIONS[lastAttempt.activityType];
    if (
      speed &&
      lastAttempt.responseTimeMs != null &&
      lastAttempt.responseTimeMs <= speed.fastAtOrBelowMs
    ) {
      return selection(
        fallback,
        "fast_independent_success",
        "The learner succeeded independently within the configured fast-response range.",
      );
    }
    if (
      speed &&
      lastAttempt.responseTimeMs != null &&
      lastAttempt.responseTimeMs > speed.slowAboveMs
    ) {
      return selection(
        currentCandidate,
        "slow_success_reinforcement",
        "The answer was correct but slow, so another same-skill practice is useful.",
      );
    }
    return selection(
      fallback,
      "independent_success_progression",
      "Independent success permits safe progression while mastery evidence accumulates.",
    );
  }

  if (lastAttempt?.outcome === "retry_success" || lastAttempt?.outcome === "assisted_success") {
    return selection(
      currentCandidate,
      "assisted_success_reinforcement",
      "Success required support, so the current skill is reinforced before advancing.",
    );
  }

  if (lastAttempt?.outcome === "fallback_completed") {
    return selection(
      fallback,
      "fallback_completed_safe_progression",
      "The activity completed with full support; mastery was not increased and safe progression avoids trapping the learner.",
    );
  }

  if (lastAttempt?.outcome === "technical_failure") {
    return selection(
      fallback,
      "technical_failure_safe_progression",
      "A technical failure supplied no mastery evidence, so stable order progression was used.",
    );
  }

  if (lastAttempt?.outcome === "unmeasured") {
    return selection(
      fallback,
      "unmeasured_safe_progression",
      "The activity was not measured, so mastery was unchanged and stable order progression was used.",
    );
  }

  if (currentMastery && currentMastery.masteryScore < WEAK_MASTERY_SCORE) {
    return selection(
      currentCandidate,
      "weak_current_skill_revisited",
      "The current skill is below the configured developing threshold.",
    );
  }

  return selection(
    fallback,
    "static_sequence_fallback",
    "No higher-priority adaptive rule applied.",
  );
}
