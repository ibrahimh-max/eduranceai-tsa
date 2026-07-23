import { createFileRoute, Link } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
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

// Rotating hooks — each one true, specific, and built to make a parent
// think "wait, do I actually know that about my child?"
const HOOKS = [
  {
    eyebrow: "Most report cards can't tell you this",
    line: "Your child's marks are dropping. But is it the topic — or something taught two years ago that never quite stuck?",
  },
  {
    eyebrow: "A 5-minute test most schools never run",
    line: "Find the exact concept holding your child back — before this year's exams do it for you.",
  },
  {
    eyebrow: "Not another mock test",
    line: "We don't just tell you the score. We tell you why — and exactly what to fix first.",
  },
  {
    eyebrow: "Free diagnostic, real answers",
    line: "In 15 minutes, know precisely where your child stands — and what's actually holding them back.",
  },
];

function Welcome() {
  const [hookIndex, setHookIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setHookIndex((i) => (i + 1) % HOOKS.length);
    }, 4000);
    return () => clearInterval(interval);
  }, []);

  const hook = HOOKS[hookIndex];

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="glass floating w-full max-w-lg rounded-[32px] p-8 text-center sm:p-12">
        <div
          className="mx-auto grid h-16 w-16 place-items-center overflow-hidden rounded-3xl text-primary-foreground shadow-lg"
          style={{ background: "var(--gradient-mint)" }}
        >
          <Sparkles className="h-8 w-8" strokeWidth={2.5} />
        </div>

        <h1 className="mt-6 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
          Edurance
        </h1>
        <p className="mt-3 text-base font-semibold text-muted-foreground sm:text-lg">
          Diagnose. Learn. Improve.
        </p>

        {/* Rotating hook block — fades between provocative-but-honest lines */}
        <div className="mx-auto mt-6 min-h-[92px] max-w-sm">
          <p
            key={`eyebrow-${hookIndex}`}
            className="animate-fade-in text-[11px] font-bold uppercase tracking-wide text-primary"
          >
            {hook.eyebrow}
          </p>
          <p
            key={`line-${hookIndex}`}
            className="animate-fade-in mt-2 text-base font-semibold leading-snug text-foreground sm:text-lg"
          >
            {hook.line}
          </p>
        </div>

        <p className="mx-auto mt-4 max-w-sm text-sm text-muted-foreground">
          A personalized learning companion for your child — built around
          what they know and where they need to grow.
        </p>

        {/* Trust / social proof strip — real numbers only, swap in yours */}
        <div className="mx-auto mt-5 flex max-w-sm items-center justify-center gap-4 text-xs font-medium text-muted-foreground">
          <span>CBSE & SSC · Grades 6–10</span>
          <span className="h-1 w-1 rounded-full bg-muted-foreground/40" />
          <span>Free diagnostic</span>
        </div>

        <div className="mt-8 flex flex-col gap-3">
          <Link
            to="/signup"
            className="inline-flex w-full items-center justify-center rounded-2xl px-5 py-3 font-display text-sm font-bold text-primary-foreground shadow-lg transition-all hover:-translate-y-0.5"
            style={{ background: "var(--gradient-button)" }}
          >
            Start my child's free diagnostic
          </Link>
          <Link
            to="/login"
            className="inline-flex w-full items-center justify-center rounded-2xl border-2 border-white/70 bg-white/70 px-5 py-3 font-display text-sm font-bold text-foreground transition-all hover:-translate-y-0.5 hover:border-primary/40"
          >
            Login
          </Link>
        </div>

        <p className="mt-4 text-[11px] text-muted-foreground">
          Takes 15 minutes. No credit card. Just answers.
        </p>
      </div>
    </div>
  );
}