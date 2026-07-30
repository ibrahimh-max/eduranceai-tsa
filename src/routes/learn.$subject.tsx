import { createFileRoute, Link, useNavigate, redirect } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  PlayCircle,
  Sparkles,
} from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import {
  loadDiagnosticAnalysis,
  type DiagnosticAnalysis,
} from "@/modules/diagnostic/analysis";
import { learningPlanService } from "@/modules/learning-plan/service";
import {
  buildSubjectPlan,
  type SubjectPlan,
  type SubjectQueueItem,
} from "@/modules/learning-plan/subject-plan";
import type { DiagnosticSubject } from "@/data/diagnostics";

const VALID: DiagnosticSubject[] = ["science", "social", "maths"];

export const Route = createFileRoute("/learn/$subject")({
  beforeLoad: () => { throw redirect({ to: "/dashboard" }); },
  parseParams: (p) => ({
    subject: (VALID.includes(p.subject as DiagnosticSubject)
      ? (p.subject as DiagnosticSubject)
      : "science") as DiagnosticSubject,
  }),
  head: () => ({
    meta: [
      { title: "Subject Roadmap — Edurance" },
      { name: "description", content: "Your personalised roadmap for this subject." },
    ],
  }),
  component: () => (
    <AuthGuard>
      <SubjectRoadmap />
    </AuthGuard>
  ),
});

function SubjectRoadmap() {
  const { subject } = Route.useParams();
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
            <div className="text-sm font-semibold">Loading your roadmap…</div>
          </div>
        </div>
      </AppLayout>
    );
  }

  if (subject === "maths") {
    return (
      <AppLayout>
        <ComingSoon />
      </AppLayout>
    );
  }

  const plan = buildSubjectPlan(analysis, subject);
  if (plan.totalCount === 0) {
    return (
      <AppLayout>
        <div className="glass flex flex-col items-center gap-3 rounded-3xl p-10 text-center">
          <Sparkles className="h-8 w-8 text-primary" />
          <div className="font-display text-xl font-extrabold">
            No lessons queued for {plan.subject}
          </div>
          <p className="max-w-md text-sm text-muted-foreground">
            Your diagnostic didn't identify any weak concepts in this subject.
          </p>
          <Link
            to="/learn"
            className="mt-2 rounded-xl bg-foreground px-4 py-2 text-sm font-bold text-white"
          >
            Back to Subjects
          </Link>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <RoadmapView plan={plan} subject={subject} />
    </AppLayout>
  );
}

function RoadmapView({
  plan,
  subject,
}: {
  plan: SubjectPlan;
  subject: DiagnosticSubject;
}) {
  const current = plan.currentItem;
  return (
    <div className="animate-fade-in flex flex-col gap-6">
      <header className="glass floating rounded-[32px] p-6 sm:p-8">
        <Link
          to="/learn"
          className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Subjects
        </Link>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
              Personalized Roadmap
            </div>
            <h1 className="mt-1 font-display text-3xl font-extrabold sm:text-4xl">
              {plan.subject}
            </h1>
            <div className="mt-1 text-sm font-semibold text-muted-foreground">
              {plan.completedCount} of {plan.totalCount} lessons complete ·{" "}
              {plan.progressPct}% · ~{plan.estimatedRemainingMin} min remaining
            </div>
          </div>
          {current && !current.comingSoon && (
            <Link
              to="/teaching"
              search={{ subject, lecture: current.id, conceptId: undefined }}
              className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
              style={{ background: "var(--gradient-button)" }}
            >
              <PlayCircle className="h-4 w-4" />
              {plan.completedCount > 0 ? "Continue Current Lesson" : "Start Current Lesson"}
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
        <div className="mt-5 h-2 overflow-hidden rounded-full bg-muted/70">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${plan.progressPct}%`,
              background: "var(--gradient-button)",
            }}
          />
        </div>
      </header>

      <ol className="glass flex flex-col gap-3 rounded-[32px] p-6 sm:p-8">
        {plan.items.map((item) => (
          <li key={item.id}>
            <RoadmapRow item={item} isCurrent={current?.id === item.id} subject={subject} />
          </li>
        ))}
      </ol>
    </div>
  );
}

function RoadmapRow({
  item,
  isCurrent,
  subject,
}: {
  item: SubjectQueueItem;
  isCurrent: boolean;
  subject: DiagnosticSubject;
}) {
  const state = item.completed ? "done" : isCurrent ? "current" : "upcoming";
  return (
    <div
      className={`flex flex-col gap-3 rounded-3xl border p-4 shadow-sm transition-shadow sm:flex-row sm:items-center ${
        state === "done"
          ? "border-emerald-200 bg-emerald-50/50"
          : state === "current"
            ? "border-primary/40 bg-white/90 ring-2 ring-primary/20"
            : "border-border/60 bg-white/70 hover:shadow-md"
      }`}
    >
      <span
        className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-sm font-extrabold ${
          state === "done"
            ? "bg-emerald-500 text-white"
            : "text-primary-foreground shadow"
        }`}
        style={state === "done" ? undefined : { background: "var(--gradient-button)" }}
      >
        {state === "done" ? <CheckCircle2 className="h-5 w-5" /> : item.order}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Lesson {item.order} · {item.concept}
        </div>
        <div className="mt-0.5 truncate font-display text-base font-bold sm:text-lg">
          {item.title}
        </div>
        <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-foreground">
          <Clock className="h-3 w-3" />~12 min · AI-generated · Personalised
        </div>
      </div>
      <Link
        to="/teaching"
        search={{ subject, lecture: item.id, conceptId: undefined }}
        className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-bold shadow transition-transform hover:scale-[1.02] ${
          state === "done"
            ? "bg-white text-foreground"
            : "text-primary-foreground"
        }`}
        style={
          state === "done" ? undefined : { background: "var(--gradient-button)" }
        }
      >
        {state === "done" ? "Revise" : state === "current" ? "Continue" : "Start"}
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

function ComingSoon() {
  return (
    <div className="glass flex flex-col items-center gap-4 rounded-3xl p-10 text-center">
      <div
        className="grid h-14 w-14 place-items-center rounded-2xl text-primary-foreground shadow-md"
        style={{ background: "linear-gradient(135deg, #8b5cf6 0%, #ec4899 100%)" }}
      >
        <PlayCircle className="h-7 w-7" />
      </div>
      <h2 className="font-display text-2xl font-extrabold">
        Coming Soon — Interactive Mathematics Learning
      </h2>
      <p className="max-w-md text-sm text-muted-foreground">
        We're building an interactive, step-by-step experience for mathematics.
        Check back soon!
      </p>
      <Link
        to="/learn"
        className="text-xs font-semibold text-primary hover:underline"
      >
        Back to Subjects
      </Link>
    </div>
  );
}
