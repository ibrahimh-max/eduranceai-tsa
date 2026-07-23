import { createFileRoute, Link } from "@tanstack/react-router";
import { Sparkles, Search, Map, TrendingUp, ArrowRight, CheckCircle2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useRedirectIfAuthed } from "@/modules/auth/useRedirectIfAuthed";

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
  useRedirectIfAuthed();
  const [hookIndex, setHookIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setHookIndex((i) => (i + 1) % HOOKS.length);
    }, 4200);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen">
      {/* NAV */}
      <header className="sticky top-0 z-30 border-b border-white/40 bg-white/60 backdrop-blur-lg">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2">
            <div
              className="grid h-9 w-9 place-items-center rounded-2xl text-primary-foreground shadow-md"
              style={{ background: "var(--gradient-mint)" }}
            >
              <Sparkles className="h-5 w-5" strokeWidth={2.5} />
            </div>
            <span className="font-display text-lg font-extrabold tracking-tight">
              Edurance
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="hidden text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground sm:inline"
            >
              Login
            </Link>
            <Link
              to="/signup"
              className="inline-flex items-center justify-center rounded-full px-5 py-2.5 font-display text-sm font-bold text-primary-foreground shadow-md transition-all hover:-translate-y-0.5"
              style={{ background: "var(--gradient-button)" }}
            >
              Start free diagnostic
            </Link>
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className="relative overflow-hidden px-6 pb-20 pt-16 sm:pb-28 sm:pt-24">
        <div className="mx-auto max-w-3xl text-center">
          <div className="glass mx-auto inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-wide text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            Diagnose. Learn. Improve.
          </div>

          <h1 className="mt-6 font-display text-4xl font-extrabold leading-tight tracking-tight sm:text-6xl">
            Most report cards
            <br />
            can't tell you this.
          </h1>

          <div className="mx-auto mt-6 min-h-[64px] max-w-xl px-2">
            <p
              key={hookIndex}
              className="animate-fade-in text-lg font-medium leading-snug text-muted-foreground sm:text-xl"
            >
              {HOOKS[hookIndex]}
            </p>
          </div>

          <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              to="/signup"
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl px-7 py-3.5 font-display text-base font-bold text-primary-foreground shadow-lg transition-all hover:-translate-y-0.5 sm:w-auto"
              style={{ background: "var(--gradient-button)" }}
            >
              Start my child's free diagnostic
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/login"
              className="inline-flex w-full items-center justify-center rounded-2xl border-2 border-white/70 bg-white/70 px-7 py-3.5 font-display text-base font-bold text-foreground transition-all hover:-translate-y-0.5 hover:border-primary/40 sm:w-auto"
            >
              Login
            </Link>
          </div>

          <p className="mt-4 text-xs font-medium text-muted-foreground">
            Takes 15 minutes · No credit card · Just answers
          </p>
        </div>

        {/* proof strip */}
        <div className="mx-auto mt-16 flex max-w-4xl flex-wrap items-center justify-center gap-x-8 gap-y-3">
          {PROOF_POINTS.map((point) => (
            <div key={point} className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
              <CheckCircle2 className="h-4 w-4 text-primary" strokeWidth={2.5} />
              {point}
            </div>
          ))}
        </div>
      </section>

      {/* PROBLEM SECTION */}
      <section className="px-6 py-16 sm:py-20">
        <div className="glass mx-auto max-w-4xl rounded-[32px] p-8 text-center sm:p-12">
          <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            "Good, but not urgent" isn't a school problem.
            <br />
            It's a visibility problem.
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base text-muted-foreground sm:text-lg">
            A child struggling in Grade 8 Maths usually isn't struggling with
            Grade 8 Maths. The real gap is often two grades back — never
            caught, never fixed, quietly compounding every year since. Edurance
            finds that gap first, then builds the plan around it.
          </p>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="px-6 py-16 sm:py-20">
        <div className="mx-auto max-w-5xl">
          <div className="text-center">
            <p className="text-xs font-bold uppercase tracking-wide text-primary">
              How it works
            </p>
            <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
              Three steps. One clear picture.
            </h2>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-3">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.title}
                  className="glass floating rounded-[28px] p-7 text-left transition-transform hover:-translate-y-1"
                >
                  <div
                    className="grid h-12 w-12 place-items-center rounded-2xl text-primary-foreground shadow-md"
                    style={{ background: "var(--gradient-mint)" }}
                  >
                    <Icon className="h-6 w-6" strokeWidth={2.5} />
                  </div>
                  <h3 className="mt-5 font-display text-xl font-extrabold tracking-tight">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {step.body}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="px-6 pb-24 pt-4 sm:pb-32">
        <div
          className="mx-auto max-w-3xl rounded-[32px] p-10 text-center shadow-xl sm:p-14"
          style={{ background: "var(--gradient-mint)" }}
        >
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-primary-foreground sm:text-3xl">
            Know exactly where your child stands.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-primary-foreground/90 sm:text-base">
            Free diagnostic, plain-language report, a roadmap that actually
            explains itself. Fifteen minutes to a clearer picture than a full
            term of report cards.
          </p>
          <Link
            to="/signup"
            className="mt-7 inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-7 py-3.5 font-display text-base font-bold text-foreground shadow-lg transition-all hover:-translate-y-0.5"
          >
            Start free diagnostic
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-white/40 px-6 py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-2">
            <div
              className="grid h-7 w-7 place-items-center rounded-xl text-primary-foreground"
              style={{ background: "var(--gradient-mint)" }}
            >
              <Sparkles className="h-4 w-4" strokeWidth={2.5} />
            </div>
            <span className="font-display text-sm font-bold">Edurance</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Learn · Play · Grow — built for CBSE & SSC, Grades 6–10
          </p>
        </div>
      </footer>
    </div>
  );
}