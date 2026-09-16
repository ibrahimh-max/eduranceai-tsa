import { orderedUniqueAttempts, classifyAttemptEvidence } from "./attempts";
import { CONFUSION_THRESHOLDS } from "./constants";
import { getSkill, type SkillGraph } from "./prerequisites";
import type {
  CanonicalSkillId,
  ConfusionEvidenceReference,
  ConfusionSeverity,
  ConfusionSignal,
  ConfusionState,
  LearningAttempt,
  LearningDomain,
  MathSkillId,
  ReadingSkillId,
} from "./types";

export const KNOWN_READING_CONFUSION_PAIRS: ReadonlyArray<
  readonly [ReadingSkillId, ReadingSkillId]
> = [
  ["reading.letter.lowercase.b", "reading.letter.lowercase.d"],
  ["reading.letter.lowercase.b", "reading.letter.lowercase.p"],
  ["reading.letter.lowercase.m", "reading.letter.lowercase.n"],
];

export interface ConfusionRelationship {
  sourceSkillId: CanonicalSkillId;
  confusedWithSkillId: CanonicalSkillId;
  domain: LearningDomain;
  conceptId?: string;
  context?: string;
  remediationActivityIds?: readonly string[];
}

export interface ConfusionThresholds {
  minimumEvidence: number;
  confirmedEvidence: number;
  confidenceEvidence: number;
  recoveryConfidenceReduction: number;
  resolutionSuccesses: number;
  highSeverityEvidence: number;
  recentResolutionWindowMs: number;
  recentEvidenceLimit: number;
}

export interface DetectConfusionsOptions {
  relationships?: readonly ConfusionRelationship[];
  skillGraph?: SkillGraph;
  thresholds?: Partial<ConfusionThresholds>;
  /** Explicit clock used only for the recently-resolved view. */
  asOf?: string;
}

const LOWERCASE_REMEDIATION_LETTERS = new Set(["B", "D", "P", "M", "N"]);
const key = (source: CanonicalSkillId, target: CanonicalSkillId) => `${source}->${target}`;
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const round = (value: number) => Math.round(value * 100) / 100;

function remediationSkillId(skillId: CanonicalSkillId): CanonicalSkillId {
  const match = /^reading\.letter\.uppercase\.([A-Z])$/.exec(skillId);
  if (!match || !LOWERCASE_REMEDIATION_LETTERS.has(match[1])) return skillId;
  return `reading.letter.lowercase.${match[1].toLowerCase()}`;
}

const readingActivityIds = (a: string, b: string) => [
  `reading.discrimination.${a}_${b}.01`,
  `reading.discrimination.${a}_${b}.02`,
];

export const KNOWN_READING_CONFUSION_RELATIONSHIPS: readonly ConfusionRelationship[] =
  KNOWN_READING_CONFUSION_PAIRS.flatMap(([left, right]) => {
    const letters = [left.split(".").at(-1)!, right.split(".").at(-1)!];
    const remediationActivityIds = readingActivityIds(letters[0], letters[1]);
    const shared = {
      domain: "reading" as const,
      conceptId: "reading.letter.lowercase.confusion",
      context: "visual letter discrimination",
      remediationActivityIds,
    };
    return [
      { ...shared, sourceSkillId: left, confusedWithSkillId: right },
      { ...shared, sourceSkillId: right, confusedWithSkillId: left },
    ];
  });

/** Number Recognition & Counting's known confusable pairs — visual
 *  (digit-shape) and verbal (word-similarity) confusions, same idea as
 *  KNOWN_READING_CONFUSION_PAIRS. "13"/"30" is registered even though "30"
 *  is outside this round's 0-20 content range — same "configured but not
 *  yet content-backed" precedent as skillGraphRegistry.ts's
 *  futureLowercaseWriting: inert today (no attempt can ever reference
 *  math.number.30), ready the moment content extends past 20. */
export const KNOWN_MATH_CONFUSION_PAIRS: ReadonlyArray<readonly [MathSkillId, MathSkillId]> = [
  ["math.number.6", "math.number.9"],
  ["math.number.7", "math.number.17"],
  ["math.number.13", "math.number.30"],
];

export const KNOWN_MATH_CONFUSION_RELATIONSHIPS: readonly ConfusionRelationship[] =
  KNOWN_MATH_CONFUSION_PAIRS.flatMap(([left, right]) => {
    const shared = {
      domain: "math" as const,
      conceptId: "math.number.confusion",
      context: "number recognition",
    };
    return [
      { ...shared, sourceSkillId: left, confusedWithSkillId: right },
      { ...shared, sourceSkillId: right, confusedWithSkillId: left },
    ];
  });

/** The full known-confusion set every production call site defaults to
 *  when it doesn't supply its own `relationships` (see deriveAll below).
 *  Reading and Math currently the only domains with authored pairs. */
export const KNOWN_CONFUSION_RELATIONSHIPS: readonly ConfusionRelationship[] = [
  ...KNOWN_READING_CONFUSION_RELATIONSHIPS,
  ...KNOWN_MATH_CONFUSION_RELATIONSHIPS,
];

function configuredThresholds(overrides?: Partial<ConfusionThresholds>): ConfusionThresholds {
  const value = { ...CONFUSION_THRESHOLDS, ...overrides };
  if (
    !Number.isInteger(value.minimumEvidence) ||
    value.minimumEvidence < 2 ||
    !Number.isInteger(value.confirmedEvidence) ||
    value.confirmedEvidence < value.minimumEvidence ||
    !Number.isInteger(value.confidenceEvidence) ||
    value.confidenceEvidence < value.minimumEvidence ||
    !Number.isFinite(value.recoveryConfidenceReduction) ||
    value.recoveryConfidenceReduction < 0 ||
    value.recoveryConfidenceReduction > 1 ||
    !Number.isInteger(value.resolutionSuccesses) ||
    value.resolutionSuccesses < 1 ||
    !Number.isInteger(value.highSeverityEvidence) ||
    value.highSeverityEvidence < value.confirmedEvidence ||
    !Number.isFinite(value.recentResolutionWindowMs) ||
    value.recentResolutionWindowMs < 0 ||
    !Number.isInteger(value.recentEvidenceLimit) ||
    value.recentEvidenceLimit < 1
  )
    throw new Error("Invalid confusion thresholds");
  return value;
}

function fromLegacyPairs(
  pairs: ReadonlyArray<readonly [CanonicalSkillId, CanonicalSkillId]>,
): ConfusionRelationship[] {
  return pairs.flatMap(([left, right]) => {
    const domain = left.split(".", 1)[0] as LearningDomain;
    return [
      { sourceSkillId: left, confusedWithSkillId: right, domain },
      { sourceSkillId: right, confusedWithSkillId: left, domain },
    ];
  });
}

function normalizeOptions(
  input?: DetectConfusionsOptions | ReadonlyArray<readonly [CanonicalSkillId, CanonicalSkillId]>,
): DetectConfusionsOptions {
  return Array.isArray(input)
    ? { relationships: fromLegacyPairs(input) }
    : ((input ?? {}) as DetectConfusionsOptions);
}

function validRelationships(
  configured: readonly ConfusionRelationship[],
  graph?: SkillGraph,
): Map<string, ConfusionRelationship> {
  const result = new Map<string, ConfusionRelationship>();
  for (const relationship of configured) {
    const source = relationship.sourceSkillId;
    const target = relationship.confusedWithSkillId;
    if (
      !source ||
      !target ||
      source === target ||
      !source.startsWith(`${relationship.domain}.`) ||
      !target.startsWith(`${relationship.domain}.`)
    )
      continue;
    if (graph) {
      const sourceDefinition = getSkill(graph, source);
      const targetDefinition = getSkill(graph, target);
      if (
        !sourceDefinition ||
        !targetDefinition ||
        sourceDefinition.domain !== relationship.domain ||
        targetDefinition.domain !== relationship.domain
      )
        continue;
    }
    const relationshipKey = key(source, target);
    if (!result.has(relationshipKey)) result.set(relationshipKey, relationship);
  }
  return result;
}

function responseSkill(attempt: LearningAttempt): CanonicalSkillId | null {
  if (attempt.domain === "reading" && attempt.metadata.kind === "reading") {
    if (
      attempt.metadata.matchType !== "no_match" ||
      !attempt.metadata.expectedText?.trim() ||
      !attempt.metadata.transcript?.trim()
    )
      return null;
    return attempt.metadata.confusedWithSkillId ?? null;
  }
  return attempt.metadata.confusedWithSkillId ?? null;
}

function recoveryTargets(
  attempt: LearningAttempt,
): readonly [CanonicalSkillId, CanonicalSkillId] | null {
  if (attempt.domain === "reading" && attempt.metadata.kind === "reading_discrimination")
    return attempt.metadata.targetSkillIds;
  return attempt.metadata.confusionTargetSkillIds ?? null;
}

interface Aggregate {
  relationship: ConfusionRelationship;
  errors: ConfusionEvidenceReference[];
  recoveries: ConfusionEvidenceReference[];
  cycleRecoveryCount: number;
  recurrenceCount: number;
  resolvedAt: string | null;
}

function deriveAll(
  history: readonly LearningAttempt[],
  input?: DetectConfusionsOptions | ReadonlyArray<readonly [CanonicalSkillId, CanonicalSkillId]>,
): ConfusionSignal[] {
  const settings = normalizeOptions(input);
  const limit = configuredThresholds(settings.thresholds);
  if (settings.asOf !== undefined && !Number.isFinite(Date.parse(settings.asOf)))
    throw new Error("Confusion asOf must be a valid timestamp");
  const relationships = validRelationships(
    settings.relationships ?? KNOWN_CONFUSION_RELATIONSHIPS,
    settings.skillGraph,
  );
  const aggregates = new Map<string, Aggregate>();
  const ordered = orderedUniqueAttempts(history);

  for (const attempt of ordered) {
    const evidence = classifyAttemptEvidence(attempt);
    if (!evidence.valid || !evidence.measurable) continue;

    if (evidence.kind === "negative" && evidence.affectsConfusion) {
      const source = remediationSkillId(attempt.skillId);
      const targetRaw = responseSkill(attempt);
      const target = targetRaw ? remediationSkillId(targetRaw) : null;
      if (!target) continue;
      const relationship = relationships.get(key(source, target));
      if (!relationship || relationship.domain !== attempt.domain) continue;
      const aggregate = aggregates.get(key(source, target)) ?? {
        relationship,
        errors: [],
        recoveries: [],
        cycleRecoveryCount: 0,
        recurrenceCount: 0,
        resolvedAt: null,
      };
      if (aggregate.cycleRecoveryCount >= limit.resolutionSuccesses) aggregate.recurrenceCount += 1;
      aggregate.cycleRecoveryCount = 0;
      aggregate.resolvedAt = null;
      aggregate.errors.push({
        attemptId: attempt.id,
        occurredAt: attempt.completedAt,
        kind: "incorrect",
      });
      aggregates.set(key(source, target), aggregate);
      continue;
    }

    if (evidence.kind !== "positive" || !evidence.independent) continue;
    const targets = recoveryTargets(attempt);
    if (!targets) continue;
    const normalizedTargets = new Set(targets.map(remediationSkillId));
    for (const aggregate of aggregates.values()) {
      const { sourceSkillId, confusedWithSkillId } = aggregate.relationship;
      if (!normalizedTargets.has(sourceSkillId) || !normalizedTargets.has(confusedWithSkillId))
        continue;
      // Recovery can only change a confusion that first crossed the configured
      // persistent-evidence threshold. Practice after one isolated error must
      // not manufacture a resolved confusion record.
      if (aggregate.errors.length < limit.minimumEvidence) continue;
      if (aggregate.cycleRecoveryCount >= limit.resolutionSuccesses) continue;
      aggregate.cycleRecoveryCount += 1;
      aggregate.recoveries.push({
        attemptId: attempt.id,
        occurredAt: attempt.completedAt,
        kind: "recovery",
      });
      if (aggregate.cycleRecoveryCount >= limit.resolutionSuccesses)
        aggregate.resolvedAt = attempt.completedAt;
    }
  }

  const asOfMs = settings.asOf === undefined ? null : Date.parse(settings.asOf);
  return [...aggregates.values()]
    .map((aggregate): ConfusionSignal => {
      const incorrectCount = aggregate.errors.length;
      const recoveryCount = aggregate.cycleRecoveryCount;
      const resolved = recoveryCount >= limit.resolutionSuccesses;
      let state: ConfusionState;
      if (resolved) state = "resolved";
      else if (recoveryCount > 0) state = "improving";
      else if (incorrectCount >= limit.confirmedEvidence) state = "confirmed";
      else if (incorrectCount >= limit.minimumEvidence) state = "emerging";
      else state = "isolated";
      const active = state !== "isolated" && state !== "resolved";
      const baseConfidence = Math.min(1, incorrectCount / limit.confidenceEvidence);
      const confidence = round(
        resolved
          ? 0
          : baseConfidence * Math.max(0, 1 - recoveryCount * limit.recoveryConfidenceReduction),
      );
      let severity: ConfusionSeverity = "low";
      if (active && incorrectCount >= limit.highSeverityEvidence) severity = "high";
      else if (active && (state === "confirmed" || state === "improving")) severity = "moderate";
      const combined = [...aggregate.errors, ...aggregate.recoveries].sort(
        (a, b) =>
          Date.parse(a.occurredAt) - Date.parse(b.occurredAt) || compare(a.attemptId, b.attemptId),
      );
      const firstObservedAt = aggregate.errors[0].occurredAt;
      const lastObservedAt = aggregate.errors.at(-1)!.occurredAt;
      const lastUpdatedAt = combined.at(-1)!.occurredAt;
      const recentlyResolved = Boolean(
        resolved &&
        aggregate.resolvedAt &&
        asOfMs !== null &&
        asOfMs >= Date.parse(aggregate.resolvedAt) &&
        asOfMs - Date.parse(aggregate.resolvedAt) <= limit.recentResolutionWindowMs,
      );
      const { relationship } = aggregate;
      const reason =
        state === "isolated"
          ? "One measured incorrect response is retained as isolated evidence, not persistent confusion"
          : state === "resolved"
            ? `${incorrectCount} measured incorrect responses followed by ${recoveryCount} independent discrimination successes`
            : state === "improving"
              ? `${incorrectCount} measured incorrect responses with ${recoveryCount} independent recovery successes`
              : `${incorrectCount} repeated measured incorrect responses mapped ${relationship.sourceSkillId} to ${relationship.confusedWithSkillId}`;
      return {
        sourceSkillId: relationship.sourceSkillId,
        confusedWithSkillId: relationship.confusedWithSkillId,
        domain: relationship.domain,
        conceptId: relationship.conceptId,
        context: relationship.context,
        state,
        severity,
        confidence,
        skillIds: [relationship.sourceSkillId, relationship.confusedWithSkillId],
        evidenceCount: combined.length,
        incorrectCount,
        recoveryCount,
        firstObservedAt,
        lastObservedAt,
        lastUpdatedAt,
        resolvedAt: aggregate.resolvedAt,
        active,
        resolved,
        recurring: aggregate.recurrenceCount > 0,
        recurrenceCount: aggregate.recurrenceCount,
        recentlyResolved,
        recentEvidence: combined.slice(-limit.recentEvidenceLimit),
        remediation: {
          targetSkillIds: [relationship.sourceSkillId, relationship.confusedWithSkillId],
          activityIds: [...(relationship.remediationActivityIds ?? [])],
        },
        reason,
      };
    })
    .sort(
      (a, b) =>
        Number(b.active) - Number(a.active) ||
        b.incorrectCount - a.incorrectCount ||
        compare(a.sourceSkillId, b.sourceSkillId) ||
        compare(a.confusedWithSkillId, b.confusedWithSkillId),
    );
}

/** Returns persistent and resolved states. One-off mistakes remain queryable via getConfusionState. */
export function detectConfusions(
  history: readonly LearningAttempt[],
  input?: DetectConfusionsOptions | ReadonlyArray<readonly [CanonicalSkillId, CanonicalSkillId]>,
): ConfusionSignal[] {
  return deriveAll(history, input).filter((signal) => signal.state !== "isolated");
}

export function getConfusionState(
  history: readonly LearningAttempt[],
  sourceSkillId: CanonicalSkillId,
  confusedWithSkillId: CanonicalSkillId,
  input?: DetectConfusionsOptions | ReadonlyArray<readonly [CanonicalSkillId, CanonicalSkillId]>,
): ConfusionSignal | null {
  return (
    deriveAll(history, input).find(
      (signal) =>
        signal.sourceSkillId === sourceSkillId &&
        signal.confusedWithSkillId === confusedWithSkillId,
    ) ?? null
  );
}

export const isActiveConfusion = (signal: ConfusionSignal): boolean =>
  signal.active && !signal.resolved;

export const getActiveConfusions = (signals: readonly ConfusionSignal[]): ConfusionSignal[] =>
  signals.filter(isActiveConfusion);

/** Reporting-only view; directional records remain canonical. */
export function getBidirectionalConfusions(
  signals: readonly ConfusionSignal[],
): Array<readonly [ConfusionSignal, ConfusionSignal]> {
  const byDirection = new Map(
    signals.map((signal) => [key(signal.sourceSkillId, signal.confusedWithSkillId), signal]),
  );
  const seen = new Set<string>();
  const result: Array<readonly [ConfusionSignal, ConfusionSignal]> = [];
  for (const signal of signals) {
    const reverse = byDirection.get(key(signal.confusedWithSkillId, signal.sourceSkillId));
    if (!reverse) continue;
    const pair = [signal.sourceSkillId, signal.confusedWithSkillId].sort(compare).join("::");
    if (seen.has(pair)) continue;
    seen.add(pair);
    result.push(
      compare(signal.sourceSkillId, signal.confusedWithSkillId) <= 0
        ? [signal, reverse]
        : [reverse, signal],
    );
  }
  return result.sort((a, b) => compare(a[0].sourceSkillId, b[0].sourceSkillId));
}

export const getConfusionSeverity = (signal: ConfusionSignal): ConfusionSeverity => signal.severity;

export const getRemediationTargets = (
  signal: ConfusionSignal,
): readonly [CanonicalSkillId, CanonicalSkillId] => signal.remediation.targetSkillIds;

export function explainConfusion(signal: ConfusionSignal) {
  return {
    sourceSkillId: signal.sourceSkillId,
    confusedWithSkillId: signal.confusedWithSkillId,
    state: signal.state,
    severity: signal.severity,
    evidenceCount: signal.evidenceCount,
    recentEvidence: signal.recentEvidence,
    reason: signal.reason,
  };
}
