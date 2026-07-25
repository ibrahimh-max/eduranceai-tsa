import { createFileRoute, Link } from "@tanstack/react-router";
import { Search, Map, TrendingUp, ArrowRight, CheckCircle2 } from "lucide-react";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/welcome")({
  head: () => ({
    meta: [
      { title: "Edurance — Diagnose. Learn. Improve." },
      {
        name: "description",
        content:
          "Edurance helps parents diagnose learning gaps and guide their child through personalized remediation.",
      },
    ],
  }),
  component: Welcome,
});

const HOOKS = [
  "Your child's marks are dropping. Is it the topic — or something taught two years ago that never quite stuck?",
  "Find the exact concept holding your child back — before this year's exams do it for you.",
  "We don't just tell you the score. We tell you why — and exactly what to fix first.",
  "In 15 minutes, know precisely where your child stands — and what's actually holding them back.",
];

const STEPS = [
  {
    icon: Search,
    title: "Diagnose",
    body: "A 15-minute test that doesn't just check this year's syllabus — it finds gaps from grades ago that are quietly holding your child back now.",
  },
  {
    icon: Map,
    title: "Learn",
    body: "A personalised roadmap built on what the diagnostic actually found. No generic playlists — every concept is there because your child's data said so.",
  },
  {
    icon: TrendingUp,
    title: "Improve",
    body: "Retested, tracked, and reported back to you in plain language. You'll see exactly what changed and why.",
  },
];

const PROOF_POINTS = [
  "Built for CBSE & SSC, Grades 6–10",
  "Diagnoses concepts, not just subjects",
  "Free diagnostic — no card required",
  "Report you can actually understand",
];

function Welcome() {
  const [hookIndex, setHookIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setHookIndex((i) => (i + 1) % HOOKS.length);
    }, 4800);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen overflow-x-hidden">
      {/* NAV */}
      <header className="sticky top-0 z-30 border-b border-black/5 bg-white/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5 sm:px-6">
          <Link to="/welcome" className="flex items-center gap-2.5">
            <div
              className="grid h-9 w-9 place-items-center rounded-2xl text-sm font-extrabold text-primary-foreground shadow-sm"
              style={{ background: "var(--gradient-mint)" }}
            >
              E
            </div>
            <span className="font-display text-[17px] font-extrabold tracking-tight text-foreground">
              Edurance
            </span>
          </Link>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <Link
              to="/login"
              className="hidden text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground sm:inline-block"
            >
              Login
            </Link>
            <Link
              to="/signup"
              className="inline-flex items-center justify-center rounded-full px-5 py-2.5 font-display text-sm font-bold text-primary-foreground shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0"
              style={{ background: "var(--gradient-button)" }}
            >
              Start free diagnostic
            </Link>
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className="relative px-5 pb-16 pt-14 sm:px-6 sm:pb-24 sm:pt-20">
        {/* soft background glow */}
        <div
          className="pointer-events-none absolute inset-0 -z-10 opacity-60"
          style={{
            background:
              "radial-gradient(ellipse 80% 50% at 50% -20%, color-mix(in oklab, var(--mint) 18%, transparent), transparent)",
          }}
        />

        <div className="mx-auto max-w-3xl text-center">
          <div className="animate-fade-up inline-flex items-center gap-1.5 rounded-full border border-black/5 bg-white/70 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-primary shadow-sm backdrop-blur-sm">
            Diagnose · Learn · Improve
          </div>

          <h1 className="animate-fade-up mt-7 font-display text-[2.4rem] font-extrabold leading-[1.12] tracking-tight text-foreground sm:text-6xl sm:leading-[1.08]">
            Most report cards
            <br />
            can&apos;t tell you this.
          </h1>

          <div className="mx-auto mt-6 min-h-[72px] max-w-xl px-1">
            <p
              key={hookIndex}
              className="animate-fade-in text-[17px] font-medium leading-relaxed text-muted-foreground sm:text-xl"
            >
              {HOOKS[hookIndex]}
            </p>
          </div>

          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              to="/signup"
              className="group inline-flex w-full items-center justify-center gap-2 rounded-2xl px-7 py-3.5 font-display text-[15px] font-bold text-primary-foreground shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0 sm:w-auto"
              style={{ background: "var(--gradient-button)" }}
            >
              Start my child&apos;s free diagnostic
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>

            <Link
              to="/login"
              className="inline-flex w-full items-center justify-center rounded-2xl border border-black/10 bg-white/80 px-7 py-3.5 font-display text-[15px] font-bold text-foreground shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md active:translate-y-0 sm:w-auto"
            >
              Login
            </Link>
          </div>

          <p className="mt-4 text-[13px] font-medium text-muted-foreground">
            Takes 15 minutes · No credit card · Just answers
          </p>
        </div>

        {/* proof strip */}
        <div className="mx-auto mt-14 flex max-w-4xl flex-wrap items-center justify-center gap-x-7 gap-y-3 sm:mt-16">
          {PROOF_POINTS.map((point) => (
            <div
              key={point}
              className="flex items-center gap-2 text-[13px] font-semibold text-muted-foreground"
            >
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-primary"
                strokeWidth={2.5}
              />
              {point}
            </div>
          ))}
        </div>
      </section>

      {/* PROBLEM SECTION */}
      <section className="px-5 py-12 sm:px-6 sm:py-16">
        <div className="glass mx-auto max-w-4xl rounded-[28px] border border-white/60 p-8 text-center shadow-sm sm:rounded-[32px] sm:p-12">
          <h2 className="font-display text-[1.65rem] font-extrabold leading-snug tracking-tight text-foreground sm:text-3xl">
            &quot;Good, but not urgent&quot; isn&apos;t a school problem.
            <br className="hidden sm:block" />
            It&apos;s a visibility problem.
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-[15px] leading-relaxed text-muted-foreground sm:text-base">
            A child struggling in Grade 8 Maths usually isn&apos;t struggling with
            Grade 8 Maths. The real gap is often two grades back — never
            caught, never fixed, quietly compounding every year since. Edurance
            finds that gap first, then builds the plan around it.
          </p>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="px-5 py-14 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-5xl">
          <div className="text-center">
            <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
              How it works
            </p>
            <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              Three steps. One clear picture.
            </h2>
          </div>

          <div className="mt-11 grid gap-5 sm:mt-12 sm:grid-cols-3 sm:gap-6">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.title}
                  className="group rounded-[24px] border border-black/5 bg-white/70 p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-md sm:rounded-[28px] sm:p-7"
                  style={{
                    animationDelay: `${index * 80}ms`,
                  }}
                >
                  <div
                    className="grid h-11 w-11 place-items-center rounded-2xl text-primary-foreground shadow-sm transition-transform duration-300 group-hover:scale-105"
                    style={{ background: "var(--gradient-mint)" }}
                  >
                    <Icon className="h-5 w-5" strokeWidth={2.25} />
                  </div>
                  <h3 className="mt-5 font-display text-lg font-extrabold tracking-tight text-foreground">
                    {step.title}
                  </h3>
                  <p className="mt-2.5 text-[14px] leading-relaxed text-muted-foreground">
                    {step.body}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="px-5 pb-20 pt-2 sm:px-6 sm:pb-28">
        <div
          className="mx-auto max-w-3xl rounded-[28px] p-9 text-center shadow-xl sm:rounded-[32px] sm:p-12"
          style={{ background: "var(--gradient-mint)" }}
        >
          <h2 className="font-display text-[1.7rem] font-extrabold tracking-tight text-primary-foreground sm:text-3xl">
            Know exactly where your child stands.
          </h2>
          <p className="mx-auto mt-3.5 max-w-xl text-[14px] leading-relaxed text-primary-foreground/90 sm:text-base">
            Free diagnostic, plain-language report, a roadmap that actually
            explains itself. Fifteen minutes to a clearer picture than a full
            term of report cards.
          </p>
          <Link
            to="/signup"
            className="group mt-7 inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-7 py-3.5 font-display text-[15px] font-bold text-foreground shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0"
          >
            Start free diagnostic
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-black/5 px-5 py-7 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3.5 sm:flex-row">
          <div className="flex items-center gap-2">
            <div
              className="grid h-7 w-7 place-items-center rounded-xl text-xs font-extrabold text-primary-foreground"
              style={{ background: "var(--gradient-mint)" }}
            >
              E
            </div>
            <span className="font-display text-sm font-bold text-foreground">
              Edurance
            </span>
          </div>
          <p className="text-center text-[12px] text-muted-foreground sm:text-left">
            Learn · Play · Grow — built for CBSE & SSC, Grades 6–10
          </p>
        </div>
      </footer>
    </div>
  );
}