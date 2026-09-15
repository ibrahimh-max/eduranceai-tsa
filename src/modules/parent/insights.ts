// Learning Analytics & Insight System — a natural extension of Parent
// Dashboard, one level deeper, not a new analytics product.
//
// ARCHITECTURAL CONTRACT — same as summary.ts: this module is a PURE
// CONSUMER. Everything it returns is a translation of values already
// produced by:
//
//   - Student Learning History  (modules/mastery/learningHistory.ts) -> entries + their embedded masteryChanges
//   - Confusion Detection       (modules/adaptive/confusion.ts)      -> model.signals.recentlyResolvedConfusions
//
// No new mastery/scoring formula is introduced. "Mastery-band movement" is
// literally the existing masteryBandFor() classifier applied to mastery
// scores that already exist in Student Learning History's own chronological
// record (each LearningHistoryEntry.masteryChanges event already carries
// both `previousScore` and `masteryScore` for the moment it happened —
// this module reads the earliest and latest such values inside the window
// and reports whether the band changed, it never recomputes a score).
// "Consistency" is a small threshold classifier over the exact
// session/day-counting weeklyActivity() already does for the 1-week view,
// generalized to a longer window — the same kind of presentation banding
// masteryBandFor() itself already is, not a new evidence computation.

import type { ChildMasteryModel } from "../mastery/types";
import type { LearningHistoryEntry } from "../mastery/learningHistory";
import type { CanonicalSkillId, LearningDomain } from "../adaptive/types";
import {
  DOMAIN_LABEL,
  masteryBandFor,
  skillDisplayName,
  weeklyActivity,
  type MasteryBand,
  type WeeklyActivity,
} from "./summary";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_WINDOW_WEEKS = 4;

/** Ordinal only for comparing two existing bands — not a score. */
const BAND_RANK: Record<MasteryBand, number> = {
  not_started: 0,
  still_learning: 1,
  getting_there: 2,
  confident: 3,
};

export type ConsistencyLevel =
  "very_consistent" | "mostly_consistent" | "on_and_off" | "just_starting";

export const CONSISTENCY_LABEL: Record<ConsistencyLevel, string> = {
  very_consistent: "Practising most days",
  mostly_consistent: "Practising regularly",
  on_and_off: "A bit on and off",
  just_starting: "Just getting started",
};

export interface WeeklyBucket {
  from: string;
  to: string;
  activity: WeeklyActivity;
}

export interface BandMovement {
  domain: LearningDomain;
  domainLabel: string;
  /** Skill display names whose band went up within the window. */
  improved: string[];
  /** Skill display names whose band went down within the window. */
  declined: string[];
}

export interface ResolvedPattern {
  domain: LearningDomain;
  skillIds: readonly [CanonicalSkillId, CanonicalSkillId];
  /** Warm, positive sentence — the mirror image of struggleMessage(). */
  message: string;
}

export interface ParentInsights {
  studentId: string;
  generatedAt: string;
  windowWeeks: number;
  /** Oldest to newest, same order as a reader would scan a timeline. */
  weeks: WeeklyBucket[];
  /** Only domains where at least one skill's band actually changed. */
  bandMovements: BandMovement[];
  resolvedPatterns: ResolvedPattern[];
  consistency: ConsistencyLevel;
  consistencyLabel: string;
  isEmpty: boolean;
}

export interface ParentInsightsInput {
  model: ChildMasteryModel;
  history: readonly LearningHistoryEntry[];
  /** Explicit clock keeps the projection reproducible, as elsewhere. */
  asOf: string;
  windowWeeks?: number;
}

/** Warm phrasing for a confusion the detector has already decided is
 *  resolved. Mirrors struggleMessage()'s tone rules but for good news.
 *  Exported so modules/parent/teacherUpdate.ts can reuse the exact same
 *  wording rather than writing a second version of it. */
export function resolvedPatternMessage(
  skillIds: readonly [CanonicalSkillId, CanonicalSkillId],
): string {
  const [first, second] = skillIds;
  const a = skillDisplayName(first);
  const b = skillDisplayName(second);
  return `Used to mix up ${a} and ${b} — that's resolved now.`;
}

/** Earliest-vs-latest mastery-band comparison for every skill touched
 *  within [fromMs, toMs], grouped by domain. This is the one piece of
 *  "movement" logic in the app — buildParentInsights() below calls it for
 *  a 4-week window, and modules/parent/teacherUpdate.ts (Parent-Teacher
 *  Update System) calls it again for the since-last-share window. Neither
 *  caller reimplements it. */
export function bandMovementsInWindow(
  history: readonly LearningHistoryEntry[],
  model: ChildMasteryModel,
  fromMs: number,
  toMs: number,
): BandMovement[] {
  const inWindow = history.filter((entry) => {
    const at = Date.parse(entry.occurredAt);
    return Number.isFinite(at) && at >= fromMs && at <= toMs;
  });

  const domainBySkill = new Map<CanonicalSkillId, LearningDomain>(
    model.skills.map((skill) => [skill.skillId, skill.domain]),
  );

  // Earliest and latest mastery-change event per skill within the window —
  // both fields (`previousScore`/`masteryScore`) already exist on every
  // event, recorded at the moment it happened.
  const firstScore = new Map<CanonicalSkillId, number>();
  const lastScore = new Map<CanonicalSkillId, number>();
  for (const entry of inWindow) {
    for (const change of entry.masteryChanges) {
      if (!firstScore.has(change.skillId)) firstScore.set(change.skillId, change.previousScore);
      lastScore.set(change.skillId, change.masteryScore);
    }
  }

  const movementsByDomain = new Map<LearningDomain, { improved: string[]; declined: string[] }>();
  for (const [skillId, after] of lastScore) {
    const before = firstScore.get(skillId)!;
    const beforeBand = masteryBandFor(before);
    const afterBand = masteryBandFor(after);
    if (beforeBand === afterBand) continue;
    const domain = domainBySkill.get(skillId);
    if (!domain) continue;
    const bucket = movementsByDomain.get(domain) ?? { improved: [], declined: [] };
    const name = skillDisplayName(skillId);
    if (BAND_RANK[afterBand] > BAND_RANK[beforeBand]) bucket.improved.push(name);
    else bucket.declined.push(name);
    movementsByDomain.set(domain, bucket);
  }
  return [...movementsByDomain.entries()]
    .map(([domain, movement]) => ({ domain, domainLabel: DOMAIN_LABEL[domain], ...movement }))
    .sort((a, b) => a.domain.localeCompare(b.domain));
}

export function buildParentInsights(input: ParentInsightsInput): ParentInsights {
  const asOfMs = Date.parse(input.asOf);
  if (!Number.isFinite(asOfMs)) throw new Error("Parent insights asOf must be a valid timestamp");
  const windowWeeks = input.windowWeeks ?? DEFAULT_WINDOW_WEEKS;
  if (!Number.isInteger(windowWeeks) || windowWeeks < 1) {
    throw new Error("Parent insights windowWeeks must be a positive integer");
  }
  const windowStartMs = asOfMs - windowWeeks * WEEK_MS;

  // Oldest to newest weekly buckets, each computed by the exact same
  // function Parent Dashboard's 1-week view already uses.
  const weeks: WeeklyBucket[] = [];
  for (let i = windowWeeks - 1; i >= 0; i--) {
    const to = asOfMs - i * WEEK_MS;
    const from = to - WEEK_MS;
    weeks.push({
      from: new Date(from).toISOString(),
      to: new Date(to).toISOString(),
      activity: weeklyActivity(input.history, to, from),
    });
  }

  const bandMovements = bandMovementsInWindow(input.history, input.model, windowStartMs, asOfMs);

  // Confusion Detection already decides what counts as resolved — this
  // only picks the wording, never the state.
  const resolvedPatterns: ResolvedPattern[] = input.model.signals.recentlyResolvedConfusions
    .map((signal) => ({
      domain: signal.domain,
      skillIds: signal.skillIds,
      message: resolvedPatternMessage(signal.skillIds),
    }))
    .sort((a, b) => a.skillIds[0].localeCompare(b.skillIds[0]));

  const windowActivity = weeklyActivity(input.history, asOfMs, windowStartMs);
  const totalDays = windowWeeks * 7;
  const dayRatio = windowActivity.dayCount / totalDays;
  const consistency: ConsistencyLevel =
    windowActivity.attemptCount === 0
      ? "just_starting"
      : dayRatio >= 0.6
        ? "very_consistent"
        : dayRatio >= 0.3
          ? "mostly_consistent"
          : "on_and_off";

  return {
    studentId: input.model.studentId,
    generatedAt: input.asOf,
    windowWeeks,
    weeks,
    bandMovements,
    resolvedPatterns,
    consistency,
    consistencyLabel: CONSISTENCY_LABEL[consistency],
    isEmpty: windowActivity.attemptCount === 0,
  };
}
