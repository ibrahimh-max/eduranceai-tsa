// The Dashboard's presentation. It renders a DashboardPlan and decides
// nothing itself — every word and destination comes from modules/dashboard/
// plan.ts, so the stage rules stay in one tested place.
//
// Hierarchy, top to bottom: who you are and where you are → the one thing to
// do next → the learning worlds (when they suit the stage) → real progress →
// secondary tools. Secondary tools are deliberately quieter than the primary
// action: this page is a learning home, not a sitemap.

import { Link } from "@tanstack/react-router";
import { ArrowRight, ChevronRight, PartyPopper } from "lucide-react";
import { BookOpen, Calculator, PenLine } from "lucide-react";
import type { ComponentType } from "react";
import { eduArtworkSrc } from "@/components/eduArtwork";
import type { DashboardPlan, SubjectId, SubjectWorld } from "./plan";

const SUBJECT_ICON: Record<
  SubjectId,
  ComponentType<{ className?: string; strokeWidth?: number }>
> = {
  reading: BookOpen,
  writing: PenLine,
  numbers: Calculator,
};

/** Each world foreshadows its learner scene with a distinct accent, while
 *  sharing one structure so the three read as a set. */
const SUBJECT_ACCENT: Record<SubjectId, { tint: string; ink: string }> = {
  reading: { tint: "rgb(22 162 134 / 0.10)", ink: "var(--brand-primary-on-light)" },
  writing: { tint: "rgb(217 119 6 / 0.10)", ink: "#9a5b06" },
  numbers: { tint: "rgb(37 99 235 / 0.10)", ink: "#1d4ed8" },
};

/** Edu, presented on a plate that matches his artwork's own backdrop so he
 *  reads as part of the page rather than a pasted square. */
function EduMedallion({ expression }: { expression: DashboardPlan["eduExpression"] }) {
  return (
    <div
      className="app-edu-plate h-20 w-20 shrink-0 sm:h-24 sm:w-24 short:h-14 short:w-14"
      aria-hidden="true"
    >
      <img src={eduArtworkSrc(expression)} alt="" loading="lazy" decoding="async" />
    </div>
  );
}

function Hero({ plan }: { plan: DashboardPlan }) {
  return (
    <section className="app-panel relative overflow-hidden p-5 sm:p-7 short:p-4">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full"
        style={{ background: "radial-gradient(circle, rgb(22 162 134 / 0.10), transparent 70%)" }}
      />
      <div className="relative flex items-start gap-4 sm:gap-5">
        <EduMedallion expression={plan.eduExpression} />
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center rounded-full bg-[color:var(--app-panel-muted)] px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[color:var(--app-ink-soft)] short:hidden">
            {plan.contextLabel}
          </span>
          {/* Short (landscape) screens keep the greeting to one line so the
              primary action still clears the tab bar. The truncation is
              visual only: the full name stays in the heading's text. */}
          <h1 className="mt-2 font-display text-2xl font-extrabold leading-tight tracking-[-0.02em] sm:text-3xl lg:text-4xl short:mt-0 short:truncate short:text-2xl">
            {plan.greeting}
          </h1>
          <p className="mt-1.5 max-w-prose text-sm text-[color:var(--app-ink-soft)] sm:text-base short:hidden">
            {plan.supportLine}
          </p>
        </div>
      </div>
    </section>
  );
}

/** The single dominant recommendation. Dark brand surface so nothing else on
 *  the page competes with it. */
function PrimaryAction({ plan }: { plan: DashboardPlan }) {
  const { primary } = plan;
  return (
    <section
      aria-labelledby="dash-primary"
      className="app-panel app-panel--brand p-5 sm:p-7 short:p-4"
    >
      <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-[color:var(--brand-primary)]">
        {primary.eyebrow}
      </div>
      <h2
        id="dash-primary"
        className="mt-1.5 font-display text-xl font-extrabold leading-tight text-white sm:text-2xl"
      >
        {primary.title}
      </h2>
      <p className="mt-1.5 text-sm text-white/65">{primary.detail}</p>
      <Link
        to={primary.to}
        className="mt-4 short:mt-3 inline-flex min-h-12 items-center gap-2 rounded-[var(--brand-radius-control)] bg-[color:var(--brand-primary)] px-5 py-3 font-display text-sm font-bold text-[color:var(--brand-on-primary)] shadow-[var(--brand-shadow-control)] transition-transform duration-[var(--brand-motion-control)] hover:-translate-y-0.5"
      >
        {primary.cta}
        <ArrowRight className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" />
      </Link>
    </section>
  );
}

function WorldCard({ world }: { world: SubjectWorld }) {
  const Icon = SUBJECT_ICON[world.id];
  const accent = SUBJECT_ACCENT[world.id];
  return (
    <Link
      to={world.to}
      className="app-panel group flex min-h-11 flex-col gap-3 p-4 transition-transform duration-[var(--brand-motion-control)] hover:-translate-y-0.5 sm:p-5"
    >
      <span
        aria-hidden="true"
        className="grid h-11 w-11 place-items-center rounded-[var(--brand-radius-control)]"
        style={{ background: accent.tint, color: accent.ink }}
      >
        <Icon className="h-5 w-5" strokeWidth={2.3} />
      </span>
      <span className="min-w-0">
        <span className="block font-display text-base font-bold">{world.name}</span>
        <span className="mt-0.5 block truncate text-xs text-[color:var(--app-ink-soft)]">
          {world.status}
        </span>
      </span>
      <span
        className="mt-auto inline-flex items-center gap-1 text-sm font-bold"
        style={{ color: accent.ink }}
      >
        {world.cta}
        <ChevronRight
          className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
          strokeWidth={2.4}
          aria-hidden="true"
        />
      </span>
    </Link>
  );
}

function Worlds({ plan }: { plan: DashboardPlan }) {
  if (plan.worlds.length === 0 || !plan.worldsHeading) return null;
  // One column per world from `sm` up, so three worlds never leave one
  // orphaned on a second row and two never leave an empty third slot.
  const columns = plan.worlds.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2";
  return (
    <section aria-labelledby="dash-worlds">
      {/* The visible eyebrow IS the heading — a separate visually-hidden h2
          would make screen readers announce the same words twice. */}
      <h2
        id="dash-worlds"
        className="text-[11px] font-bold uppercase tracking-[0.18em] text-[color:var(--brand-primary-on-light)]"
      >
        {plan.worldsHeading}
      </h2>
      {plan.worldsNote && (
        <p className="mt-1.5 max-w-prose text-xs text-[color:var(--app-ink-soft)]">
          {plan.worldsNote}
        </p>
      )}
      <div className={`mt-3 grid gap-3 ${columns}`}>
        {plan.worlds.map((world) => (
          <WorldCard key={world.id} world={world} />
        ))}
      </div>
    </section>
  );
}

/** Today's plan: a short numbered list of the day's activities, each opening
 *  the scene it happens in. */
function TodayPlan({ plan }: { plan: DashboardPlan }) {
  if (!plan.todayPlan || plan.todayPlan.length === 0) return null;
  const minutes = plan.todayPlan.reduce((n, a) => n + a.minutes, 0);
  return (
    <section aria-labelledby="dash-today">
      <h2
        id="dash-today"
        className="text-[11px] font-bold uppercase tracking-[0.18em] text-[color:var(--brand-primary-on-light)]"
      >
        Today's plan
      </h2>
      <p className="mt-1.5 text-xs text-[color:var(--app-ink-soft)]">
        {plan.todayPlan.length} short activities, about {minutes} minutes
      </p>
      <ol className="mt-3 flex flex-col divide-y divide-[color:var(--app-line)] overflow-hidden rounded-[var(--brand-radius-card)] border border-[color:var(--app-line)] bg-white">
        {plan.todayPlan.map((activity, i) => {
          const body = (
            <>
              <span
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[color:var(--app-panel-muted)] text-xs font-bold tabular-nums"
                aria-hidden="true"
              >
                {activity.to ? i + 1 : <PartyPopper className="h-4 w-4" strokeWidth={2.4} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{activity.title}</span>
                <span className="block text-xs text-[color:var(--app-ink-soft)]">
                  {activity.detail}
                </span>
              </span>
            </>
          );
          return (
            <li key={`${activity.kind}-${i}`} data-day-activity={activity.kind}>
              {activity.to ? (
                <Link
                  to={activity.to}
                  className="flex min-h-12 items-center gap-3 px-4 py-3 transition-colors hover:bg-[color:var(--app-panel-muted)]"
                >
                  {body}
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-[color:var(--app-ink-soft)]"
                    strokeWidth={2.4}
                    aria-hidden="true"
                  />
                </Link>
              ) : (
                <div className="flex min-h-12 items-center gap-3 px-4 py-3">{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Progress({ plan }: { plan: DashboardPlan }) {
  const { progress } = plan;
  return (
    <section aria-labelledby="dash-progress" className="app-panel app-panel--quiet p-5">
      <h2 id="dash-progress" className="font-display text-sm font-bold">
        {progress.heading}
      </h2>
      {progress.stats.length > 0 ? (
        <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-3">
          {progress.stats.map((stat) => (
            <div key={stat.label}>
              <dt className="text-xs font-medium text-[color:var(--app-ink-soft)]">{stat.label}</dt>
              <dd className="mt-0.5 font-display text-lg font-extrabold tabular-nums">
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-2 max-w-prose text-sm text-[color:var(--app-ink-soft)]">
          {progress.emptyMessage}
        </p>
      )}
    </section>
  );
}

function Secondary({ plan }: { plan: DashboardPlan }) {
  if (plan.secondary.length === 0) return null;
  return (
    <section aria-labelledby="dash-secondary">
      <h2
        id="dash-secondary"
        className="px-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[color:var(--app-ink-soft)]"
      >
        {plan.secondaryHeading}
      </h2>
      <ul className="mt-2 flex flex-col divide-y divide-[color:var(--app-line)] overflow-hidden rounded-[var(--brand-radius-card)] border border-[color:var(--app-line)] bg-white">
        {plan.secondary.map((link) => (
          <li key={`${link.to}-${link.label}`}>
            <Link
              to={link.to}
              className="flex min-h-12 items-center gap-3 px-4 py-3 transition-colors hover:bg-[color:var(--app-panel-muted)]"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{link.label}</span>
                <span className="block truncate text-xs text-[color:var(--app-ink-soft)]">
                  {link.description}
                </span>
              </span>
              <ChevronRight
                className="h-4 w-4 shrink-0 text-[color:var(--app-ink-soft)]"
                strokeWidth={2.4}
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DashboardView({ plan }: { plan: DashboardPlan }) {
  return (
    <div className="flex flex-col gap-6 short:gap-3">
      <Hero plan={plan} />
      <PrimaryAction plan={plan} />
      <TodayPlan plan={plan} />
      <Worlds plan={plan} />
      <Progress plan={plan} />
      <Secondary plan={plan} />
    </div>
  );
}
