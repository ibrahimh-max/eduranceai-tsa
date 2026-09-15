import { classifyAttemptEvidence, getAttemptCategory, orderedUniqueAttempts, validateAttempt } from "../adaptive/attempts";
import { detectConfusions, type DetectConfusionsOptions } from "../adaptive/confusion";
import type { AttemptCategory, AttemptEvidenceClassification, CanonicalSkillId, ConfusionSignal, LearningAttempt, LearningDomain } from "../adaptive/types";
import type { SkillGraph } from "../adaptive/prerequisites";
import { getMasteryHistory } from "./history";
import type { MasteryHistoryEvent } from "./types";

/** One entry per canonical attempt; derived changes never become separate persisted events. */
export interface LearningHistoryEntry {
  attemptId: string;
  studentId: string;
  occurredAt: string;
  domain: LearningDomain;
  skillId: CanonicalSkillId;
  relatedSkillIds: readonly CanonicalSkillId[];
  category: AttemptCategory;
  activityId?: string;
  activityType: LearningAttempt["activityType"];
  outcome: LearningAttempt["outcome"];
  assistanceLevel: LearningAttempt["assistanceLevel"];
  evidence: AttemptEvidenceClassification;
  academicResult: "success" | "assisted_success" | "failure" | "neutral";
  diagnosticOnly: boolean;
  reviewResult: "success" | "assisted_success" | "failure" | "neutral" | null;
  masteryChanges: readonly MasteryHistoryEvent[];
  confusionChanges: readonly { previousState: ConfusionSignal["state"] | null; current: ConfusionSignal }[];
}

export interface LearningHistoryFilter {
  domain?: LearningDomain;
  skillId?: CanonicalSkillId;
  /** Inclusive bounds on attempt completion, not synchronization time. */
  from?: string;
  to?: string;
}

export interface LearningHistoryInput {
  /** Resolved authenticated owner supplied by the existing repository/hydration boundary. */
  studentId: string;
  /** Full reconciled history, including pending outbox attempts when available. */
  attempts: readonly LearningAttempt[];
  skillGraph?: SkillGraph;
  confusionOptions?: Omit<DetectConfusionsOptions, "asOf">;
}

const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const direction = (signal: ConfusionSignal) => JSON.stringify([signal.sourceSkillId, signal.confusedWithSkillId]);

/** Pure read projection. Conflicting duplicates/malformed owned rows fail closed, never invent evidence. */
export function getLearningHistory(input: LearningHistoryInput, filter: LearningHistoryFilter = {}): LearningHistoryEntry[] {
  if (!input.studentId?.trim()) throw new Error("Learning history requires a resolved student owner");
  const owned = input.attempts.filter((attempt) => attempt?.studentId === input.studentId);
  for (const attempt of owned) {
    let valid = false;
    try {
      valid = validateAttempt(attempt, { graph: input.skillGraph, requireKnownActivity: false }).valid &&
        classifyAttemptEvidence(attempt).valid;
    } catch { /* Malformed legacy JSON is rejected at this boundary. */ }
    if (!valid) throw new Error("Learning history contains invalid attempt evidence; reload canonical history");
  }
  const attempts = orderedUniqueAttempts(owned);
  // Canonical normalization replaces diagnostic categories; retain authored review intent for display.
  const reviewAttemptIds = new Set(owned.filter(a => a.metadata.category === "review").map(a => a.id));
  const masteryByAttempt = new Map<string, MasteryHistoryEvent[]>();
  for (const event of getMasteryHistory(attempts)) {
    if (!event.evidenceIncluded || event.delta === 0) continue;
    const group = masteryByAttempt.get(event.attemptId) ?? [];
    group.push(event);
    masteryByAttempt.set(event.attemptId, group);
  }
  let previous = new Map<string, ConfusionSignal>();
  const entries = attempts.map((attempt, index): LearningHistoryEntry => {
    const evidence = classifyAttemptEvidence(attempt);
    const category = getAttemptCategory(attempt);
    const academicResult = evidence.kind === "positive" ? "success" :
      evidence.kind === "assisted_positive" ? "assisted_success" :
        evidence.kind === "negative" ? "failure" : "neutral";
    const confusionChanges: LearningHistoryEntry["confusionChanges"][number][] = [];
    // Replay through the existing detector: no second lifecycle or threshold implementation.
    if (evidence.affectsConfusion || evidence.kind === "positive") {
      const current = detectConfusions(attempts.slice(0, index + 1), {
        ...input.confusionOptions,
        asOf: attempt.completedAt,
      });
      for (const signal of current) {
        const before = previous.get(direction(signal));
        if (!before || before.state !== signal.state || before.recurrenceCount !== signal.recurrenceCount)
          confusionChanges.push({ previousState: before?.state ?? null, current: signal });
      }
      previous = new Map(current.map((signal) => [direction(signal), signal]));
    }
    const masteryChanges = masteryByAttempt.get(attempt.id) ?? [];
    const relatedSkillIds = [...new Set([
      attempt.skillId,
      ...masteryChanges.map((event) => event.skillId),
      ...(attempt.metadata.kind === "reading_discrimination" ? attempt.metadata.targetSkillIds : []),
      ...(attempt.metadata.confusionTargetSkillIds ?? []),
      ...confusionChanges.flatMap((change) => change.current.skillIds),
    ])].sort(compare);
    return {
      attemptId: attempt.id, studentId: input.studentId, occurredAt: attempt.completedAt,
      domain: attempt.domain, skillId: attempt.skillId, relatedSkillIds, category,
      activityId: attempt.metadata.activityId, activityType: attempt.activityType,
      outcome: attempt.outcome, assistanceLevel: attempt.assistanceLevel, evidence,
      academicResult, diagnosticOnly: category === "technical_failure",
      reviewResult: category === "review" || reviewAttemptIds.has(attempt.id)
        ? evidence.affectsReview ? academicResult : "neutral" : null,
      masteryChanges, confusionChanges,
    };
  });
  return filterLearningHistory(entries, filter);
}

export function filterLearningHistory(entries: readonly LearningHistoryEntry[], filter: LearningHistoryFilter = {}): LearningHistoryEntry[] {
  const from = filter.from === undefined ? -Infinity : Date.parse(filter.from);
  const to = filter.to === undefined ? Infinity : Date.parse(filter.to);
  if (Number.isNaN(from) || Number.isNaN(to) || from > to) throw new Error("Invalid learning history date range");
  return entries.filter((entry) =>
    (!filter.domain || entry.domain === filter.domain) &&
    (!filter.skillId || entry.relatedSkillIds.includes(filter.skillId)) &&
    Date.parse(entry.occurredAt) >= from && Date.parse(entry.occurredAt) <= to,
  ).sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt) || compare(a.attemptId, b.attemptId));
}

/** Most recent N entries, returned oldest-to-newest for stable timeline rendering. */
export function getRecentLearningHistory(input: LearningHistoryInput, count = 20, filter: LearningHistoryFilter = {}): LearningHistoryEntry[] {
  if (!Number.isInteger(count) || count < 0) throw new Error("History count must be a non-negative integer");
  const entries = getLearningHistory(input, filter);
  return count === 0 ? [] : entries.slice(-count);
}
