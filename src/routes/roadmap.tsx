// Personalized Learning Roadmap — a read-only window onto the canonical
// learning systems, same architecture as src/routes/parent.tsx.
//
// This route computes nothing. Every recommendation, reason, and "path so
// far" it renders comes from modules/learningRoadmap/nextSteps.ts, which is
// itself a pure translation of Adaptive Content Selection, the Skill &
// Prerequisite Graph, the Child Mastery Model, and Confusion Detection. If a
// value is wrong, it is wrong in a canonical module — never patch it here.
//
// This is the Reading/Writing literacy roadmap (the canonical systems above
// are only populated by that content today). The older Grades 6-10
// diagnostic-driven roadmap remains at src/routes/queue.tsx, untouched —
// see nextSteps.ts's header comment for why the two are separate.

import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { AppLayout } from "@/components/AppLayout";
import { useSession } from "@/modules/auth/session";
import { firstNameOf } from "@/modules/shared/studentName";
import { loadChildLearningSnapshot } from "@/modules/mastery/repository";
import { buildLearningRoadmap, type LearningRoadmap } from "@/modules/learningRoadmap/nextSteps";
import { RoadmapView } from "@/modules/learningRoadmap/RoadmapView";

export const Route = createFileRoute("/roadmap")({
  head: () => ({
    meta: [
      { title: "Learning Plan — Edurance" },
      {
        name: "description",
        content:
          "What's next for your child's reading and writing practice, and why — chosen from their real progress.",
      },
    ],
  }),
  component: () => (
    <AuthGuard>
      <LearningRoadmapPage />
    </AuthGuard>
  ),
});

type LoadState =
  { status: "loading" } | { status: "ready"; roadmap: LearningRoadmap } | { status: "error" };

function LearningRoadmapPage() {
  const session = useSession();
  const childName = firstNameOf(session.onboarding.profile?.name, "your child");
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const { model, attempts } = await loadChildLearningSnapshot();
        if (!active) return;
        // The model's own clock, so the projection cannot straddle two instants.
        setState({
          status: "ready",
          roadmap: buildLearningRoadmap({ model, attempts, asOf: model.generatedAt }),
        });
      } catch {
        // A read that cannot be trusted shows nothing rather than a guess.
        if (active) setState({ status: "error" });
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <AppLayout>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 pb-10">
        {state.status === "loading" && (
          <div
            className="glass flex items-center justify-center gap-3 rounded-3xl p-10 text-sm font-semibold text-muted-foreground"
            role="status"
          >
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Putting the plan together…
          </div>
        )}

        {state.status === "error" && (
          <section className="glass rounded-3xl p-6">
            <h1 className="text-lg font-bold text-foreground">We couldn&rsquo;t load this yet</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Nothing is wrong with {childName}&rsquo;s learning — we just couldn&rsquo;t reach
              their progress right now. Please try again in a moment.
            </p>
          </section>
        )}

        {state.status === "ready" && <RoadmapView roadmap={state.roadmap} childName={childName} />}

        <div className="flex flex-col justify-end gap-3 sm:flex-row">
          <Link
            to="/dashboard"
            className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
            style={{ background: "var(--gradient-button)" }}
          >
            Back to Dashboard
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </AppLayout>
  );
}
