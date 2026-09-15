// Presentation for the Learning Analytics & Insight System. Renders a
// ParentInsights and nothing else — no fetching, no derivation. Same split
// as ParentSummaryView.tsx, and meant to be rendered directly below it on
// the same /parent screen — this is "one level deeper" on Parent Dashboard,
// not a separate analytics page. No charting library: weeks are shown as
// plain proportional bars built from divs, same visual language the rest
// of the app already uses for progress bars.

import { CalendarRange, Heart, TrendingUp } from "lucide-react";
import type { ParentInsights } from "./insights";

export function ParentInsightsView({
  insights,
  childName,
}: {
  insights: ParentInsights;
  childName: string;
}) {
  if (insights.isEmpty) return null;

  const maxAttempts = Math.max(1, ...insights.weeks.map((week) => week.activity.attemptCount));

  return (
    <>
      <section className="glass rounded-3xl p-5 sm:p-6" aria-labelledby="trend-heading">
        <header className="mb-4 flex items-center gap-2">
          <CalendarRange className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 id="trend-heading" className="text-base font-bold text-foreground">
            The last {insights.windowWeeks} weeks
          </h2>
        </header>
        <ul className="flex flex-col gap-2.5">
          {insights.weeks.map((week, index) => (
            <li key={week.from} className="flex items-center gap-3">
              <span className="w-16 shrink-0 text-xs font-semibold text-muted-foreground">
                {index === insights.weeks.length - 1
                  ? "This week"
                  : `${insights.weeks.length - index} wks ago`}
              </span>
              <div className="h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-white/50">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.round((week.activity.attemptCount / maxAttempts) * 100)}%`,
                    background: "var(--gradient-button)",
                  }}
                />
              </div>
              <span className="w-24 shrink-0 text-right text-xs font-semibold text-muted-foreground">
                {week.activity.attemptCount === 0
                  ? "No practice"
                  : `${week.activity.sessionCount} ${week.activity.sessionCount === 1 ? "session" : "sessions"}`}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm font-semibold text-foreground">{insights.consistencyLabel}</p>
      </section>

      {insights.bandMovements.length > 0 && (
        <section className="glass rounded-3xl p-5 sm:p-6" aria-labelledby="movement-heading">
          <header className="mb-4 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 id="movement-heading" className="text-base font-bold text-foreground">
              How things have moved
            </h2>
          </header>
          <ul className="flex flex-col gap-3">
            {insights.bandMovements.map((movement) => (
              <li
                key={movement.domain}
                className="rounded-2xl border border-primary/15 bg-white/40 p-4 text-sm leading-relaxed text-foreground"
              >
                <p className="text-sm font-bold text-foreground">{movement.domainLabel}</p>
                {movement.improved.length > 0 && (
                  <p className="mt-1 text-muted-foreground">
                    Moved up a level: {movement.improved.join(", ")}
                  </p>
                )}
                {movement.declined.length > 0 && (
                  <p className="mt-1 text-muted-foreground">
                    Could use a bit more practice now: {movement.declined.join(", ")}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {insights.resolvedPatterns.length > 0 && (
        <section className="glass rounded-3xl p-5 sm:p-6" aria-labelledby="resolved-heading">
          <header className="mb-4 flex items-center gap-2">
            <Heart className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 id="resolved-heading" className="text-base font-bold text-foreground">
              Progress worth celebrating
            </h2>
          </header>
          <ul className="flex flex-col gap-3">
            {insights.resolvedPatterns.map((pattern) => (
              <li
                key={pattern.skillIds.join("-")}
                className="rounded-2xl border border-primary/20 bg-primary/5 p-4 text-sm leading-relaxed text-foreground"
              >
                {childName} {pattern.message.charAt(0).toLowerCase() + pattern.message.slice(1)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
