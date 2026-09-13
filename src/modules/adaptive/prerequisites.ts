import {
  EVIDENCE_FOR_FULL_CONFIDENCE,
  MIN_PREREQUISITE_EVIDENCE,
  PREREQUISITE_MASTERY_SCORE,
} from "./constants";
import type { ChildMasteryModel } from "../mastery/types";
import type {
  AdaptiveCandidate,
  CanonicalSkillId,
  LearningDomain,
  SkillPrerequisite,
  StudentSkillMastery,
} from "./types";

export const SKILL_READINESS_THRESHOLDS = Object.freeze({
  minimumEvidence: MIN_PREREQUISITE_EVIDENCE,
  minimumMasteryScore: PREREQUISITE_MASTERY_SCORE,
  minimumEffectiveMastery: PREREQUISITE_MASTERY_SCORE,
  minimumConfidence: MIN_PREREQUISITE_EVIDENCE / EVIDENCE_FOR_FULL_CONFIDENCE,
});

export interface SkillActivityReference {
  activityId: string;
  activityType: string;
  contentType?: string;
  order?: number;
  difficulty?: number;
}

export interface SkillDefinition {
  skillId: CanonicalSkillId;
  name: string;
  domain: LearningDomain;
  conceptId: string;
  level: string;
  prerequisiteSkillIds: readonly CanonicalSkillId[];
  difficulty?: number;
  order?: number;
  activities?: readonly SkillActivityReference[];
  /** Cross-domain edges are rejected unless the curriculum explicitly opts in. */
  allowCrossDomainPrerequisites?: boolean;
}

export interface SkillGraph {
  readonly skills: readonly Readonly<SkillDefinition>[];
}

export type SkillGraphValidationCode =
  | "malformed_skill"
  | "duplicate_skill_id"
  | "missing_prerequisite"
  | "self_dependency"
  | "circular_dependency"
  | "cross_domain_dependency"
  | "duplicate_prerequisite_edge";

export interface SkillGraphValidationErrorDetail {
  code: SkillGraphValidationCode;
  skillId?: string;
  prerequisiteSkillId?: string;
  cycle?: readonly string[];
  message: string;
}

export interface SkillGraphValidationResult {
  valid: boolean;
  errors: SkillGraphValidationErrorDetail[];
}

export class SkillGraphValidationError extends Error {
  readonly errors: readonly SkillGraphValidationErrorDetail[];

  constructor(errors: readonly SkillGraphValidationErrorDetail[]) {
    super(`Invalid skill graph: ${errors.map((error) => error.message).join("; ")}`);
    this.name = "SkillGraphValidationError";
    this.errors = errors;
  }
}

export type PrerequisiteMasteryState = Pick<StudentSkillMastery, "skillId" | "evidenceCount"> & {
  masteryScore: number | null;
  confidence?: number;
  effectiveMastery?: number | null;
};

export type SkillReadinessStatus =
  | "READY"
  | "NOT_READY"
  | "INSUFFICIENT_EVIDENCE"
  | "UNKNOWN";

export type PrerequisiteEvidenceReason =
  | "mastered"
  | "missing_evidence"
  | "invalid_evidence"
  | "sparse_evidence"
  | "low_confidence"
  | "weak_mastery"
  | "weak_effective_mastery";

export interface PrerequisiteEvaluation {
  skillId: CanonicalSkillId;
  masteryScore: number | null;
  effectiveMastery: number | null;
  evidenceCount: number;
  confidence: number;
  satisfied: boolean;
  reason: PrerequisiteEvidenceReason;
}

export interface SkillReadiness {
  targetSkillId: CanonicalSkillId;
  status: SkillReadinessStatus;
  reason:
    | "no_prerequisites"
    | "all_prerequisites_ready"
    | "prerequisite_mastery_gap"
    | "prerequisite_evidence_gap"
    | "unknown_target_skill";
  required: CanonicalSkillId[];
  mastered: CanonicalSkillId[];
  weak: CanonicalSkillId[];
  missing: CanonicalSkillId[];
  gaps: PrerequisiteEvaluation[];
}

const compareIds = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function compareSkills(a: Readonly<SkillDefinition>, b: Readonly<SkillDefinition>): number {
  const aOrder = Number.isFinite(a.order) ? a.order! : Number.MAX_SAFE_INTEGER;
  const bOrder = Number.isFinite(b.order) ? b.order! : Number.MAX_SAFE_INTEGER;
  return aOrder - bOrder || compareIds(a.skillId, b.skillId);
}

function domainFromSkillId(skillId: string): string {
  return skillId.split(".", 1)[0] ?? "";
}

function malformed(definition: SkillDefinition): boolean {
  return (
    !definition ||
    typeof definition.skillId !== "string" ||
    definition.skillId.trim().length === 0 ||
    typeof definition.name !== "string" ||
    definition.name.trim().length === 0 ||
    typeof definition.domain !== "string" ||
    definition.domain.trim().length === 0 ||
    domainFromSkillId(definition.skillId) !== definition.domain ||
    typeof definition.conceptId !== "string" ||
    definition.conceptId.trim().length === 0 ||
    typeof definition.level !== "string" ||
    definition.level.trim().length === 0 ||
    (definition.allowCrossDomainPrerequisites !== undefined &&
      typeof definition.allowCrossDomainPrerequisites !== "boolean") ||
    !Array.isArray(definition.prerequisiteSkillIds) ||
    (Array.isArray(definition.prerequisiteSkillIds) &&
      definition.prerequisiteSkillIds.some(
        (skillId) => typeof skillId !== "string" || skillId.trim().length === 0,
      )) ||
    (definition.order !== undefined && !Number.isFinite(definition.order)) ||
    (definition.difficulty !== undefined && !Number.isFinite(definition.difficulty)) ||
    (definition.activities !== undefined &&
      (!Array.isArray(definition.activities) ||
        definition.activities.some(
          (activity) =>
            !activity ||
            typeof activity.activityId !== "string" || !activity.activityId.trim() ||
            typeof activity.activityType !== "string" || !activity.activityType.trim() ||
            (activity.order !== undefined && !Number.isFinite(activity.order)) ||
            (activity.difficulty !== undefined && !Number.isFinite(activity.difficulty)),
        )))
  );
}

export function validateSkillGraph(
  definitions: readonly SkillDefinition[] | SkillGraph,
): SkillGraphValidationResult {
  const skills = Array.isArray(definitions) ? definitions : (definitions as SkillGraph)?.skills;
  if (!Array.isArray(skills)) return {
    valid: false,
    errors: [{ code: "malformed_skill", message: "Skill graph must contain a skills array" }],
  };
  const errors: SkillGraphValidationErrorDetail[] = [];
  const counts = new Map<string, number>();
  for (const skill of skills) {
    const skillId = typeof skill?.skillId === "string" ? skill.skillId : undefined;
    if (malformed(skill)) {
      errors.push({
        code: "malformed_skill",
        skillId,
        message: `Skill ${skillId || "<unknown>"} is malformed`,
      });
    }
    if (skillId) counts.set(skillId, (counts.get(skillId) ?? 0) + 1);
  }
  for (const [skillId, count] of [...counts].sort(([a], [b]) => compareIds(a, b))) {
    if (count > 1)
      errors.push({ code: "duplicate_skill_id", skillId, message: `Duplicate skill ${skillId}` });
  }

  const byId = new Map(skills.filter((skill) => typeof skill?.skillId === "string").map((skill) => [skill.skillId, skill]));
  for (const skill of [...skills].filter(
    (item): item is SkillDefinition => Boolean(item && typeof item.skillId === "string"),
  ).sort(compareSkills)) {
    const seen = new Set<string>();
    const prerequisiteIds = Array.isArray(skill.prerequisiteSkillIds)
      ? skill.prerequisiteSkillIds
      : [];
    for (const prerequisiteSkillId of prerequisiteIds) {
      if (seen.has(prerequisiteSkillId)) {
        errors.push({
          code: "duplicate_prerequisite_edge",
          skillId: skill.skillId,
          prerequisiteSkillId,
          message: `Duplicate prerequisite edge ${skill.skillId} -> ${prerequisiteSkillId}`,
        });
        continue;
      }
      seen.add(prerequisiteSkillId);
      if (prerequisiteSkillId === skill.skillId) {
        errors.push({
          code: "self_dependency",
          skillId: skill.skillId,
          prerequisiteSkillId,
          message: `Skill ${skill.skillId} cannot depend on itself`,
        });
      } else if (!byId.has(prerequisiteSkillId)) {
        errors.push({
          code: "missing_prerequisite",
          skillId: skill.skillId,
          prerequisiteSkillId,
          message: `Skill ${skill.skillId} references missing prerequisite ${prerequisiteSkillId}`,
        });
      } else if (
        byId.get(prerequisiteSkillId)!.domain !== skill.domain &&
        !skill.allowCrossDomainPrerequisites
      ) {
        errors.push({
          code: "cross_domain_dependency",
          skillId: skill.skillId,
          prerequisiteSkillId,
          message: `Cross-domain prerequisite ${skill.skillId} -> ${prerequisiteSkillId} is not allowed`,
        });
      }
    }
  }

  const state = new Map<string, "visiting" | "visited">();
  const reportedCycles = new Set<string>();
  const visit = (skillId: string, path: string[]) => {
    if (state.get(skillId) === "visited") return;
    if (state.get(skillId) === "visiting") {
      const start = path.indexOf(skillId);
      const cycle = [...path.slice(start), skillId];
      const key = [...new Set(cycle.slice(0, -1))].sort(compareIds).join("|");
      if (!reportedCycles.has(key)) {
        reportedCycles.add(key);
        errors.push({
          code: "circular_dependency",
          skillId,
          cycle,
          message: `Circular prerequisite chain: ${cycle.join(" -> ")}`,
        });
      }
      return;
    }
    state.set(skillId, "visiting");
    const authoredPrerequisites = byId.get(skillId)?.prerequisiteSkillIds;
    const prerequisites = [...(Array.isArray(authoredPrerequisites) ? authoredPrerequisites : [])]
      .filter((id) => byId.has(id) && id !== skillId)
      .sort(compareIds);
    for (const prerequisite of prerequisites) visit(prerequisite, [...path, skillId]);
    state.set(skillId, "visited");
  };
  for (const skillId of [...byId.keys()].sort(compareIds)) visit(skillId, []);
  return { valid: errors.length === 0, errors };
}

const validatedGraphs = new WeakSet<SkillGraph>();

function assertValidGraph(graph: SkillGraph): void {
  if (validatedGraphs.has(graph)) return;
  const validation = validateSkillGraph(graph);
  if (!validation.valid) throw new SkillGraphValidationError(validation.errors);
}

export function createSkillGraph(definitions: readonly SkillDefinition[]): SkillGraph {
  const validation = validateSkillGraph(definitions);
  if (!validation.valid) throw new SkillGraphValidationError(validation.errors);
  const skills = [...definitions].sort(compareSkills).map((skill) =>
    Object.freeze({
      ...skill,
      prerequisiteSkillIds: Object.freeze([...skill.prerequisiteSkillIds].sort(compareIds)),
      activities: skill.activities
        ? Object.freeze(
            [...skill.activities]
              .sort(
                (a, b) =>
                  (a.order ?? Number.MAX_SAFE_INTEGER) -
                    (b.order ?? Number.MAX_SAFE_INTEGER) ||
                  compareIds(a.activityId, b.activityId),
              )
              .map((activity) => Object.freeze({ ...activity })),
          )
        : undefined,
    }),
  );
  const graph = Object.freeze({ skills: Object.freeze(skills) });
  validatedGraphs.add(graph);
  return graph;
}

export function skillGraphFromCandidates(
  candidates: readonly AdaptiveCandidate[],
  prerequisites: readonly SkillPrerequisite[] = [],
): SkillGraph {
  const explicit = new Map<CanonicalSkillId, readonly CanonicalSkillId[]>();
  for (const requirement of prerequisites) {
    if (explicit.has(requirement.skillId)) {
      throw new SkillGraphValidationError([
        {
          code: "duplicate_skill_id",
          skillId: requirement.skillId,
          message: `Duplicate prerequisite definition for ${requirement.skillId}`,
        },
      ]);
    }
    explicit.set(requirement.skillId, requirement.prerequisiteSkillIds);
  }
  const grouped = new Map<CanonicalSkillId, AdaptiveCandidate[]>();
  for (const candidate of candidates) {
    const group = grouped.get(candidate.skillId) ?? [];
    group.push(candidate);
    grouped.set(candidate.skillId, group);
  }
  for (const skillId of explicit.keys()) {
    if (!grouped.has(skillId)) {
      throw new SkillGraphValidationError([
        {
          code: "missing_prerequisite",
          skillId,
          message: `Prerequisite definition targets unknown skill ${skillId}`,
        },
      ]);
    }
  }
  const definitions = [...grouped.entries()].map(([skillId, activities]) => {
    activities.sort((a, b) =>
      (a.sequenceIndex ?? a.order) - (b.sequenceIndex ?? b.order) || compareIds(a.activityId, b.activityId),
    );
    const first = activities[0];
    if (activities.some((candidate) => candidate.domain !== first.domain || candidate.conceptId !== first.conceptId)) {
      throw new SkillGraphValidationError([
        { code: "malformed_skill", skillId, message: `Skill ${skillId} has inconsistent candidate metadata` },
      ]);
    }
    const authoredEdges = activities.map((candidate) => candidate.prerequisiteIds ?? []);
    for (const edges of authoredEdges) {
      if (new Set(edges).size !== edges.length) {
        throw new SkillGraphValidationError([
          { code: "duplicate_prerequisite_edge", skillId, message: `Skill ${skillId} contains duplicate prerequisite edges` },
        ]);
      }
    }
    const normalizedEdges = authoredEdges.map((edges) => [...edges].sort(compareIds).join("|"));
    if (new Set(normalizedEdges).size > 1) {
      throw new SkillGraphValidationError([
        { code: "malformed_skill", skillId, message: `Skill ${skillId} has inconsistent candidate prerequisites` },
      ]);
    }
    const prerequisiteSkillIds = explicit.get(skillId) ?? authoredEdges[0];
    if (explicit.has(skillId) && authoredEdges[0].length &&
      [...prerequisiteSkillIds].sort(compareIds).join("|") !== normalizedEdges[0]) {
      throw new SkillGraphValidationError([
        { code: "malformed_skill", skillId, message: `Skill ${skillId} has conflicting prerequisite definitions` },
      ]);
    }
    return {
      skillId,
      name: skillId.split(".").at(-1) ?? skillId,
      domain: first.domain,
      conceptId: first.conceptId ?? `${first.domain}.unclassified`,
      level: first.contentType ?? first.activityType,
      prerequisiteSkillIds,
      difficulty: Math.min(...activities.map((candidate) => candidate.difficulty)),
      order: Math.min(...activities.map((candidate) => candidate.sequenceIndex ?? candidate.order)),
      activities: activities.map((candidate) => ({
        activityId: candidate.activityId,
        activityType: candidate.activityType,
        contentType: candidate.contentType,
        order: candidate.sequenceIndex ?? candidate.order,
        difficulty: candidate.difficulty,
      })),
    } satisfies SkillDefinition;
  });
  return createSkillGraph(definitions);
}

function graphMap(graph: SkillGraph): Map<CanonicalSkillId, Readonly<SkillDefinition>> {
  assertValidGraph(graph);
  return new Map(graph.skills.map((skill) => [skill.skillId, skill]));
}

export function getSkill(graph: SkillGraph, skillId: CanonicalSkillId): Readonly<SkillDefinition> | null {
  assertValidGraph(graph);
  return graph.skills.find((skill) => skill.skillId === skillId) ?? null;
}

export function getDirectPrerequisites(
  graph: SkillGraph,
  skillId: CanonicalSkillId,
): Readonly<SkillDefinition>[] {
  const byId = graphMap(graph);
  return (byId.get(skillId)?.prerequisiteSkillIds ?? [])
    .map((id) => byId.get(id))
    .filter((skill): skill is Readonly<SkillDefinition> => Boolean(skill))
    .sort(compareSkills);
}

export function getAllPrerequisites(
  graph: SkillGraph,
  skillId: CanonicalSkillId,
): Readonly<SkillDefinition>[] {
  const result: Readonly<SkillDefinition>[] = [];
  const visited = new Set<CanonicalSkillId>();
  const visit = (id: CanonicalSkillId) => {
    for (const prerequisite of getDirectPrerequisites(graph, id)) {
      if (visited.has(prerequisite.skillId)) continue;
      visited.add(prerequisite.skillId);
      visit(prerequisite.skillId);
      result.push(prerequisite);
    }
  };
  visit(skillId);
  return result;
}

export function getDependents(
  graph: SkillGraph,
  skillId: CanonicalSkillId,
): Readonly<SkillDefinition>[] {
  assertValidGraph(graph);
  return graph.skills
    .filter((skill) => skill.prerequisiteSkillIds.includes(skillId))
    .sort(compareSkills);
}

export function getDescendants(
  graph: SkillGraph,
  skillId: CanonicalSkillId,
): Readonly<SkillDefinition>[] {
  const result: Readonly<SkillDefinition>[] = [];
  const visited = new Set<CanonicalSkillId>();
  const visit = (id: CanonicalSkillId) => {
    for (const dependent of getDependents(graph, id)) {
      if (visited.has(dependent.skillId)) continue;
      visited.add(dependent.skillId);
      result.push(dependent);
      visit(dependent.skillId);
    }
  };
  visit(skillId);
  return result;
}

function masteryState(
  learner: ChildMasteryModel | readonly PrerequisiteMasteryState[],
  skillId: CanonicalSkillId,
): PrerequisiteMasteryState | null {
  if (Array.isArray(learner)) return learner.find((state) => state.skillId === skillId) ?? null;
  const model = learner as ChildMasteryModel;
  const skill = model.skills.find((state) => state.skillId === skillId);
  if (!skill) return null;
  const review = model.reviews.find((review) => review.skillId === skillId);
  return {
    skillId,
    masteryScore: skill.masteryScore,
    effectiveMastery:
      review ? review.effectiveMastery : skill.masteryScore,
    evidenceCount: skill.evidenceCount,
    confidence: skill.confidence,
  };
}

function evaluatePrerequisite(
  learner: ChildMasteryModel | readonly PrerequisiteMasteryState[],
  skillId: CanonicalSkillId,
): PrerequisiteEvaluation {
  const state = masteryState(learner, skillId);
  const masteryScore = state?.masteryScore ?? null;
  const effectiveMastery = state?.effectiveMastery === undefined ? masteryScore : state.effectiveMastery;
  const evidenceCount = state?.evidenceCount ?? 0;
  const confidence = state?.confidence ?? 0;
  let reason: PrerequisiteEvidenceReason = "mastered";
  if (!state) reason = "missing_evidence";
  else if (
    !Number.isFinite(evidenceCount) || evidenceCount < 0 ||
    !Number.isFinite(confidence) || confidence < 0 || confidence > 1 ||
    (masteryScore !== null && (!Number.isFinite(masteryScore) || masteryScore < 0 || masteryScore > 100)) ||
    (effectiveMastery !== null && (!Number.isFinite(effectiveMastery) || effectiveMastery < 0 || effectiveMastery > 100))
  ) reason = "invalid_evidence";
  else if (evidenceCount < SKILL_READINESS_THRESHOLDS.minimumEvidence) reason = "sparse_evidence";
  else if (confidence < SKILL_READINESS_THRESHOLDS.minimumConfidence) reason = "low_confidence";
  else if (
    masteryScore === null || masteryScore < SKILL_READINESS_THRESHOLDS.minimumMasteryScore
  ) reason = "weak_mastery";
  else if (
    effectiveMastery === null ||
    effectiveMastery < SKILL_READINESS_THRESHOLDS.minimumEffectiveMastery
  ) reason = "weak_effective_mastery";
  return {
    skillId,
    masteryScore,
    effectiveMastery,
    evidenceCount,
    confidence,
    satisfied: reason === "mastered",
    reason,
  };
}

export function getReadiness(
  graph: SkillGraph,
  targetSkillId: CanonicalSkillId,
  learner: ChildMasteryModel | readonly PrerequisiteMasteryState[],
): SkillReadiness {
  const target = getSkill(graph, targetSkillId);
  if (!target)
    return {
      targetSkillId,
      status: "UNKNOWN",
      reason: "unknown_target_skill",
      required: [], mastered: [], weak: [], missing: [], gaps: [],
    };
  const required = getAllPrerequisites(graph, targetSkillId).map((skill) => skill.skillId);
  if (required.length === 0)
    return {
      targetSkillId,
      status: "READY",
      reason: "no_prerequisites",
      required, mastered: [], weak: [], missing: [], gaps: [],
    };
  const evaluations = required.map((requiredId) => evaluatePrerequisite(learner, requiredId));
  const mastered = evaluations.filter((item) => item.satisfied).map((item) => item.skillId);
  const missing = evaluations.filter((item) => item.reason === "missing_evidence").map((item) => item.skillId);
  const weak = evaluations
    .filter((item) => !item.satisfied && item.reason !== "missing_evidence")
    .map((item) => item.skillId);
  const gaps = evaluations.filter((item) => !item.satisfied);
  const insufficient = gaps.some((item) =>
    ["missing_evidence", "invalid_evidence", "sparse_evidence", "low_confidence"].includes(item.reason),
  );
  return {
    targetSkillId,
    status: gaps.length === 0 ? "READY" : insufficient ? "INSUFFICIENT_EVIDENCE" : "NOT_READY",
    reason:
      gaps.length === 0
        ? "all_prerequisites_ready"
        : insufficient
          ? "prerequisite_evidence_gap"
          : "prerequisite_mastery_gap",
    required, mastered, weak, missing, gaps,
  };
}

export function getPrerequisiteGaps(
  graph: SkillGraph,
  targetSkillId: CanonicalSkillId,
  learner: ChildMasteryModel | readonly PrerequisiteMasteryState[],
): PrerequisiteEvaluation[] {
  return getReadiness(graph, targetSkillId, learner).gaps;
}

export function getUnlockedSkills(
  graph: SkillGraph,
  learner: ChildMasteryModel | readonly PrerequisiteMasteryState[],
): Readonly<SkillDefinition>[] {
  assertValidGraph(graph);
  return graph.skills.filter((skill) => getReadiness(graph, skill.skillId, learner).status === "READY");
}

export function getBlockedSkills(
  graph: SkillGraph,
  learner: ChildMasteryModel | readonly PrerequisiteMasteryState[],
): SkillReadiness[] {
  assertValidGraph(graph);
  return graph.skills
    .map((skill) => getReadiness(graph, skill.skillId, learner))
    .filter((readiness) => readiness.status !== "READY");
}

export function getNextPrerequisiteToStrengthen(
  graph: SkillGraph,
  targetSkillId: CanonicalSkillId,
  learner: ChildMasteryModel | readonly PrerequisiteMasteryState[],
): Readonly<SkillDefinition> | null {
  const gaps = new Set(getPrerequisiteGaps(graph, targetSkillId, learner).map((gap) => gap.skillId));
  return graph.skills.find(
    (skill) => gaps.has(skill.skillId) && getReadiness(graph, skill.skillId, learner).status === "READY",
  ) ?? null;
}

export function getSkillsUnlockedAfterMastery(
  graph: SkillGraph,
  skillId: CanonicalSkillId,
  learner: ChildMasteryModel | readonly PrerequisiteMasteryState[],
): Readonly<SkillDefinition>[] {
  const states: PrerequisiteMasteryState[] = graph.skills.map((skill) => {
    const state = masteryState(learner, skill.skillId);
    return state ?? {
      skillId: skill.skillId, masteryScore: null, effectiveMastery: null, evidenceCount: 0, confidence: 0,
    };
  });
  const before = new Set(getUnlockedSkills(graph, states).map((skill) => skill.skillId));
  const index = states.findIndex((state) => state.skillId === skillId);
  const mastered: PrerequisiteMasteryState = {
    skillId,
    masteryScore: 100,
    effectiveMastery: 100,
    evidenceCount: Math.max(SKILL_READINESS_THRESHOLDS.minimumEvidence, states[index]?.evidenceCount ?? 0),
    confidence: 1,
  };
  if (index >= 0) states[index] = mastered;
  else states.push(mastered);
  return getUnlockedSkills(graph, states).filter((skill) => !before.has(skill.skillId));
}

/** Compatibility adapter for older callers; canonical traversal lives in the graph APIs above. */
export function unresolvedPrerequisites(
  skillId: CanonicalSkillId,
  prerequisites: SkillPrerequisite[],
  masteries: readonly PrerequisiteMasteryState[],
): CanonicalSkillId[] {
  const requirement = prerequisites.find((entry) => entry.skillId === skillId);
  if (!requirement) return [];
  return requirement.prerequisiteSkillIds.filter(
    (requiredId) => !evaluatePrerequisite(masteries, requiredId).satisfied,
  );
}
