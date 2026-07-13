import { createFileRoute, Link } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";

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

function Welcome() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="glass floating w-full max-w-lg rounded-[32px] p-8 text-center sm:p-12">
        <div className="mx-auto grid h-16 w-16 place-items-center overflow-hidden rounded-3xl text-white shadow-lg">
          <div className="absolute inset-0" />
          <span className="relative grid h-16 w-16 place-items-center rounded-3xl" style={{ background: "var(--gradient-mint)" }}>
            <Sparkles className="h-8 w-8" strokeWidth={2.5} />
          </span>
        </div>
        <h1 className="mt-6 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
          Edurance
        </h1>
        <p className="mt-3 text-base font-semibold text-muted-foreground sm:text-lg">
          Diagnose. Learn. Improve.
        </p>
        <p className="mx-auto mt-4 max-w-sm text-sm text-muted-foreground">
          A personalized learning companion for your child — built around what
          they know and where they need to grow.
        </p>

        <div className="mt-8 flex flex-col gap-3">
          <Link
            to="/signup"
            className="inline-flex w-full items-center justify-center rounded-2xl px-5 py-3 font-display text-sm font-bold text-primary-foreground shadow-lg transition-all hover:-translate-y-0.5"
            style={{ background: "var(--gradient-button)" }}
          >
            Sign up
          </Link>
          <Link
            to="/login"
            className="inline-flex w-full items-center justify-center rounded-2xl border-2 border-white/70 bg-white/70 px-5 py-3 font-display text-sm font-bold text-foreground transition-all hover:-translate-y-0.5 hover:border-primary/40"
          >
            Login
          </Link>
        </div>
      </div>
    </div>
  );
}
