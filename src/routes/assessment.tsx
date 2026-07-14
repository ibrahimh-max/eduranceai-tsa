import { createFileRoute, Link } from "@tanstack/react-router";
import { AppLayout } from "@/components/AppLayout";
import { ClipboardCheck, Sparkles, Lock } from "lucide-react";

export const Route = createFileRoute("/assessment")({
  head: () => ({
    meta: [
      { title: "Assessment — Edurance" },
      {
        name: "description",
        content:
          "The Assessment module — coming soon. Complete lessons in the roadmap to unlock it.",
      },
    ],
  }),
  component: AssessmentPlaceholder,
});

function AssessmentPlaceholder() {
  return (
    <AppLayout>
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="glass floating w-full max-w-xl rounded-[32px] p-8 text-center sm:p-12">
          <div
            className="mx-auto grid h-16 w-16 place-items-center rounded-3xl text-white shadow-lg"
            style={{ background: "var(--gradient-hero)" }}
          >
            <ClipboardCheck className="h-8 w-8" strokeWidth={2.25} />
          </div>

          <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-primary shadow-sm">
            <Sparkles className="h-3.5 w-3.5" />
            Coming soon
          </div>

          <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            Assessment
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground sm:text-base">
            The Assessment experience is being built. Once you complete the
            lessons on your Learning Roadmap, you'll be able to prove your
            mastery here and earn bonus XP.
          </p>

          <div className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-white/60 px-4 py-2 text-xs font-semibold text-muted-foreground">
            <Lock className="h-3.5 w-3.5" />
            Placeholder — full assessment lands in a future sprint
          </div>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Link
              to="/queue"
              className="inline-flex items-center justify-center rounded-2xl px-5 py-3 font-display text-sm font-bold text-primary-foreground shadow-lg transition-all hover:-translate-y-0.5"
              style={{ background: "var(--gradient-button)" }}
            >
              Back to Roadmap
            </Link>
            <Link
              to="/dashboard"
              className="inline-flex items-center justify-center rounded-2xl border-2 border-white/70 bg-white/70 px-5 py-3 font-display text-sm font-bold text-foreground transition-all hover:-translate-y-0.5 hover:border-primary/40"
            >
              Dashboard
            </Link>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
