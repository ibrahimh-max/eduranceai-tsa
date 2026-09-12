import type { AdaptiveCandidate, CanonicalSkillId, StudentSkillMastery } from "../adaptive/types";
import type { ChildMasteryModel } from "../mastery/types";
import type { LiteracySession, ProgressionDecision, SessionIntent } from "./types";

export const MIN_PROGRESSION_EVIDENCE = 3;
export const MIN_PROGRESSION_CONFIDENCE = 0.3;
export const MIN_PROGRESSION_SCORE = 60;

export function evaluateProgression(
  mastery: StudentSkillMastery | null | undefined,
): ProgressionDecision {
  if (!mastery) return { ready: false, reason: "not_assessed" };
  if (mastery.evidenceCount < MIN_PROGRESSION_EVIDENCE)
    return { ready: false, reason: "sparse_evidence" };
  if (mastery.confidence < MIN_PROGRESSION_CONFIDENCE)
    return { ready: false, reason: "low_confidence" };
  if (mastery.masteryScore < MIN_PROGRESSION_SCORE) return { ready: false, reason: "low_score" };
  return { ready: true, reason: "sufficient_mastery" };
}

export function reviewDueSkillIds(model: ChildMasteryModel): CanonicalSkillId[] {
  const ids = new Set<CanonicalSkillId>([
    ...model.signals.lowEvidenceSkills,
    ...model.signals.staleSkills,
    ...model.signals.recentRegression,
  ]);
  for (const confusion of model.signals.unresolvedConfusions)
    confusion.skillIds.forEach((skillId) => ids.add(skillId));
  return [...ids].sort();
}

export function buildLiteracySession(input: {
  candidates: readonly AdaptiveCandidate[];
  model: ChildMasteryModel;
  anchorActivityId: string;
  size?: number;
}): LiteracySession {
  const size = Math.max(3, Math.min(7, input.size ?? 5));
  const due = reviewDueSkillIds(input.model);
  const weak = new Set(
    input.model.skills
      .filter(
        (skill) => skill.evidenceCount > 0 && (skill.masteryScore ?? 0) < MIN_PROGRESSION_SCORE,
      )
      .map((skill) => skill.skillId),
  );
  const assessed = new Set(
    input.model.skills.filter((skill) => skill.evidenceCount > 0).map((skill) => skill.skillId),
  );
  const confused = new Set(
    input.model.signals.unresolvedConfusions.flatMap((signal) => signal.skillIds),
  );
  const ordered = [...input.candidates].sort(
    (a, b) => a.order - b.order || a.activityId.localeCompare(b.activityId),
  );
  const practice = ordered.filter((candidate) => candidate.kind !== "discrimination");
  const chosen: Array<{ candidate: AdaptiveCandidate; intent: SessionIntent }> = [];
  const add = (candidate: AdaptiveCandidate | undefined, intent: SessionIntent) => {
    if (
      candidate &&
      !chosen.some((entry) => entry.candidate.activityId === candidate.activityId) &&
      chosen.length < size
    )
      chosen.push({ candidate, intent });
  };
  const anchor = ordered.find((candidate) => candidate.activityId === input.anchorActivityId);
  const anchorIntent: SessionIntent = anchor
    ? confused.has(anchor.skillId)
      ? "remediate"
      : weak.has(anchor.skillId)
        ? "reinforce"
        : due.includes(anchor.skillId)
          ? "review"
          : assessed.has(anchor.skillId)
            ? "reinforce"
            : "new"
    : "new";
  add(anchor, anchorIntent);
  ordered
    .filter(
      (candidate) =>
        candidate.kind === "discrimination" &&
        candidate.targetSkillIds?.some((skillId) => confused.has(skillId)),
    )
    .forEach((candidate) => add(candidate, "remediate"));
  practice
    .filter((candidate) => weak.has(candidate.skillId))
    .forEach((candidate) => add(candidate, "reinforce"));
  practice
    .filter((candidate) => due.includes(candidate.skillId))
    .forEach((candidate) => add(candidate, "review"));
  practice
    .filter((candidate) => !assessed.has(candidate.skillId))
    .forEach((candidate) => add(candidate, "new"));
  practice.forEach((candidate) =>
    add(candidate, assessed.has(candidate.skillId) ? "review" : "new"),
  );
  return { activities: chosen, reviewDueSkillIds: due };
}

const WRITING_SUPPORT = ["trace", "faded", "guided", "independent", "word_copy"] as const;
export type WritingSupportLevel = (typeof WRITING_SUPPORT)[number];
export function nextWritingSupport(
  current: WritingSupportLevel,
  outcome: "success" | "struggle",
): WritingSupportLevel {
  const index = WRITING_SUPPORT.indexOf(current);
  if (outcome === "struggle") return WRITING_SUPPORT[Math.max(0, index - 1)];
  return WRITING_SUPPORT[Math.min(WRITING_SUPPORT.length - 1, index + 1)];
}
