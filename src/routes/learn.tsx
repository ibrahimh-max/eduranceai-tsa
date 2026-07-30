import { createFileRoute, Link, useNavigate, redirect } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Compass,
  FlaskConical,
  Globe2,
  Loader2,
  Lock,
  Sigma,
  Sparkles,
} from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import {
  loadDiagnosticAnalysis,
  type DiagnosticAnalysis,
} from "@/modules/diagnostic/analysis";
import { learningPlanService } from "@/modules/learning-plan/service";
import { subjectsInPlan, type SubjectPlan } from "@/modules/learning-plan/subject-plan";
import type { DiagnosticSubject } from "@/data/diagnostics";

export const Route = createFileRoute("/learn")({
  beforeLoad: () => { throw redirect({ to: "/dashboard" }); },
  head: () => ({
    meta: [
      { title: "Choose a Subject — Edurance" },
      {
        name: "description",
        content: "Pick a subject from your personalised learning plan to continue.",
      },
    ],
  }),
  component: () => (
    <AuthGuard>
      <LearnPage />
    </AuthGuard>
  ),
});

function LearnPage() {
  const navigate = useNavigate();
  const [analysis, setAnalysis] = useState<DiagnosticAnalysis | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const saved = await learningPlanService.latest();
        if (!cancelled && saved) {
          setAnalysis(saved.analysis);
          setReady(true);
          return;
        }
      } catch {
        /* fall through */
      }
      const local = loadDiagnosticAnalysis();
      if (!cancelled) {
        if (!local) {
          navigate({ to: "/diagnostic" });
          return;
        }
        setAnalysis(local);
        setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  if (!ready || !analysis) {
    return (
      <AppLayout>
        <div className="grid min-h-[60vh] place-items-center">
          <div className="glass flex flex-col items-center gap-3 rounded-3xl p-8">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <div className="text-sm font-semibold">Loading your plan…</div>
          </div>
        </div>
      </AppLayout>
    );
  }

  const plans = subjectsInPlan(analysis);

  return (
    <AppLayout>
      <div className="animate-fade-in flex flex-col gap-6">
        <header className="glass floating relative overflow-hidden rounded-[32px] p-6 sm:p-10">
          <div
            className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full opacity-30 blur-3xl"
            style={{ background: "var(--gradient-hero)" }}
          />
          <div className="relative">
            <Link
              to="/queue"
              className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Learning Plan
            </Link>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-primary shadow-sm">
              <Compass className="h-3.5 w-3.5" />
              Choose a Subject
            </div>
            <h1 className="mt-3 font-display text-3xl font-extrabold leading-tight sm:text-4xl">
              What would you like to learn today?
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Pick a subject from your personalised plan. Your progress is
              saved automatically.
            </p>
          </div>
        </header>

        {plans.length === 0 ? (
          <div className="glass flex flex-col items-center gap-3 rounded-3xl p-10 text-center">
            <Sparkles className="h-8 w-8 text-primary" />
            <div className="font-display text-xl font-extrabold">
              You're all caught up!
            </div>
            <p className="max-w-md text-sm text-muted-foreground">
              Your diagnostic didn't identify any weak concepts. Come back after
              your next diagnostic.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((p) => (
              <SubjectCard key={p.subjectId} plan={p} />
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}

const SUBJECT_META: Record<
  DiagnosticSubject,
  { icon: typeof FlaskConical; gradient: string }
> = {
  science: {
    icon: FlaskConical,
    gradient: "linear-gradient(135deg, #10b981 0%, #0ea5e9 100%)",
  },
  social: {
    icon: Globe2,
    gradient: "linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)",
  },
  maths: {
    icon: Sigma,
    gradient: "linear-gradient(135deg, #8b5cf6 0%, #ec4899 100%)",
  },
};

function SubjectCard({ plan }: { plan: SubjectPlan }) {
  const isMath = plan.subjectId === "maths";
  const meta = SUBJECT_META[plan.subjectId];
  const Icon = meta.icon;

  if (isMath) {
    return (
      <div className="glass flex flex-col gap-4 rounded-3xl border border-border/60 bg-muted/30 p-6">
        <div
          className="grid h-14 w-14 place-items-center rounded-2xl text-white shadow-md opacity-60"
          style={{ background: meta.gradient }}
        >
          <Icon className="h-7 w-7" />
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Subject
          </div>
          <h3 className="mt-0.5 font-display text-2xl font-extrabold">
            Mathematics
          </h3>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-[11px] font-bold text-amber-800">
          <Lock className="h-3.5 w-3.5" />
          Coming Soon — Interactive Mathematics Learning
        </span>
        <button
          disabled
          aria-disabled="true"
          className="mt-auto cursor-not-allowed rounded-2xl bg-muted px-4 py-2.5 text-sm font-bold text-muted-foreground"
        >
          Coming Soon
        </button>
      </div>
    );
  }

  return (
    <div className="glass floating flex flex-col gap-4 rounded-3xl border border-white/60 bg-white/70 p-6 shadow-sm">
      <div
        className="grid h-14 w-14 place-items-center rounded-2xl text-white shadow-md"
        style={{ background: meta.gradient }}
      >
        <Icon className="h-7 w-7" />
      </div>
      <div>
        <div className="text-[10px] font-bold uppercase tracking-wider text-primary">
          Subject
        </div>
        <h3 className="mt-0.5 font-display text-2xl font-extrabold">
          {plan.subject}
        </h3>
        <div className="mt-1 text-xs font-semibold text-muted-foreground">
          {plan.completedCount} of {plan.totalCount} lessons completed ·{" "}
          {plan.progressPct}%
        </div>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-muted/70">
        <div
          className="h-full rounded-full transition-all"
          style={{
            width: `${plan.progressPct}%`,
            background: meta.gradient,
          }}
        />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {plan.items.slice(0, 3).map((it) => (
          <span
            key={it.id}
            className="inline-flex items-center gap-1 rounded-full bg-white/70 px-2.5 py-1 text-[11px] font-semibold text-foreground/80"
          >
            <BookOpen className="h-3 w-3" />
            {it.concept}
          </span>
        ))}
        {plan.items.length > 3 && (
          <span className="inline-flex items-center rounded-full bg-white/70 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
            +{plan.items.length - 3} more
          </span>
        )}
      </div>

      <Link
        to="/teaching"
        search={{ subject: plan.subjectId, lecture: plan.currentItem?.id, conceptId: undefined }}
        className="mt-auto inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold text-primary-foreground shadow transition-transform hover:scale-[1.02]"
        style={{ background: "var(--gradient-button)" }}
      >
        {plan.completedCount > 0 ? "Continue Learning" : "Start Learning"}
        <ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  );
}
