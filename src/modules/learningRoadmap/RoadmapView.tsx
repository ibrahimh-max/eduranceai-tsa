// Presentation for the Personalized Learning Roadmap. Renders a
// LearningRoadmap and nothing else — no loading, no fetching, no
// derivation. Kept out of the route so the copy and tone rules can be
// asserted directly in tests, same split as ParentSummaryView.tsx.

import { ArrowRight, Heart, ListChecks, Sparkles } from "lucide-react";
import { EduAvatar } from "../../components/EduAvatar";
import type { LearningRoadmap } from "./nextSteps";

const DOMAIN_LABEL: Record<string, string> = {
  reading: "Reading",
  writing: "Writing",
  math: "Maths",
};

export function RoadmapView({
  roadmap,
  childName,
}: {
  roadmap: LearningRoadmap;
  childName: string;
}) {
  const { recommendations } = roadmap;

  return (
    <>
      <section className="glass floating relative overflow-hidden rounded-[32px] p-6 sm:p-8">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <EduAvatar expression={roadmap.eduExpression} size="lg" />
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wide text-primary">
              What&rsquo;s next
            </p>
            <h1 className="mt-1 text-2xl font-bold leading-tight text-foreground sm:text-3xl">
              {childName}&rsquo;s learning plan
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {recommendations.length > 0
                ? `A few things worth practising next — chosen for ${childName} right now, not a fixed list.`
                : `As soon as ${childName} starts practising, a plan will appear here.`}
            </p>
          </div>
        </div>
      </section>

      {recommendations.length > 0 && (
        <section className="flex flex-col gap-4" aria-labelledby="next-heading">
          <h2 id="next-heading" className="sr-only">
            Recommended next activities
          </h2>
          {recommendations.map((item, index) => (
            <article
              key={item.activityId}
              className="glass rounded-3xl p-5 sm:p-6"
              aria-label={`Recommendation ${index + 1} of ${recommendations.length}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wide text-primary">
                    {DOMAIN_LABEL[item.domain] ?? item.domain}
                  </p>
                  <h3 className="mt-1 text-lg font-bold text-foreground">{item.skillName}</h3>
                </div>
                <span className="rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-bold text-foreground">
                  #{index + 1}
                </span>
              </div>

              <p className="mt-3 flex items-start gap-2 text-sm leading-relaxed text-foreground">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                {item.reasonLabel}
              </p>

              {item.pathSoFar.length > 0 && (
                <div className="mt-4 flex items-center gap-2 overflow-x-auto rounded-2xl border border-primary/15 bg-white/40 px-3 py-2.5">
                  <ListChecks className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <ol className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                    {item.pathSoFar.map((step, i) => (
                      <li
                        key={`${item.activityId}-${step}-${i}`}
                        className="flex shrink-0 items-center gap-1.5"
                      >
                        <span className="rounded-full bg-white/70 px-2 py-0.5">{step}</span>
                        <ArrowRight
                          className="h-3 w-3 text-muted-foreground/60"
                          aria-hidden="true"
                        />
                      </li>
                    ))}
                    <li className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 font-bold text-foreground">
                      {item.skillName}
                    </li>
                  </ol>
                </div>
              )}

              {item.struggle && (
                <p className="mt-4 flex items-start gap-2 rounded-2xl border border-primary/20 bg-primary/5 p-3 text-sm leading-relaxed text-foreground">
                  <Heart className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  {item.struggle.message}
                </p>
              )}
            </article>
          ))}
        </section>
      )}

      {roadmap.isEmpty && (
        <section className="glass rounded-3xl p-5 text-sm text-muted-foreground sm:p-6">
          <Sparkles className="mb-2 h-4 w-4 text-primary" aria-hidden="true" />
          As soon as {childName} starts practising, this page will fill in on its own.
        </section>
      )}
    </>
  );
}
