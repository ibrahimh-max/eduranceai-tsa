// Parent-facing projection of the canonical learning systems.
//
// ARCHITECTURAL CONTRACT — this module is a PURE CONSUMER. It performs no
// mastery calculation, no scoring, no confusion detection and no review
// scheduling of its own. Everything it returns is a translation of values
// already produced by:
//
//   - Child Mastery Model      (modules/mastery/model.ts)      -> domains[], skills[]
//   - Student Learning History (modules/mastery/learningHistory.ts) -> entries
//   - Confusion Detection      (modules/adaptive/confusion.ts)  -> signals.activeConfusions
//   - Spaced Repetition/decay  (modules/review/scheduler.ts)    -> reviews[]
//
// If a change here ever needs a mastery formula, the wrong layer is being
// consumed — extend the canonical module instead.
//
// The only numbers this file interprets are the parent-facing *bands* below,
// which are a presentation vocabulary requested for this screen. They are
// deliberately NOT the canonical MasteryStatus tiers (emerging/developing/
// strong/mastered) — parents never see internal tier names, and the two
// vocabularies are allowed to disagree because they answer different
// questions. No canonical decision is ever made from a band.

import type { ChildMasteryModel, DomainMasteryView } from "../mastery/types";
import type { LearningHistoryEntry } from "../mastery/learningHistory";
import type { AdaptiveSkillReview } from "../review/adaptive";
import type { CanonicalSkillId, ConfusionSignal, LearningDomain } from "../adaptive/types";
import type { EduExpression } from "../../components/EduAvatar";
import { expressionForStanding, type StandingLevel } from "../eduTutor";

/** Wall-clock gap that separates one sitting from the next. */
export const SESSION_GAP_MS = 30 * 60 * 1000;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export type MasteryBand = "confident" | "getting_there" | "still_learning" | "not_started";
export type ParentTrend = "improving" | "steady" | "needs_practice" | "too_early";

/** The exact parent-facing wording. Feature 2's teacher export reuses these
 *  same labels rather than restating them — one vocabulary, one place. */
export const MASTERY_BAND_LABEL: Record<MasteryBand, string> = {
  confident: "Confident with this",
  getting_there: "Getting there",
  still_learning: "Still learning this",
  not_started: "Not started yet",
};

export const TREND_LABEL: Record<ParentTrend, string> = {
  improving: "Improving",
  steady: "Steady",
  needs_practice: "Needs a bit more practice",
  too_early: "Just getting started",
};

/** Exported for modules/parent/insights.ts (Learning Analytics & Insight
 *  System) — the same domain vocabulary, never a second copy. */
export const DOMAIN_LABEL: Record<LearningDomain, string> = {
  reading: "Reading",
  writing: "Writing",
  math: "Maths",
};

/** Presentation bands for this screen only — see the contract note above. */
export function masteryBandFor(masteryScore: number | null): MasteryBand {
  if (masteryScore === null) return "not_started";
  if (masteryScore >= 80) return "confident";
  if (masteryScore >= 40) return "getting_there";
  return "still_learning";
}

/** Last path segment of a canonical skill id, which is the letter/word a
 *  parent actually recognises ("reading.letter.lowercase.b" -> "b"). */
export function skillDisplayName(skillId: CanonicalSkillId): string {
  const segments = String(skillId).split(".");
  return segments[segments.length - 1] || String(skillId);
}

export interface WeeklyActivity {
  /** Inclusive lower bound of the reported window. */
  from: string;
  to: string;
  /** Distinct sittings, separated by SESSION_GAP_MS of inactivity. */
  sessionCount: number;
  /** Calendar days (UTC) on which anything was practised. */
  dayCount: number;
  /** Summed span of each sitting, rounded to whole minutes. */
  minutesPractised: number;
  /** Every attempt in the window, including neutral/technical ones. */
  attemptCount: number;
  /** Attempts that produced usable evidence. */
  measuredAttemptCount: number;
  practised: { domain: LearningDomain; label: string; attemptCount: number }[];
}

export interface DomainStanding {
  domain: LearningDomain;
  label: string;
  band: MasteryBand;
  bandLabel: string;
  trend: ParentTrend;
  trendLabel: string;
  /** Distinct skills with enough evidence to be reported on. */
  assessedSkillCount: number;
}

export interface StruggleFlag {
  domain: LearningDomain;
  skillIds: readonly [CanonicalSkillId, CanonicalSkillId];
  state: ConfusionSignal["state"];
  /** Warm, non-alarming sentence shown to the parent verbatim. */
  message: string;
}

export interface ParentSummary {
  studentId: string;
  generatedAt: string;
  activity: WeeklyActivity;
  standings: DomainStanding[];
  struggles: StruggleFlag[];
  eduExpression: EduExpression;
  /** True when there is simply nothing to report on yet. */
  isEmpty: boolean;
}

export interface ParentSummaryInput {
  model: ChildMasteryModel;
  history: readonly LearningHistoryEntry[];
  /** Explicit clock keeps the projection reproducible, as elsewhere. */
  asOf: string;
}

/** What the printable teacher summary contains. A narrowing of ParentSummary,
 *  never a second derivation — the labels and numbers are the same objects the
 *  parent already saw on screen, so the two can never disagree. */
export interface TeacherExport {
  generatedAt: string;
  activity: WeeklyActivity;
  standings: DomainStanding[];
  /** Confirmed confusions only. An `emerging` signal is still provisional and
   *  has no business on a document a teacher may act on. */
  confirmedStruggles: StruggleFlag[];
}

export function teacherExportFrom(summary: ParentSummary): TeacherExport {
  return {
    generatedAt: summary.generatedAt,
    activity: summary.activity,
    standings: summary.standings,
    confirmedStruggles: summary.struggles.filter((flag) => flag.state === "confirmed"),
  };
}

/** Already window-generic (`fromMs` is an arbitrary lower bound, not
 *  hardcoded to 7 days) — exported so modules/parent/insights.ts can call it
 *  again over a 4-week window instead of reimplementing the same session/
 *  day/minute counting. */
export function weeklyActivity(
  history: readonly LearningHistoryEntry[],
  asOfMs: number,
  fromMs: number,
): WeeklyActivity {
  const inWindow = history
    .filter((entry) => {
      const at = Date.parse(entry.occurredAt);
      return Number.isFinite(at) && at >= fromMs && at <= asOfMs;
    })
    .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt));

  let sessionCount = 0;
  let spanMs = 0;
  let sessionStart = 0;
  let previous = 0;
  for (const entry of inWindow) {
    const at = Date.parse(entry.occurredAt);
    if (sessionCount === 0 || at - previous > SESSION_GAP_MS) {
      if (sessionCount > 0) spanMs += previous - sessionStart;
      sessionCount += 1;
      sessionStart = at;
    }
    previous = at;
  }
  if (sessionCount > 0) spanMs += previous - sessionStart;

  const byDomain = new Map<LearningDomain, number>();
  for (const entry of inWindow) byDomain.set(entry.domain, (byDomain.get(entry.domain) ?? 0) + 1);

  return {
    from: new Date(fromMs).toISOString(),
    to: new Date(asOfMs).toISOString(),
    sessionCount,
    dayCount: new Set(inWindow.map((entry) => entry.occurredAt.slice(0, 10))).size,
    minutesPractised: Math.round(spanMs / 60000),
    attemptCount: inWindow.length,
    measuredAttemptCount: inWindow.filter((entry) => entry.academicResult !== "neutral").length,
    practised: [...byDomain.entries()]
      .map(([domain, attemptCount]) => ({ domain, label: DOMAIN_LABEL[domain], attemptCount }))
      .sort((a, b) => b.attemptCount - a.attemptCount || a.domain.localeCompare(b.domain)),
  };
}

/** Directional signal straight from Spaced Repetition's decay view. The only
 *  judgement here is which canonical flag outranks which — no interval,
 *  retention or effective-mastery arithmetic is repeated. */
export function trendForDomain(
  reviews: readonly AdaptiveSkillReview[],
  domainOf: (skillId: CanonicalSkillId) => LearningDomain | undefined,
  domain: LearningDomain,
): ParentTrend {
  const relevant = reviews.filter((review) => domainOf(review.skillId) === domain);
  if (relevant.length === 0) return "too_early";
  const slipping = relevant.some(
    (review) =>
      review.trend === "declining" || review.state === "relearning" || review.state === "overdue",
  );
  if (slipping) return "needs_practice";
  return relevant.some((review) => review.recentlyStrengthened) ? "improving" : "steady";
}

/** Warm phrasing for a confusion the detector has already decided is real.
 *  Never "failing", never "behind" — this is framed as normal and handled. */
export function struggleMessage(signal: ConfusionSignal): string {
  const [first, second] = signal.skillIds;
  const a = skillDisplayName(first);
  const b = skillDisplayName(second);
  const frequency = signal.state === "confirmed" ? "quite often" : "sometimes";
  return (
    `Still mixing up ${a} and ${b} ${frequency} — this is common at this stage, ` +
    `and Edurance is giving extra practice on telling them apart.`
  );
}

function eduExpressionFor(standings: readonly DomainStanding[]): EduExpression {
  const levels: StandingLevel[] = [];
  if (standings.some((standing) => standing.band === "confident")) levels.push("confident");
  if (standings.some((standing) => standing.trend === "needs_practice"))
    levels.push("needs_practice");
  return expressionForStanding(levels, "happy");
}

export function buildParentSummary(input: ParentSummaryInput): ParentSummary {
  const asOfMs = Date.parse(input.asOf);
  if (!Number.isFinite(asOfMs)) throw new Error("Parent summary asOf must be a valid timestamp");
  const { model } = input;

  const domainBySkill = new Map<CanonicalSkillId, LearningDomain>(
    model.skills.map((skill) => [skill.skillId, skill.domain]),
  );
  const domainOf = (skillId: CanonicalSkillId) => domainBySkill.get(skillId);

  const activity = weeklyActivity(input.history, asOfMs, asOfMs - WEEK_MS);

  // Only domains the child is actually working in. A domain the registry
  // knows about but nobody has touched is not a parent-facing concern.
  const practisedDomains = new Set(activity.practised.map((entry) => entry.domain));
  const standings = model.domains
    .filter(
      (domain: DomainMasteryView) =>
        domain.assessedSkillCount > 0 || practisedDomains.has(domain.domain),
    )
    .map((domain): DomainStanding => {
      const band = masteryBandFor(domain.masteryScore);
      const trend = trendForDomain(model.reviews, domainOf, domain.domain);
      return {
        domain: domain.domain,
        label: DOMAIN_LABEL[domain.domain],
        band,
        bandLabel: MASTERY_BAND_LABEL[band],
        trend,
        trendLabel: TREND_LABEL[trend],
        assessedSkillCount: domain.assessedSkillCount,
      };
    })
    .sort((a, b) => a.domain.localeCompare(b.domain));

  // The detector owns the lifecycle; this only picks which of its states are
  // worth mentioning. "improving" is active but deliberately not flagged as a
  // struggle — it is already resolving.
  const struggles = model.signals.activeConfusions
    .filter((signal) => signal.state === "emerging" || signal.state === "confirmed")
    .map((signal): StruggleFlag => ({
      domain: signal.domain,
      skillIds: signal.skillIds,
      state: signal.state,
      message: struggleMessage(signal),
    }))
    .sort(
      (a, b) =>
        Number(b.state === "confirmed") - Number(a.state === "confirmed") ||
        a.skillIds[0].localeCompare(b.skillIds[0]),
    );

  return {
    studentId: model.studentId,
    generatedAt: input.asOf,
    activity,
    standings,
    struggles,
    eduExpression: eduExpressionFor(standings),
    isEmpty: activity.attemptCount === 0 && standings.length === 0,
  };
}
