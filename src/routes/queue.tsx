import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  GraduationCap,
  Loader2,
  Lock,
  PlayCircle,
  Rocket,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import {
  loadDiagnosticAnalysis,
  type DiagnosticAnalysis,
  type PerfLevel,
  type SubjectAnalysis,
} from "@/modules/diagnostic/analysis";
import { learningPlanService } from "@/modules/learning-plan/service";
import { reportService } from "@/modules/reports/service";
import { buildLearningQueue, firstOpenQueueItem, type QueueItem } from "@/modules/learning-plan/queue";

export const Route = createFileRoute("/queue")({
  head: () => ({
    meta: [
      { title: "Personalized Learning Prescription — Edurance" },
      {
        name: "description",
        content:
          "Your personalised weekly learning prescription — study time, focus areas, and activities based on your diagnostic.",
      },
    ],
  }),
  component: () => (<AuthGuard><QueuePage /></AuthGuard>),
});

function QueuePage() {
  const navigate = useNavigate();
  const [analysis, setAnalysis] = useState<DiagnosticAnalysis | null>(null);
  const [preparing, setPreparing] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // 1) Prefer the saved plan so refreshes rehydrate from Supabase.
      try {
        const saved = await learningPlanService.latest();
        if (!cancelled && saved) {
          setAnalysis(saved.analysis);
          setPreparing(false);
          return;
        }
      } catch {
        // fall through to local
      }

      // 2) Otherwise compute locally (unchanged logic) and persist.
      const a = loadDiagnosticAnalysis();
      if (!a) {
        if (!cancelled) navigate({ to: "/diagnostic" });
        return;
      }
      if (cancelled) return;
      setAnalysis(a);
      window.setTimeout(() => {
        if (!cancelled) setPreparing(false);
      }, 500);
      try {
        const report = await reportService.latest();
        await learningPlanService.save(a, report?.id ?? null);
      } catch {
        // Persistence failure must not break the UI.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  if (!analysis || preparing) {
    return (
      <AppLayout>
        <div className="animate-fade-in grid min-h-[60vh] place-items-center">
          <div className="glass floating flex max-w-lg flex-col items-center gap-4 rounded-[32px] p-8 text-center sm:p-10">
            <div
              className="grid h-16 w-16 place-items-center rounded-3xl text-primary-foreground shadow-lg"
              style={{ background: "var(--gradient-button)" }}
            >
              <Sparkles className="h-7 w-7" />
            </div>
            <h1 className="font-display text-3xl font-extrabold sm:text-4xl">
              Building your prescription…
            </h1>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-2 text-sm font-semibold text-primary shadow-sm">
              <Loader2 className="h-4 w-4 animate-spin" />
              Personalising recommendations…
            </div>
          </div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <Prescription analysis={analysis} />
    </AppLayout>
  );
}

function Prescription({ analysis }: { analysis: DiagnosticAnalysis }) {
  const queue = useMemo(() => buildLearningQueue(analysis), [analysis]);
  const firstOpen = useMemo(() => firstOpenQueueItem(analysis), [analysis]);
  const startTarget = firstOpen ? { lecture: firstOpen.id } : {};

  return (
    <div className="animate-fade-in flex flex-col gap-6">
      {/* Header */}
      <section className="glass floating relative overflow-hidden rounded-[32px] p-6 sm:p-10">
        <div
          className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full opacity-30 blur-3xl"
          style={{ background: "var(--gradient-hero)" }}
        />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-primary shadow-sm">
              <Compass className="h-3.5 w-3.5" />
              Personalized Learning Prescription
            </div>
            <h1 className="mt-3 font-display text-3xl font-extrabold leading-tight sm:text-4xl">
              Your Learning Plan for This Week
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Built directly from your diagnostic — focused only on what you
              actually need to strengthen.
            </p>
          </div>
          {firstOpen && (
            <Link
              to="/teaching"
              search={startTarget}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
              style={{ background: "var(--gradient-button)" }}
            >
              <Rocket className="h-4 w-4" />
              Start Learning
            </Link>
          )}
        </div>
      </section>

      {/* Learning Queue */}
      {queue.length > 0 && <LearningQueueList items={queue} />}

      {/* Per-subject prescriptions */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {analysis.subjects.map((s) => (
          <SubjectPrescription key={s.subject} subject={s} />
        ))}
      </section>

      {/* Weekly Plan */}
      <WeeklyPlan analysis={analysis} />

      <div className="flex flex-col justify-end gap-3 sm:flex-row">
        <Link
          to="/report"
          className="rounded-2xl bg-white/70 px-6 py-3 text-center text-sm font-bold text-foreground shadow-md"
        >
          Review Report
        </Link>
        {firstOpen && (
          <Link
            to="/teaching"
            search={startTarget}
            className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
            style={{ background: "var(--gradient-button)" }}
          >
            <Rocket className="h-4 w-4" />
            Start Learning
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>
    </div>
  );
}

function LearningQueueList({ items }: { items: QueueItem[] }) {
  return (
    <section className="glass rounded-[32px] p-6 sm:p-8">
      <div className="flex items-center gap-3">
        <span
          className="grid h-10 w-10 place-items-center rounded-2xl text-primary-foreground shadow"
          style={{ background: "var(--gradient-button)" }}
        >
          <PlayCircle className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-display text-2xl font-bold">Your Learning Queue</h2>
          <p className="text-xs text-muted-foreground">
            Lessons prescribed for the concepts you struggled with in the diagnostic.
          </p>
        </div>
      </div>

      <ol className="mt-5 flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.id}>
            <QueueRow item={item} />
          </li>
        ))}
      </ol>
    </section>
  );
}

function QueueRow({ item }: { item: QueueItem }) {
  const disabled = !!item.comingSoon;
  return (
    <div
      className={`flex flex-col gap-3 rounded-3xl border p-4 shadow-sm transition-shadow sm:flex-row sm:items-center sm:gap-4 ${
        disabled
          ? "border-border/60 bg-muted/40"
          : "border-white/60 bg-white/80 hover:shadow-md"
      }`}
    >
      <span
        className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-sm font-extrabold ${
          disabled ? "bg-muted text-muted-foreground" : "text-primary-foreground shadow"
        }`}
        style={disabled ? undefined : { background: "var(--gradient-button)" }}
      >
        {item.order}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          <GraduationCap className="h-3 w-3" />
          {item.subject} · {item.concept}
        </div>
        <div className="mt-0.5 truncate font-display text-base font-bold sm:text-lg">
          {item.title}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1 rounded-full bg-muted/60 px-2 py-0.5 font-semibold">
            <BookOpen className="h-3 w-3" />
            Video · Notes · Reflection · Assessment
          </span>
          {disabled && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-800">
              <Lock className="h-3 w-3" />
              Coming Soon – Interactive Mathematics Learning
            </span>
          )}
        </div>
      </div>
      {disabled ? (
        <button
          disabled
          aria-disabled="true"
          className="cursor-not-allowed rounded-2xl bg-muted px-4 py-2 text-xs font-bold text-muted-foreground"
        >
          Coming Soon
        </button>
      ) : (
        <Link
          to="/teaching"
          search={{ lecture: item.id }}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-bold text-primary-foreground shadow transition-transform hover:scale-[1.02]"
          style={{ background: "var(--gradient-button)" }}
        >
          Start Lesson
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}

function isStrong(level: PerfLevel) {
  return level === "excellent" || level === "good";
}

const LEVEL_TINT: Record<PerfLevel, string> = {
  excellent: "bg-emerald-100 text-emerald-700",
  good: "bg-sky-100 text-sky-700",
  "needs-improvement": "bg-amber-100 text-amber-700",
  critical: "bg-rose-100 text-rose-700",
};

function formatHours(mins: number): string {
  if (mins < 60) return `${mins} min`;
  const h = mins / 60;
  return Number.isInteger(h) ? `${h} hr${h === 1 ? "" : "s"}` : `${h.toFixed(1)} hrs`;
}

function SubjectPrescription({ subject }: { subject: SubjectAnalysis }) {
  const strong = isStrong(subject.level);
  return (
    <div className="glass flex flex-col gap-4 rounded-3xl p-5 sm:p-6">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-primary">
            Subject
          </div>
          <h3 className="mt-0.5 truncate font-display text-xl font-extrabold">
            {subject.label}
          </h3>
          <div className="mt-1 text-xs font-semibold text-muted-foreground">
            Score {subject.percentage}% · {subject.correct}/{subject.total}
          </div>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${LEVEL_TINT[subject.level]}`}
        >
          {subject.levelLabel}
        </span>
      </div>

      {strong ? (
        <div className="rounded-2xl bg-emerald-50/70 p-4 text-sm text-emerald-900">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Maintenance Mode
          </div>
          <p className="mt-2 text-sm leading-relaxed">
            Maintain your current understanding through weekly revision.
          </p>
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1 text-xs font-semibold text-emerald-700">
            <Clock className="h-3.5 w-3.5" />
            {formatHours(subject.recommendedMinutes)} / week light revision
          </div>
        </div>
      ) : (
        <>
          <div className="rounded-2xl bg-white/70 p-4">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-primary">
              <Clock className="h-3.5 w-3.5" />
              Recommended Study Time
            </div>
            <div className="mt-1 font-display text-2xl font-extrabold">
              {formatHours(subject.recommendedMinutes)}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              <Target className="h-3.5 w-3.5" />
              Focus Areas
            </div>
            {subject.weak.length === 0 ? (
              <p className="mt-2 rounded-2xl bg-white/60 px-3 py-2 text-xs text-muted-foreground">
                No specific weak concepts identified — general revision is enough.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {subject.weak.map((t) => (
                  <span
                    key={t.topic}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800"
                    title={`${t.correct}/${t.total} correct`}
                  >
                    {t.topic}
                    <span className="tabular-nums opacity-70">
                      {t.correct}/{t.total}
                    </span>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              <BookOpen className="h-3.5 w-3.5" />
              Recommended Activities
            </div>
            <ul className="mt-2 flex flex-col gap-1.5">
              {subject.activities.map((a) => (
                <li
                  key={a}
                  className="flex items-start gap-2 rounded-2xl bg-white/80 px-3 py-2 text-sm shadow-sm"
                >
                  <span
                    className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full text-[10px] font-bold text-primary-foreground"
                    style={{ background: "var(--gradient-button)" }}
                  >
                    ✓
                  </span>
                  <span className="text-foreground/90">{a}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

function WeeklyPlan({ analysis }: { analysis: DiagnosticAnalysis }) {
  const { weeklyPlan } = analysis;
  return (
    <section className="glass rounded-[32px] p-6 sm:p-8">
      <div className="flex items-center gap-3">
        <span
          className="grid h-10 w-10 place-items-center rounded-2xl text-primary-foreground shadow"
          style={{ background: "var(--gradient-button)" }}
        >
          <Trophy className="h-5 w-5" />
        </span>
        <h2 className="font-display text-2xl font-bold">Weekly Study Plan</h2>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <PlanTile
          label="Primary Focus"
          value={weeklyPlan.primaryFocusSubject ?? "Maintain all subjects"}
        />
        <PlanTile
          label="Total Study Time"
          value={
            weeklyPlan.totalMinutes > 0
              ? `${formatHours(weeklyPlan.totalMinutes)} / week`
              : "Light revision"
          }
        />
        <PlanTile
          label="Strongest Subject"
          value={weeklyPlan.strongestSubject ?? "—"}
        />
        <PlanTile
          label="Needs Most Improvement"
          value={weeklyPlan.weakestSubject ?? "—"}
        />
      </div>

      <div
        className="mt-5 rounded-3xl p-5 text-primary-foreground shadow-md sm:p-6"
        style={{ background: "var(--gradient-button)" }}
      >
        <div className="text-[11px] font-bold uppercase tracking-[0.18em] opacity-90">
          Teacher's Note
        </div>
        <p className="mt-1 text-base font-semibold leading-relaxed">
          {weeklyPlan.encouragement}
        </p>
      </div>
    </section>
  );
}

function PlanTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/70 p-4 shadow-sm">
      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 font-display text-lg font-extrabold leading-snug">
        {value}
      </div>
    </div>
  );
}
