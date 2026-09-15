// Presentation for the Weekly Progress & Reassessment System. Renders a
// WeeklyReview and nothing else — no fetching, no derivation. Positioned
// on /parent between the existing "this week's activity" summary and the
// longer-range Insights section (see routes/parent.tsx).

import { ArrowRight, RefreshCw, Sparkles } from "lucide-react";
import type { WeeklyReview } from "./weeklyReview";

const DOMAIN_LABEL: Record<string, string> = {
  reading: "Reading",
  writing: "Writing",
  math: "Maths",
};

export function WeeklyReviewView({ review }: { review: WeeklyReview }) {
  return (
    <section className="glass rounded-3xl p-5 sm:p-6" aria-labelledby="weekly-review-heading">
      <header className="mb-4 flex items-center gap-2">
        <RefreshCw className="h-4 w-4 text-primary" aria-hidden="true" />
        <h2 id="weekly-review-heading" className="text-base font-bold text-foreground">
          This week&rsquo;s reviews
        </h2>
      </header>

      {review.status === "nothing_due" && (
        <p className="text-sm text-muted-foreground">Nothing was due for review this week.</p>
      )}

      {review.status === "due_not_reviewed" && (
        <p className="text-sm text-muted-foreground">
          Some reviews are waiting — nothing&rsquo;s been reviewed yet this week.
        </p>
      )}

      {review.status === "reviewed" && (
        <ul className="flex flex-col gap-2.5">
          {review.outcomes.map((outcome) => {
            const isStrongest =
              review.strongestImprovement?.skillId === outcome.skillId &&
              review.strongestImprovement?.domain === outcome.domain;
            return (
              <li
                key={`${outcome.domain}-${outcome.skillId}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/15 bg-white/40 p-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wide text-primary">
                    {DOMAIN_LABEL[outcome.domain] ?? outcome.domain}
                  </p>
                  <p className="text-sm font-bold text-foreground">{outcome.skillName}</p>
                  {outcome.wentDown && (
                    <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
                      Went down this week
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-sm font-semibold tabular-nums text-muted-foreground">
                    {outcome.before}%
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/60" aria-hidden="true" />
                  <span
                    className={`text-sm font-extrabold tabular-nums ${
                      outcome.wentDown ? "text-foreground" : "text-primary"
                    }`}
                  >
                    {outcome.after}%
                  </span>
                  {isStrongest && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      Strongest Improvement
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
