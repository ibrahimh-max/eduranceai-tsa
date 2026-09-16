// Personalized Learning Roadmap — a parent/child-facing projection of the
// canonical learning systems, same architecture as modules/parent/summary.ts.
//
// ARCHITECTURAL CONTRACT — this module is a PURE CONSUMER. It performs no
// mastery calculation, no prerequisite logic, no review scheduling, and no
// content ranking of its own. Everything it returns is a translation of
// values already produced by:
//
//   - Adaptive Content Selection  (modules/adaptive/selector.ts)      -> rankCandidates()
//   - Skill & Prerequisite Graph  (modules/adaptive/prerequisites.ts) -> getReadiness()/getSkill()
//   - Child Mastery Model         (modules/mastery/model.ts)          -> the model passed in
//   - Confusion Detection         (modules/adaptive/confusion.ts)     -> model.signals.activeConfusions
//   - Spaced Repetition/decay     (modules/review/scheduler.ts)       -> already folded into the
//                                                                        selector's scoring via model.reviews
//
// This is deliberately the reading/writing early-literacy pipeline, not the
// older Grades 6-10 diagnostic roadmap (modules/roadmap/) — the canonical
// systems above are only populated by Reading and Writing practice today
// (see modules/adaptive/skills.ts: readingCandidates/writingCandidates are
// the only candidate generators that exist). The Grades 6-10 system is a
// separate, untouched product surface; see src/routes/queue.tsx.
//
// If a change here ever needs a scoring formula or a ranking rule, the
// wrong layer is being consumed — extend the canonical module instead.

import type { ChildMasteryModel } from "../mastery/types";
import type {
  AdaptiveCandidate,
  CanonicalSkillId,
  LearningAttempt,
  LearningDomain,
  SelectionReason,
  SelectionSignal,
} from "../adaptive/types";
import { rankCandidates, type CandidateSelectionScore } from "../adaptive/selector";
import { readingCandidates, writingCandidates } from "../adaptive/skills";
import { DEFAULT_SKILL_GRAPH } from "../adaptive/skillGraphRegistry";
import { getReadiness, getSkill } from "../adaptive/prerequisites";
import { getReadingItems } from "../reading";
import { getWritingItems } from "../writing";
import { skillDisplayName, struggleMessage, type StruggleFlag } from "../parent/summary";
import type { EduExpression } from "../../components/EduAvatar";
import { expressionForStanding } from "../eduTutor";

/** Parent-facing translation of the selector's own reason codes. The codes
 *  themselves (`SelectionReason`) are never shown raw — same rule as
 *  modules/parent/summary.ts's struggle messages. */
const REASON_LABEL: Record<SelectionReason, string> = {
  sequential_next: "Next in the practice sequence.",
  active_remediation: "Extra practice to help untangle a mix-up your child's been having.",
  prerequisite_gap: "A building-block skill worth strengthening before moving on.",
  overdue_review: "A quick refresh — it's been a while since this was practised.",
  weak_mastery: "Still needs a bit more practice to feel solid.",
  low_confidence: "A few more tries here will help build confidence.",
  new_learning_ready: "The basics are in place — ready to try this next.",
  recent_failure: "One more go at something that's been tricky lately.",
  fallback_static_order: "Up next in the practice sequence.",
};

export interface RoadmapRecommendation {
  activityId: string;
  skillId: CanonicalSkillId;
  domain: LearningDomain;
  /** Human-recognizable name, from the Skill Graph's own definition. */
  skillName: string;
  reason: SelectionReason;
  reasonLabel: string;
  contributingSignals: SelectionSignal[];
  /** Set only when Confusion Detection has a CONFIRMED signal touching this
   *  skill — never for "emerging"/"isolated", same threshold Parent
   *  Dashboard uses before surfacing anything. */
  struggle: StruggleFlag | null;
  /** Already-mastered prerequisite skills leading to this one, in graph
   *  order — the "path so far" ending at this recommendation. */
  pathSoFar: string[];
}

export interface LearningRoadmap {
  studentId: string;
  generatedAt: string;
  /** The next 2-3 recommended activities, exactly as Adaptive Content
   *  Selection ranked them — never re-sorted by anything this module
   *  invents. */
  recommendations: RoadmapRecommendation[];
  eduExpression: EduExpression;
  isEmpty: boolean;
}

export interface LearningRoadmapInput {
  model: ChildMasteryModel;
  attempts: readonly LearningAttempt[];
  /** Explicit clock keeps the projection reproducible, as elsewhere. */
  asOf: string;
}

const MAX_RECOMMENDATIONS = 3;

function anchorCandidate(candidates: readonly AdaptiveCandidate[]): AdaptiveCandidate {
  return [...candidates].sort(
    (a, b) => (a.sequenceIndex ?? a.order) - (b.sequenceIndex ?? b.order),
  )[0];
}

/** Ranks one domain's candidates through the real selector. The selector
 *  scopes a single ranking pass to one domain (the anchor's domain) by
 *  design, so a roadmap spanning reading AND writing calls it once per
 *  domain and merges the results for display — merging is a presentation
 *  concern, not a second scoring pass; every point comes from the real
 *  scorer. */
function rankDomain(
  candidates: readonly AdaptiveCandidate[],
  model: ChildMasteryModel,
  attempts: readonly LearningAttempt[],
  asOf: string,
): CandidateSelectionScore[] {
  if (candidates.length === 0) return [];
  const anchor = anchorCandidate(candidates);
  try {
    return rankCandidates({
      mode: "MIXED",
      currentSkillId: anchor.skillId,
      currentActivityId: anchor.activityId,
      candidates: [...candidates],
      masteryModel: model,
      recentHistory: [...attempts],
      asOf,
    });
  } catch {
    // A read-only summary must never crash the page it's shown on — an
    // empty ranking here just means this domain contributes nothing.
    return [];
  }
}

function pathSoFarFor(skillId: CanonicalSkillId, model: ChildMasteryModel): string[] {
  const readiness = getReadiness(DEFAULT_SKILL_GRAPH, skillId, model);
  return [...readiness.mastered]
    .map((id) => ({ id, definition: getSkill(DEFAULT_SKILL_GRAPH, id) }))
    .sort((a, b) => (a.definition?.order ?? 0) - (b.definition?.order ?? 0))
    .map((entry) => entry.definition?.name ?? skillDisplayName(entry.id));
}

function struggleFor(skillId: CanonicalSkillId, model: ChildMasteryModel): StruggleFlag | null {
  // Only a CONFIRMED confusion is surfaced here — an "emerging" one is still
  // provisional, same threshold modules/parent/summary.ts uses.
  const signal = model.signals.activeConfusions.find(
    (entry) => entry.state === "confirmed" && entry.skillIds.includes(skillId),
  );
  if (!signal) return null;
  return {
    domain: signal.domain,
    skillIds: signal.skillIds,
    state: signal.state,
    message: struggleMessage(signal),
  };
}

function toRecommendation(
  score: CandidateSelectionScore,
  model: ChildMasteryModel,
): RoadmapRecommendation {
  const { candidate } = score;
  const definition = getSkill(DEFAULT_SKILL_GRAPH, candidate.skillId);
  return {
    activityId: candidate.activityId,
    skillId: candidate.skillId,
    domain: candidate.domain,
    skillName: definition?.name ?? skillDisplayName(candidate.skillId),
    reason: score.primaryReason,
    reasonLabel: REASON_LABEL[score.primaryReason],
    contributingSignals: score.contributingSignals,
    struggle: struggleFor(candidate.skillId, model),
    pathSoFar: pathSoFarFor(candidate.skillId, model),
  };
}

/** Edu is never sad here, same rule as Parent Dashboard's eduExpressionFor
 *  — the warmest honest pose wins. "idea" fits the "here's your plan"
 *  framing this app already uses for a roadmap screen. */
function eduExpressionForRoadmap(recommendations: readonly RoadmapRecommendation[]): EduExpression {
  if (recommendations.length === 0) return "happy";
  const levels = recommendations.some((item) => item.struggle) ? (["needs_practice"] as const) : [];
  return expressionForStanding(levels, "idea");
}

export function buildLearningRoadmap(input: LearningRoadmapInput): LearningRoadmap {
  if (!Number.isFinite(Date.parse(input.asOf))) {
    throw new Error("Learning roadmap asOf must be a valid timestamp");
  }
  const readingCands = readingCandidates(getReadingItems());
  const writingCands = writingCandidates(getWritingItems());
  const readingRanked = rankDomain(readingCands, input.model, input.attempts, input.asOf);
  const writingRanked = rankDomain(writingCands, input.model, input.attempts, input.asOf);
  const merged = [...readingRanked, ...writingRanked].sort(
    (a, b) => b.priorityScore - a.priorityScore,
  );
  const recommendations = merged
    .slice(0, MAX_RECOMMENDATIONS)
    .map((score) => toRecommendation(score, input.model));

  return {
    studentId: input.model.studentId,
    generatedAt: input.asOf,
    recommendations,
    eduExpression: eduExpressionForRoadmap(recommendations),
    isEmpty: recommendations.length === 0,
  };
}
