import {
  ADVANCEMENT_MASTERY_SCORE,
  MIN_EVIDENCE_TO_ADVANCE_BY_MASTERY,
  REPEATED_NO_PROGRESS_COUNT,
  SPEED_EXPECTATIONS,
  WEAK_MASTERY_SCORE,
} from "./constants";
import { detectConfusions } from "./confusion";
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
  candidates: AdaptiveCandidate[];
  masteries: StudentSkillMastery[] | null;
  recentHistory: LearningAttempt[];
  prerequisites?: SkillPrerequisite[];
  reviewDueSkillIds?: CanonicalSkillId[];
}

function orderedCandidates(candidates: AdaptiveCandidate[]): AdaptiveCandidate[] {
  return [...candidates].sort(
    (a, b) => a.order - b.order || a.activityId.localeCompare(b.activityId),
  );
}

function staticNext(
  currentSkillId: CanonicalSkillId,
  candidates: AdaptiveCandidate[],
): AdaptiveCandidate {
  const ordered = orderedCandidates(candidates);
  const currentIndex = ordered.findIndex((candidate) => candidate.skillId === currentSkillId);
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
  const fallback = staticNext(input.currentSkillId, input.candidates);
  if (input.masteries === null) {
    return selection(
      fallback,
      "adaptive_state_unavailable_static_fallback",
      "Mastery state was unavailable, so the stable content order was used.",
    );
  }

  const bySkill = new Map(input.masteries.map((mastery) => [mastery.skillId, mastery]));
  const currentCandidate =
    input.candidates.find((candidate) => candidate.skillId === input.currentSkillId) ?? fallback;
  const currentMastery = bySkill.get(input.currentSkillId);
  const lastAttempt = [...input.recentHistory]
    .reverse()
    .find((attempt) => attempt.skillId === input.currentSkillId);

  const confusion = detectConfusions(input.recentHistory).find((signal) => !signal.resolved);
  if (confusion) {
    const discrimination = input.candidates.find(
      (candidate) =>
        candidate.kind === "discrimination" &&
        confusion.skillIds.every((skillId) => candidate.targetSkillIds?.includes(skillId)),
    );
    if (discrimination) {
      return selection(
        discrimination,
        "confusion_activity_prioritized",
        `Repeated confusion between ${confusion.skillIds.join(" and ")} has targeted practice.`,
      );
    }
    const reinforcement = confusion.skillIds
      .map((skillId) => input.candidates.find((candidate) => candidate.skillId === skillId))
      .filter(Boolean)
      .sort((a, b) => {
        const aScore = bySkill.get(a!.skillId)?.masteryScore ?? 0;
        const bScore = bySkill.get(b!.skillId)?.masteryScore ?? 0;
        return aScore - bScore;
      })[0];
    if (reinforcement) {
      return selection(
        reinforcement,
        "confusion_detected_no_activity_available",
        `Confusion between ${confusion.skillIds.join(" and ")} was detected, but no discrimination activity exists; the weaker existing item was selected.`,
      );
    }
  }

  const recentForCurrent = input.recentHistory.filter(
    (attempt) => attempt.skillId === input.currentSkillId,
  );
  const noProgressCount = recentForCurrent
    .slice(-REPEATED_NO_PROGRESS_COUNT)
    .filter((attempt) =>
      ["incorrect", "fallback_completed", "assisted_success"].includes(attempt.outcome),
    ).length;
  if (noProgressCount >= REPEATED_NO_PROGRESS_COUNT) {
    const unresolved = unresolvedPrerequisites(
      input.currentSkillId,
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

  const dueReview = input.reviewDueSkillIds
    ?.map((skillId) => input.candidates.find((candidate) => candidate.skillId === skillId))
    .find(Boolean);
  if (dueReview) {
    return selection(
      dueReview,
      "review_due",
      "A previously learned skill was explicitly marked due for review.",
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
