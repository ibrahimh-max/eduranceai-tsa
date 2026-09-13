import { getChildMasteryModel } from "../mastery/model";
import { isMeasurableAttempt, orderedUniqueAttempts } from "../mastery/history";
import type { ChildMasteryModel, MasteryRegistry } from "../mastery/types";
import {
  MAX_REMEDIATION_ATTEMPTS_PER_CONFUSION,
  REPEATED_NO_PROGRESS_COUNT,
  SPEED_EXPECTATIONS,
} from "./constants";
import {
  getPrerequisiteGaps,
  getReadiness,
  skillGraphFromCandidates,
  validateSkillGraph,
  type SkillGraph,
} from "./prerequisites";
import { CONTENT_SELECTION_CONFIG, selectionPolicy } from "./selectionConfig";
import { isActiveConfusion } from "./confusion";
import type {
  AdaptiveCandidate,
  AdaptiveSelection,
  CanonicalSkillId,
  LearningAttempt,
  SelectionHistoryEntry,
  SelectionMode,
  SelectionReason,
  SelectionSessionPolicy,
  SelectionSignal,
  SkillPrerequisite,
  StudentSkillMastery,
} from "./types";

export interface SelectNextActivityInput {
  mode: SelectionMode;
  currentSkillId: CanonicalSkillId;
  currentActivityId?: string;
  progressionSkillId?: CanonicalSkillId;
  candidates: AdaptiveCandidate[];
  masteryModel?: ChildMasteryModel | null;
  /** Compatibility boundary for existing AE callers. It is converted to CMM once. */
  masteries?: StudentSkillMastery[] | null;
  recentHistory: LearningAttempt[];
  sessionHistory?: SelectionHistoryEntry[];
  prerequisites?: SkillPrerequisite[];
  /** Optional canonical graph. Candidate metadata is adapted only for legacy callers. */
  skillGraph?: SkillGraph;
  masteryRegistry?: MasteryRegistry;
  policy?: Partial<SelectionSessionPolicy>;
  /** Clock is injected by the application boundary and never read internally. */
  asOf: string;
}

interface Contribution {
  signal: SelectionSignal;
  points: number;
  reason: SelectionReason;
}

const ADAPTIVE_DECISION_SIGNALS = new Set<SelectionSignal>([
  "active_confusion",
  "unmet_prerequisite",
  "relearning_review",
  "overdue_review",
  "due_review",
  "due_soon_review",
  "weak_effective_mastery",
  "low_confidence",
  "declining_trend",
  "repeated_recent_failure",
  "assisted_success",
  "slow_response",
  "new_learning",
]);

export interface CandidateSelectionScore {
  candidate: AdaptiveCandidate;
  priorityScore: number;
  contributingSignals: SelectionSignal[];
  primaryReason: SelectionReason;
}

export interface SelectionContext {
  mode: SelectionMode;
  asOf: string;
  candidates: AdaptiveCandidate[];
  fallback: AdaptiveCandidate;
  fallbackForced: boolean;
  model: ChildMasteryModel | null;
  measurableHistory: LearningAttempt[];
  sessionHistory: SelectionHistoryEntry[];
  skillGraph: SkillGraph | null;
  graphValidationErrors: string[];
  policy: SelectionSessionPolicy;
}

const S = CONTENT_SELECTION_CONFIG.scores;
const T = CONTENT_SELECTION_CONFIG.thresholds;

function sequenceIndex(candidate: AdaptiveCandidate): number {
  return Number.isFinite(candidate.sequenceIndex) ? candidate.sequenceIndex! : candidate.order;
}

function orderedCandidates(candidates: readonly AdaptiveCandidate[]): AdaptiveCandidate[] {
  return [...candidates].sort(
    (a, b) =>
      sequenceIndex(a) - sequenceIndex(b) ||
      a.order - b.order ||
      compareIds(a.activityId, b.activityId),
  );
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function isStructurallyUsable(candidate: AdaptiveCandidate): boolean {
  return (
    Boolean(
      candidate.activityId && candidate.skillId && candidate.domain && candidate.activityType,
    ) &&
    Number.isFinite(candidate.order) &&
    Number.isFinite(candidate.difficulty)
  );
}

function staticNext(
  currentSkillId: CanonicalSkillId,
  candidates: readonly AdaptiveCandidate[],
  currentActivityId?: string,
): AdaptiveCandidate {
  const ordered = orderedCandidates(candidates);
  let currentIndex = ordered.findIndex((candidate) => candidate.activityId === currentActivityId);
  if (currentIndex < 0)
    currentIndex = ordered.findIndex((candidate) => candidate.skillId === currentSkillId);
  if (currentIndex < 0) return ordered[0];
  return ordered[currentIndex + 1] ?? ordered[currentIndex];
}

function candidateRegistry(candidates: readonly AdaptiveCandidate[]): MasteryRegistry {
  const concepts = new Map<
    string,
    { conceptId: string; domain: AdaptiveCandidate["domain"]; skillIds: CanonicalSkillId[] }
  >();
  for (const candidate of candidates) {
    const conceptId = candidate.conceptId ?? `${candidate.domain}.unclassified`;
    const key = `${candidate.domain}:${conceptId}`;
    const concept = concepts.get(key) ?? { conceptId, domain: candidate.domain, skillIds: [] };
    if (!concept.skillIds.includes(candidate.skillId)) concept.skillIds.push(candidate.skillId);
    concepts.set(key, concept);
  }
  return { concepts: [...concepts.values()] };
}

function resolveMasteryModel(input: SelectNextActivityInput): ChildMasteryModel | null {
  if (input.masteryModel !== undefined) return input.masteryModel;
  if (input.masteries == null) return null;
  const studentId =
    input.masteries[0]?.studentId ??
    input.recentHistory[0]?.studentId ??
    "00000000-0000-4000-8000-000000000000";
  return getChildMasteryModel({
    studentId,
    masteries: input.masteries,
    attempts: input.recentHistory,
    registry: input.masteryRegistry ?? candidateRegistry(input.candidates),
    asOf: input.asOf,
  });
}

function validMasteryModel(model: ChildMasteryModel): boolean {
  return (
    typeof model.studentId === "string" &&
    Number.isFinite(Date.parse(model.generatedAt)) &&
    model.skills.every(
      (skill) =>
        (skill.masteryScore === null ||
          (Number.isFinite(skill.masteryScore) &&
            skill.masteryScore >= 0 &&
            skill.masteryScore <= 100)) &&
        Number.isFinite(skill.evidenceCount) &&
        skill.evidenceCount >= 0 &&
        Number.isFinite(skill.confidence) &&
        skill.confidence >= 0 &&
        skill.confidence <= 1,
    ) &&
    model.reviews.every(
      (review) =>
        Number.isFinite(review.effectiveMastery) &&
        ["not_ready", "fresh", "due_soon", "due", "overdue", "relearning"].includes(review.state),
    ) &&
    model.signals.unresolvedConfusions.every(
      (signal) =>
        Array.isArray(signal.skillIds) &&
        signal.skillIds.length > 0 &&
        Number.isFinite(Date.parse(signal.lastObservedAt)),
    ) &&
    model.signals.repeatedIncorrect.every((signal) => typeof signal.skillId === "string") &&
    [model.signals.assistedSuccessDependence, model.signals.retryDependence].every((signals) =>
      signals.every(
        (signal) => typeof signal.skillId === "string" && Number.isFinite(signal.ratio),
      ),
    )
  );
}

export function buildSelectionContext(input: SelectNextActivityInput): SelectionContext {
  if (!Number.isFinite(Date.parse(input.asOf))) {
    throw new Error("Adaptive selection asOf must be a valid timestamp");
  }
  if (input.candidates.length === 0) {
    throw new Error("Adaptive selector requires at least one candidate");
  }

  const valid = input.candidates.filter(isStructurallyUsable);
  if (valid.length === 0) throw new Error("Adaptive selector has no usable candidates");
  const anchor =
    valid.find((candidate) => candidate.activityId === input.currentActivityId) ??
    valid.find((candidate) => candidate.skillId === input.currentSkillId) ??
    valid[0];
  const sameDomain = valid.filter((candidate) => candidate.domain === anchor.domain);
  const compatibilityMode =
    input.mode === "SEQUENTIAL" || input.policy?.preserveSequence ? "SEQUENTIAL" : input.mode;
  const compatible = sameDomain.filter(
    (candidate) =>
      !candidate.sessionCompatibility || candidate.sessionCompatibility.includes(compatibilityMode),
  );
  let fallbackForced = compatible.length === 0 || valid.length !== input.candidates.length;
  const candidates = compatible.length ? compatible : sameDomain.length ? sameDomain : valid;
  const standard = candidates.filter((candidate) => !isRemediation(candidate));
  const fallbackPool = standard.length ? standard : candidates;
  const progressionSkillId = input.progressionSkillId ?? input.currentSkillId;

  const policy = selectionPolicy(input.mode, input.policy);
  let skillGraph: SkillGraph | null = null;
  let graphValidationErrors: string[] = [];
  if (input.mode !== "SEQUENTIAL" && !policy.preserveSequence) {
    try {
      const proposed = input.skillGraph ?? skillGraphFromCandidates(candidates, input.prerequisites);
      const validation = validateSkillGraph(proposed);
      if (!validation.valid) {
        graphValidationErrors = validation.errors.map((error) => error.message);
        fallbackForced = true;
      } else skillGraph = proposed;
    } catch (error) {
      graphValidationErrors = [error instanceof Error ? error.message : "Invalid skill graph"];
      fallbackForced = true;
    }
  }
  let model: ChildMasteryModel | null = null;
  let measurableHistory: LearningAttempt[] = [];
  // Navigation never depends on successful evidence/model derivation.
  if (input.mode !== "SEQUENTIAL" && !policy.preserveSequence) {
    try {
      const owner = input.masteryModel?.studentId ?? input.masteries?.[0]?.studentId;
      const history = orderedUniqueAttempts(
        input.recentHistory
          .filter((attempt) => !owner || attempt.studentId === owner)
          .filter(isMeasurableAttempt),
      );
      measurableHistory = history.filter(
        (attempt) => Date.parse(attempt.completedAt) <= Date.parse(input.asOf),
      );
      model = resolveMasteryModel({ ...input, recentHistory: measurableHistory });
      if (
        model &&
        (!validMasteryModel(model) || Date.parse(model.generatedAt) !== Date.parse(input.asOf))
      ) {
        model = null;
      }
    } catch {
      // Corrupt cached evidence is unavailable evidence; no defaults are written.
      model = null;
      measurableHistory = [];
    }
  }

  return {
    mode: input.mode,
    asOf: input.asOf,
    candidates: orderedCandidates(candidates),
    fallback: staticNext(progressionSkillId, fallbackPool, input.currentActivityId),
    fallbackForced,
    model,
    measurableHistory,
    sessionHistory: [...(input.sessionHistory ?? [])],
    skillGraph,
    graphValidationErrors,
    policy,
  };
}

function quotaReached(
  history: readonly SelectionHistoryEntry[],
  window: number,
  frequency: number,
  predicate: (entry: SelectionHistoryEntry) => boolean,
): boolean {
  if (frequency <= 0) return true;
  if (frequency >= 1) return false;
  const recent = history.slice(-window);
  const allowed = Math.max(1, Math.floor(window * frequency));
  return recent.filter(predicate).length >= allowed;
}

function attemptActivityId(attempt: LearningAttempt): string | undefined {
  return "activityId" in attempt.metadata ? attempt.metadata.activityId : undefined;
}

function sessionActivityCount(context: SelectionContext, candidate: AdaptiveCandidate): number {
  return context.sessionHistory
    .slice(-context.policy.historyWindow)
    .filter((entry) => entry.activityId === candidate.activityId).length;
}

function attemptActivityCount(context: SelectionContext, candidate: AdaptiveCandidate): number {
  return context.measurableHistory
    .slice(-context.policy.historyWindow)
    .filter((attempt) => attemptActivityId(attempt) === candidate.activityId).length;
}

function activityExposureCount(context: SelectionContext, candidate: AdaptiveCandidate): number {
  const sessionCount = sessionActivityCount(context, candidate);
  const attemptCount = attemptActivityCount(context, candidate);
  // A completed selection commonly exists in both histories. The larger count
  // protects against repetition without counting the same event twice.
  return Math.max(sessionCount, attemptCount);
}

function skillIsCoolingDown(context: SelectionContext, candidate: AdaptiveCandidate): boolean {
  if (context.policy.sameSkillCooldown <= 0) return false;
  const repeated = context.measurableHistory.slice(-REPEATED_NO_PROGRESS_COUNT);
  return (
    (repeated.length === REPEATED_NO_PROGRESS_COUNT &&
      repeated.every((attempt) => attempt.skillId === candidate.skillId)) ||
    context.sessionHistory
      .slice(-context.policy.sameSkillCooldown)
      .some((entry) => entry.skillId === candidate.skillId)
  );
}

function modeAllows(
  mode: SelectionMode,
  capability: "review" | "remediation" | "prerequisite" | "adaptive",
) {
  if (capability === "review") return ["ADAPTIVE", "REVIEW", "MIXED"].includes(mode);
  if (capability === "remediation") return ["ADAPTIVE", "REMEDIATION", "MIXED"].includes(mode);
  if (capability === "prerequisite")
    return ["ADAPTIVE", "REVIEW", "PREREQUISITE", "MIXED"].includes(mode);
  return ["ADAPTIVE", "REMEDIATION", "MIXED"].includes(mode);
}

function reviewAllowed(context: SelectionContext, candidate: AdaptiveCandidate): boolean {
  return (
    candidate.reviewEligible !== false &&
    modeAllows(context.mode, "review") &&
    context.policy.allowReviewInterruptions
  );
}

function needsReview(context: SelectionContext, candidate: AdaptiveCandidate): boolean {
  return (
    reviewAllowed(context, candidate) &&
    context.model?.reviews.some(
      (review) =>
        review.skillId === candidate.skillId &&
        ["due_soon", "due", "overdue", "relearning"].includes(review.state),
    ) === true
  );
}

function isRemediation(candidate: AdaptiveCandidate): boolean {
  return candidate.remediationEligible ?? candidate.kind === "discrimination";
}

function remediationAvailable(context: SelectionContext, candidate: AdaptiveCandidate): boolean {
  if (!isRemediation(candidate)) return true;
  if (!modeAllows(context.mode, "remediation") || !context.policy.allowRemediationInterruptions)
    return false;
  return (
    context.model?.signals.unresolvedConfusions.some((confusion) => {
      if (
        !isActiveConfusion(confusion) ||
        !confusion.skillIds.every((id) => candidate.targetSkillIds?.includes(id))
      )
        return false;
      const activities = new Set(
        context.candidates
          .filter(
            (c) =>
              isRemediation(c) && confusion.skillIds.every((id) => c.targetSkillIds?.includes(id)),
          )
          .map((c) => c.activityId),
      );
      const completed = context.measurableHistory.filter(
        (attempt) =>
          Date.parse(attempt.completedAt) > Date.parse(confusion.lastObservedAt) &&
          activities.has(attemptActivityId(attempt) ?? ""),
      ).length;
      const selected = context.sessionHistory.filter((entry) =>
        activities.has(entry.activityId),
      ).length;
      return Math.max(completed, selected) < MAX_REMEDIATION_ATTEMPTS_PER_CONFUSION;
    }) === true
  );
}

// Walk the existing graph, including chains, without creating another readiness rule.
function prerequisiteGaps(context: SelectionContext): Set<CanonicalSkillId> {
  const gaps = new Set<CanonicalSkillId>();
  if (!context.model || !context.skillGraph) return gaps;
  const visit = (id: CanonicalSkillId) =>
    getPrerequisiteGaps(context.skillGraph!, id, context.model!).forEach((gap) =>
      gaps.add(gap.skillId),
    );
  visit(context.fallback.skillId);
  for (const candidate of context.candidates)
    if (needsReview(context, candidate)) visit(candidate.skillId);
  return gaps;
}

function add(
  contributions: Contribution[],
  signal: SelectionSignal,
  points: number,
  reason: SelectionReason,
) {
  contributions.push({ signal, points, reason });
}

export function scoreCandidate(
  context: SelectionContext,
  candidate: AdaptiveCandidate,
): CandidateSelectionScore {
  const contributions: Contribution[] = [];
  const skill = context.model?.skills.find((entry) => entry.skillId === candidate.skillId);
  const review = context.model?.reviews.find((entry) => entry.skillId === candidate.skillId);
  const effectiveMastery =
    (reviewAllowed(context, candidate) ? review?.effectiveMastery : null) ??
    skill?.masteryScore ??
    null;
  const confusion = context.model?.signals.unresolvedConfusions.find((entry) =>
    entry.skillIds.every((skillId) => candidate.targetSkillIds?.includes(skillId)),
  );
  const isRemediation = candidate.remediationEligible ?? candidate.kind === "discrimination";

  if (
    confusion &&
    isRemediation &&
    modeAllows(context.mode, "remediation") &&
    context.policy.allowRemediationInterruptions
  ) {
    const severityBonus = confusion.severity === "high" ? 10 : confusion.severity === "moderate" ? 5 : 0;
    add(contributions, "active_confusion", S.activeConfusion + severityBonus, "active_remediation");
  }

  if (
    prerequisiteGaps(context).has(candidate.skillId) &&
    modeAllows(context.mode, "prerequisite") &&
    context.policy.allowPrerequisiteInterruptions
  ) {
    add(contributions, "unmet_prerequisite", S.unmetPrerequisite, "prerequisite_gap");
  }

  const isReview = needsReview(context, candidate);
  if (
    isReview &&
    candidate.reviewEligible !== false &&
    modeAllows(context.mode, "review") &&
    context.policy.allowReviewInterruptions
  ) {
    if (review!.state === "relearning")
      add(contributions, "relearning_review", S.relearningReview, "overdue_review");
    else if (review!.state === "overdue")
      add(contributions, "overdue_review", S.overdueReview, "overdue_review");
    else if (review!.state === "due")
      add(contributions, "due_review", S.dueReview, "overdue_review");
    else add(contributions, "due_soon_review", S.dueSoonReview, "overdue_review");
  }

  if (modeAllows(context.mode, "adaptive") && skill?.evidenceCount) {
    if (effectiveMastery !== null && effectiveMastery < T.weakEffectiveMastery) {
      add(
        contributions,
        "weak_effective_mastery",
        S.weakMastery +
          (T.weakEffectiveMastery - effectiveMastery) * S.weakMasteryDeficitMultiplier,
        "weak_mastery",
      );
    }
    if (skill.confidence < T.lowConfidence) {
      add(contributions, "low_confidence", S.lowConfidence, "low_confidence");
    }
    if (skill.trend === "declining")
      add(contributions, "declining_trend", S.decliningTrend, "weak_mastery");
    if (skill.trend === "improving")
      add(contributions, "improving_trend", S.improvingTrend, "weak_mastery");
  }

  if (
    modeAllows(context.mode, "adaptive") &&
    context.model?.signals.repeatedIncorrect.some((entry) => entry.skillId === candidate.skillId)
  ) {
    add(contributions, "repeated_recent_failure", S.repeatedFailure, "recent_failure");
  }
  if (
    modeAllows(context.mode, "adaptive") &&
    (context.model?.signals.assistedSuccessDependence.some(
      (entry) => entry.skillId === candidate.skillId,
    ) ||
      context.model?.signals.retryDependence.some((entry) => entry.skillId === candidate.skillId))
  ) {
    add(contributions, "assisted_success", S.assistedSuccess, "weak_mastery");
  }

  const latestForSkill = context.measurableHistory
    .filter((attempt) => attempt.skillId === candidate.skillId)
    .at(-1);
  const speedExpectation = latestForSkill
    ? SPEED_EXPECTATIONS[latestForSkill.activityType]
    : undefined;
  const needsSlowReinforcement =
    modeAllows(context.mode, "adaptive") &&
    latestForSkill?.outcome === "independent_success" &&
    latestForSkill.responseTimeMs !== null &&
    speedExpectation &&
    latestForSkill.responseTimeMs > speedExpectation.slowAboveMs;
  if (needsSlowReinforcement) {
    add(contributions, "slow_response", S.slowResponse, "weak_mastery");
  }
  if (latestForSkill?.outcome === "independent_success" && !isReview && !needsSlowReinforcement) {
    add(contributions, "recent_success", S.recentSuccess, "new_learning_ready");
  }

  if (candidate.activityId === context.fallback.activityId) {
    add(contributions, "session_progression", S.sessionProgression, "new_learning_ready");
  }

  const candidateReadiness =
    context.model && context.skillGraph
      ? getReadiness(context.skillGraph, candidate.skillId, context.model)
      : null;
  if (
    context.model &&
    !skill?.evidenceCount &&
    candidateReadiness?.status === "READY" &&
    ["ADAPTIVE", "MIXED"].includes(context.mode)
  ) {
    add(contributions, "new_learning", S.newLearning, "new_learning_ready");
  }

  if (
    context.policy.maxRepeatFrequency >= 0 &&
    sessionActivityCount(context, candidate) >= context.policy.maxRepeatFrequency
  ) {
    add(contributions, "recent_item_penalty", S.recentItemPenalty, "fallback_static_order");
  } else if (attemptActivityCount(context, candidate) > 0 && !isReview) {
    add(contributions, "recent_item_penalty", S.recentAttemptPenalty, "fallback_static_order");
  }
  if (skillIsCoolingDown(context, candidate)) {
    add(contributions, "same_skill_cooldown", S.sameSkillPenalty, "fallback_static_order");
  }
  if (
    isReview &&
    context.mode !== "REVIEW" &&
    quotaReached(
      context.sessionHistory,
      context.policy.historyWindow,
      context.policy.maxReviewFrequency,
      (entry) => entry.reason === "overdue_review",
    )
  ) {
    add(contributions, "review_quota", S.quotaPenalty, "fallback_static_order");
  }
  if (
    isRemediation &&
    context.mode !== "REMEDIATION" &&
    quotaReached(
      context.sessionHistory,
      context.policy.historyWindow,
      context.policy.maxRemediationFrequency,
      (entry) => entry.reason === "active_remediation",
    )
  ) {
    add(contributions, "remediation_quota", S.quotaPenalty, "fallback_static_order");
  }

  const positive = contributions.filter((entry) => entry.points > 0);
  const primary = [...positive].sort((a, b) => b.points - a.points)[0];
  const penalties = contributions
    .filter((entry) => entry.points < 0)
    .reduce((sum, entry) => sum + entry.points, 0);
  return {
    candidate,
    // Positive signals are ordered priority tiers, not additive votes. This keeps
    // several lower-priority observations from outranking active remediation or
    // a prerequisite gap. Exposure and quota penalties still apply normally.
    priorityScore: Math.round(((primary?.points ?? 0) + penalties) * 100) / 100,
    contributingSignals: contributions.map((entry) => entry.signal),
    primaryReason: primary?.reason ?? "fallback_static_order",
  };
}

export function rankCandidates(input: SelectNextActivityInput): CandidateSelectionScore[] {
  const context = buildSelectionContext(input);
  const fixed = fixedSelection(context);
  if (fixed)
    return [
      {
        candidate: fixed.candidate,
        priorityScore: fixed.priorityScore,
        contributingSignals: fixed.contributingSignals,
        primaryReason: fixed.reason,
      },
    ];
  return rankSelectionContext(context);
}

function rankSelectionContext(context: SelectionContext): CandidateSelectionScore[] {
  return context.candidates
    .filter((candidate) => remediationAvailable(context, candidate))
    .filter(
      (candidate) =>
        !context.model ||
        !modeAllows(context.mode, "prerequisite") ||
        !context.policy.allowPrerequisiteInterruptions ||
        (context.skillGraph
          ? getReadiness(context.skillGraph, candidate.skillId, context.model).status === "READY"
          : false),
    )
    .map((candidate) => scoreCandidate(context, candidate))
    .sort(
      (a, b) =>
        b.priorityScore - a.priorityScore ||
        sequenceIndex(a.candidate) - sequenceIndex(b.candidate) ||
        a.candidate.order - b.candidate.order ||
        compareIds(a.candidate.activityId, b.candidate.activityId),
    );
}

export function explainSelection(selection: AdaptiveSelection): string {
  const signals = selection.contributingSignals.length
    ? selection.contributingSignals.join(", ")
    : "stable order";
  return `${selection.mode} selected ${selection.candidate.activityId}: ${selection.reason} (${signals}).`;
}

function result(
  candidate: AdaptiveCandidate,
  mode: SelectionMode,
  reason: SelectionReason,
  priorityScore: number,
  contributingSignals: SelectionSignal[],
  fallbackUsed: boolean,
  validationErrors: string[] = [],
): AdaptiveSelection {
  const selection: AdaptiveSelection = {
    candidate,
    reason,
    mode,
    priorityScore,
    contributingSignals,
    fallbackUsed,
    details: "",
  };
  selection.details = explainSelection(selection);
  if (validationErrors.length) {
    selection.validationErrors = [...validationErrors];
    selection.details += ` Skill graph unavailable: ${validationErrors.join("; ")}.`;
  }
  return selection;
}

function fixedSelection(context: SelectionContext): AdaptiveSelection | null {
  if (context.mode === "SEQUENTIAL" || context.policy.preserveSequence) {
    return result(
      context.fallback,
      context.mode,
      "sequential_next",
      0,
      ["session_progression"],
      false,
    );
  }
  if (!context.model || context.fallbackForced) {
    return result(
      context.fallback,
      context.mode,
      "fallback_static_order",
      0,
      ["session_progression"],
      true,
      context.graphValidationErrors,
    );
  }

  const evidenceCount = context.model.skills
    .filter((skill) => skill.domain === context.fallback.domain)
    .reduce((sum, skill) => sum + skill.evidenceCount, 0);
  if (evidenceCount < T.minimumAdaptiveEvidence) {
    return result(
      context.fallback,
      context.mode,
      "fallback_static_order",
      0,
      ["session_progression"],
      true,
    );
  }

  const hasActiveConfusion = context.model.signals.unresolvedConfusions.length > 0;
  const matchingRemediation = context.candidates.filter((candidate) => {
    const isRemediation = candidate.remediationEligible ?? candidate.kind === "discrimination";
    return (
      isRemediation &&
      context.model!.signals.unresolvedConfusions.some((confusion) =>
        confusion.skillIds.every((skillId) => candidate.targetSkillIds?.includes(skillId)),
      )
    );
  });
  const remediationOptionsExhausted =
    matchingRemediation.length > 0 &&
    matchingRemediation.every(
      (candidate) => activityExposureCount(context, candidate) >= context.policy.maxRepeatFrequency,
    );
  if (
    context.mode === "REMEDIATION" &&
    hasActiveConfusion &&
    (matchingRemediation.length === 0 ||
      remediationOptionsExhausted ||
      matchingRemediation.every((candidate) => !remediationAvailable(context, candidate)))
  ) {
    return result(
      context.fallback,
      context.mode,
      "fallback_static_order",
      0,
      ["session_progression"],
      true,
    );
  }

  return null;
}

export function selectNextContent(input: SelectNextActivityInput): AdaptiveSelection {
  const context = buildSelectionContext(input);
  const fixed = fixedSelection(context);
  if (fixed) return fixed;
  const ranked = rankSelectionContext(context);
  const selected = ranked[0];
  if (!selected)
    return result(
      context.fallback,
      context.mode,
      "fallback_static_order",
      0,
      ["session_progression"],
      true,
    );
  const hasAdaptiveSignal = selected.contributingSignals.some((signal) =>
    ADAPTIVE_DECISION_SIGNALS.has(signal),
  );
  const reason = hasAdaptiveSignal ? selected.primaryReason : "fallback_static_order";
  return result(
    selected.candidate,
    context.mode,
    reason,
    selected.priorityScore,
    selected.contributingSignals,
    reason === "fallback_static_order",
  );
}

/** Existing AE name retained as a compatibility alias; there is one selector. */
export const selectNextActivity = selectNextContent;
