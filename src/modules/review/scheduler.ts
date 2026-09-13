import { DAY_MS, REVIEW_CONFIG as C } from "./config";

export type ReviewState = "not_ready" | "fresh" | "due_soon" | "due" | "overdue" | "relearning";
export interface ReviewEvidence {
  id: string;
  occurredAt: string;
  outcome: "success" | "failure";
  independent: boolean;
  previousMastery: number;
}
export interface ReviewInput {
  skillId: string;
  storedMastery: number;
  confidence: number;
  evidenceCount: number;
  events: readonly ReviewEvidence[];
  unresolvedConfusion?: boolean;
  asOf: string;
}
export interface ReviewEvent {
  attemptId: string;
  occurredAt: string;
  wasReview: boolean;
  intervalDays: number;
  nextReviewAt: string;
  reason:
    | "initial_learning"
    | "spaced_success"
    | "practice_success"
    | "supported_success"
    | "measured_failure";
}
export interface SkillReview {
  skillId: string;
  state: ReviewState;
  nextReviewAt: string | null;
  intervalDays: number;
  storedMastery: number;
  effectiveMastery: number;
  retentionConfidence: number;
  retentionRisk: number;
  priority: number;
  trend: "declining" | "stable";
  recentlyStrengthened: boolean;
  history: ReviewEvent[];
  reasons: string[];
}
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const round = (x: number) => Math.round(x * 100) / 100;
const iso = (ms: number) => new Date(ms).toISOString();

/** Pure timing policy: accepts evidence from any domain and never writes mastery. */
export function deriveSkillReview(input: ReviewInput): SkillReview {
  const now = Date.parse(input.asOf);
  if (!Number.isFinite(now)) throw new Error("Review asOf must be a valid UTC instant");
  if (![input.storedMastery, input.confidence, input.evidenceCount].every(Number.isFinite))
    throw new Error("Invalid review mastery summary");
  const unique = new Map<string, ReviewEvidence>();
  for (const event of input.events) {
    const at = Date.parse(event.occurredAt);
    if (!Number.isFinite(at) || at > now) continue;
    const previous = unique.get(event.id);
    if (previous && JSON.stringify(previous) !== JSON.stringify(event))
      throw new Error("Conflicting review evidence");
    unique.set(event.id, event);
  }
  const events = [...unique.values()].sort(
    (a, b) =>
      Date.parse(a.occurredAt) - Date.parse(b.occurredAt) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  const score = clamp(input.storedMastery, 0, 100);
  const confidence = clamp(
    Math.min(
      input.confidence,
      events.reduce(
        (sum, e) => sum + (e.independent || e.outcome === "failure" ? 1 : C.assistanceReduction),
        0,
      ) / C.evidenceForFullConfidence,
    ),
    0,
    1,
  );
  const result: SkillReview = {
    skillId: input.skillId,
    state: "not_ready",
    nextReviewAt: null,
    intervalDays: 0,
    storedMastery: input.storedMastery,
    effectiveMastery: score,
    retentionConfidence: confidence,
    retentionRisk: 0,
    priority: 0,
    trend: "stable",
    recentlyStrengthened: false,
    history: [],
    reasons: [],
  };
  let interval: number = C.initialIntervalDays;
  let next: number | null = null;
  let failures = 0;
  let previouslyStrong = false;
  let lastStrengthened: number | null = null;
  let independentSuccesses = 0;
  let evidenceQuality = 0;
  for (const event of events) {
    const at = Date.parse(event.occurredAt);
    previouslyStrong ||= event.previousMastery >= C.strongMastery;
    evidenceQuality += event.independent || event.outcome === "failure" ? 1 : C.assistanceReduction;
    if (event.outcome === "success" && event.independent) independentSuccesses++;
    if (next === null && independentSuccesses === 0) continue;
    const wasReview = next !== null && at >= next;
    let reason: ReviewEvent["reason"] = "practice_success";
    if (event.outcome === "failure") {
      lastStrengthened = null;
      failures++;
      interval *= C.failureReduction;
      reason = "measured_failure";
    } else if (!event.independent) {
      lastStrengthened = null;
      failures = 0;
      interval *= C.assistanceReduction;
      reason = "supported_success";
    } else {
      failures = 0;
      if (next === null) {
        interval =
          C.initialIntervalDays *
          (event.previousMastery >= C.strongMastery ? 1 : C.assistanceReduction);
        reason = "initial_learning";
      } else if (wasReview) {
        interval *=
          evidenceQuality / C.evidenceForFullConfidence >= C.highConfidence
            ? C.growthMultiplier
            : C.lowConfidenceGrowth;
        lastStrengthened = at;
        reason = "spaced_success";
      }
    }
    interval = clamp(interval, C.minIntervalDays, C.maxIntervalDays);
    // Massed successes do not postpone a due date indefinitely.
    if (next === null || reason !== "practice_success") next = at + interval * DAY_MS;
    result.history.push({
      attemptId: event.id,
      occurredAt: iso(at),
      wasReview,
      intervalDays: interval,
      nextReviewAt: iso(next),
      reason,
    });
  }
  const relearning = previouslyStrong && failures >= C.relearningFailures;
  if (
    next === null ||
    events.length < C.minEvidence ||
    input.evidenceCount < C.minEvidence ||
    (score < C.minMastery && !relearning)
  ) {
    result.reasons.push(
      "More measured learning and an independent success are required before scheduling.",
    );
    return result;
  }
  const recent = events.slice(-C.trendWindow);
  result.trend =
    recent.filter((e) => e.outcome === "failure").length >= C.relearningFailures
      ? "declining"
      : "stable";
  const assistance =
    recent.filter((e) => !e.independent && e.outcome === "success").length / recent.length;
  const effectiveInterval = interval;
  const lateness = Math.max(0, now - next);
  const decay = Math.min(
    C.maxDecayPoints,
    (lateness / (effectiveInterval * DAY_MS)) * C.decayPointsPerInterval,
  );
  result.state = relearning
    ? "relearning"
    : now >= next + C.overdueDays * DAY_MS
      ? "overdue"
      : now >= next
        ? "due"
        : next - now <= effectiveInterval * DAY_MS * C.dueSoonFraction
          ? "due_soon"
          : "fresh";
  result.intervalDays = round(effectiveInterval);
  result.nextReviewAt = iso(next);
  result.effectiveMastery = round(Math.max(0, score - decay));
  result.retentionConfidence = round(
    confidence * (1 - decay / 100) * (relearning ? C.relearningConfidenceFactor : 1),
  );
  result.retentionRisk = round(Math.max(decay / C.maxDecayPoints, relearning ? 1 : 0));
  result.recentlyStrengthened =
    lastStrengthened !== null && now - lastStrengthened <= C.recentlyStrengthenedDays * DAY_MS;
  const base =
    result.state === "relearning"
      ? C.priority.relearning
      : result.state === "overdue"
        ? C.priority.overdue
        : result.state === "due"
          ? C.priority.due
          : 0;
  result.priority = base
    ? round(
        base +
          Math.min(C.priority.maxAge, lateness / DAY_MS) +
          (input.unresolvedConfusion ? C.priority.confusion : 0) +
          (result.trend === "declining" ? C.priority.declining : 0),
      )
    : 0;
  result.reasons = [
    "Schedule replayed from qualified evidence; stored mastery is unchanged.",
    `Interval ${result.intervalDays} UTC days; ${result.trend} trend; ${Math.round(assistance * 100)}% supported evidence.`,
    `${result.state}; inactivity adjustment ${round(decay)} points.`,
  ];
  return result;
}
export const getReviewState = (input: ReviewInput) => deriveSkillReview(input).state;
export const getNextReviewAt = (input: ReviewInput) => deriveSkillReview(input).nextReviewAt;
export const getEffectiveMastery = (input: ReviewInput) =>
  deriveSkillReview(input).effectiveMastery;
export const getReviewPriority = (input: ReviewInput) => deriveSkillReview(input).priority;
export const getDueSkills = <T extends SkillReview>(reviews: readonly T[]): T[] =>
  reviews
    .filter((r) => r.priority > 0)
    .sort(
      (a, b) =>
        b.priority - a.priority || (a.skillId < b.skillId ? -1 : a.skillId > b.skillId ? 1 : 0),
    );
