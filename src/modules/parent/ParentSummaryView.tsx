// Presentation for the parent dashboard. Renders a ParentSummary and nothing
// else — no loading, no fetching, no derivation. Kept out of the route so the
// copy and tone rules can be asserted directly in tests.

import type { ReactNode } from "react";
import { BookOpen, CalendarDays, Clock, Heart, Sparkles, TrendingUp } from "lucide-react";
import { EduAvatar } from "../../components/EduAvatar";
import type { ParentSummary, ParentTrend } from "./summary";

const TREND_TONE: Record<ParentTrend, string> = {
  improving: "text-primary",
  steady: "text-foreground",
  needs_practice: "text-foreground",
  too_early: "text-muted-foreground",
};

export function ParentSummaryView({
  summary,
  childName,
}: {
  summary: ParentSummary;
  childName: string;
}) {
  const { activity, standings, struggles } = summary;

  return (
    <>
      <section className="glass floating relative overflow-hidden rounded-[32px] p-6 sm:p-8">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <EduAvatar expression={summary.eduExpression} size="lg" />
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wide text-primary">This week</p>
            <h1 className="mt-1 text-2xl font-bold leading-tight text-foreground sm:text-3xl">
              How {childName} is doing
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {activity.attemptCount > 0
                ? `A little every week adds up. Here's what ${childName} has been working on.`
                : `No practice yet this week — whenever ${childName} is ready, Edurance will pick up right where they left off.`}
            </p>
          </div>
        </div>
      </section>

      <section className="glass rounded-3xl p-5 sm:p-6" aria-labelledby="week-heading">
        <header className="mb-4 flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 id="week-heading" className="text-base font-bold text-foreground">
            This week&rsquo;s practice
          </h2>
        </header>
        <dl className="grid grid-cols-3 gap-3">
          <Stat label={activity.sessionCount === 1 ? "session" : "sessions"}>
            {activity.sessionCount}
          </Stat>
          <Stat label={activity.dayCount === 1 ? "day" : "days"}>{activity.dayCount}</Stat>
          <Stat label="minutes" icon={<Clock className="h-3 w-3" aria-hidden="true" />}>
            {/* A sitting of one attempt has no measurable span, so "0" would
                read as broken next to a session that really happened. */}
            {activity.minutesPractised === 0 && activity.sessionCount > 0
              ? "<1"
              : activity.minutesPractised}
          </Stat>
        </dl>
        {activity.practised.length > 0 ? (
          <ul className="mt-4 flex flex-wrap gap-2">
            {activity.practised.map((entry) => (
              <li
                key={entry.domain}
                className="rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-bold text-foreground"
              >
                {entry.label}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">
            Nothing practised in the last seven days.
          </p>
        )}
      </section>

      {standings.length > 0 && (
        <section className="glass rounded-3xl p-5 sm:p-6" aria-labelledby="standing-heading">
          <header className="mb-4 flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 id="standing-heading" className="text-base font-bold text-foreground">
              Where {childName} is right now
            </h2>
          </header>
          <ul className="flex flex-col gap-3">
            {standings.map((standing) => (
              <li
                key={standing.domain}
                className="flex flex-col gap-1 rounded-2xl border border-primary/15 bg-white/40 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-bold text-foreground">{standing.label}</p>
                  <p className="text-sm text-muted-foreground">{standing.bandLabel}</p>
                </div>
                <p
                  className={`flex items-center gap-1.5 text-xs font-bold ${TREND_TONE[standing.trend]}`}
                >
                  <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                  {standing.trendLabel}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {struggles.length > 0 && (
        <section className="glass rounded-3xl p-5 sm:p-6" aria-labelledby="support-heading">
          <header className="mb-4 flex items-center gap-2">
            <Heart className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 id="support-heading" className="text-base font-bold text-foreground">
              What Edurance is helping with
            </h2>
          </header>
          <ul className="flex flex-col gap-3">
            {struggles.map((flag) => (
              <li
                key={flag.skillIds.join("-")}
                className="rounded-2xl border border-primary/20 bg-primary/5 p-4 text-sm leading-relaxed text-foreground"
              >
                {flag.message}
              </li>
            ))}
          </ul>
        </section>
      )}

      {summary.isEmpty && (
        <section className="glass rounded-3xl p-5 text-sm text-muted-foreground sm:p-6">
          <Sparkles className="mb-2 h-4 w-4 text-primary" aria-hidden="true" />
          As soon as {childName} starts practising, this page will fill in on its own.
        </section>
      )}
    </>
  );
}

function Stat({ children, label, icon }: { children: ReactNode; label: string; icon?: ReactNode }) {
  // Source order is dt then dd, as a description list requires, so assistive
  // technology reads "sessions, 1" once. flex-col-reverse puts the value above
  // the label visually without duplicating either into an sr-only copy.
  return (
    <div className="flex flex-col-reverse rounded-2xl border border-primary/15 bg-white/40 p-3 text-center">
      <dt className="mt-0.5 flex items-center justify-center gap-1 text-xs font-semibold text-muted-foreground">
        {icon}
        {label}
      </dt>
      <dd className="text-2xl font-bold text-foreground">{children}</dd>
    </div>
  );
}
