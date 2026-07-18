import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Award,
  Brain,
  CheckCircle2,
  Loader2,
  Sparkles,
  Target,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { useSession } from "@/modules/auth/session";
import {
  loadDiagnosticAnalysis,
  type DiagnosticAnalysis,
  type PerfLevel,
  type SubjectAnalysis,
  type TopicStat,
} from "@/modules/diagnostic/analysis";
import { reportService } from "@/modules/reports/service";

export const Route = createFileRoute("/report")({
  head: () => ({
    meta: [
      { title: "Diagnostic Report — Edurance" },
      {
        name: "description",
        content:
          "Your personalised diagnostic report with subject-wise and concept-wise analysis.",
      },
    ],
  }),
  component: () => (<AuthGuard><ReportPage /></AuthGuard>),
});

function ReportPage() {
  const navigate = useNavigate();
  const session = useSession();
  const [analysis, setAnalysis] = useState<DiagnosticAnalysis | null>(null);
  const [, setReportId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // 1) Prefer the persisted report so refreshes rehydrate from Supabase.
      try {
        const saved = await reportService.latest();
        if (!cancelled && saved) {
          setAnalysis(saved.analysis);
          setReportId(saved.id);
          setReady(true);
          return;
        }
      } catch {
        // fall through to local computation
      }

      // 2) Otherwise compute locally (unchanged logic) and persist.
      const a = loadDiagnosticAnalysis();
      if (!a) {
        if (!cancelled) navigate({ to: "/diagnostic" });
        return;
      }
      if (cancelled) return;
      setAnalysis(a);
      const t = window.setTimeout(() => setReady(true), 900);
      try {
        const saved = await reportService.save(a);
        if (!cancelled) setReportId(saved.id);
      } catch {
        // Persistence failure must not break the UI.
      }
      return () => window.clearTimeout(t);
    })();
    return () => {
      cancelled = true;
    };
  }, [navigate]);


  if (!analysis || !ready) {
    return (
      <AppLayout>
        <GeneratingScreen />
      </AppLayout>
    );
  }

  const profile = session.onboarding.profile;
  const studentName = profile?.name ?? session.user?.parentName ?? "Student";
  const grade = profile?.grade;
  const board = profile?.board;

  return (
    <AppLayout>
      <ReportView
        analysis={analysis}
        studentName={studentName}
        grade={grade}
        board={board}
      />
    </AppLayout>
  );
}

function ReportView({
  analysis,
  studentName,
  grade,
  board,
}: {
  analysis: DiagnosticAnalysis;
  studentName: string;
  grade?: number;
  board?: string;
}) {
  return (
    <div className="animate-fade-in flex flex-col gap-6">
      {/* Header */}
      <section className="glass floating relative overflow-hidden rounded-[32px] p-6 sm:p-10">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-30 blur-3xl"
          style={{ background: "var(--gradient-hero)" }}
        />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-primary shadow-sm">
              <Sparkles className="h-3.5 w-3.5" />
              Diagnostic Report
            </div>
            <h1 className="mt-3 font-display text-3xl font-extrabold leading-tight sm:text-4xl">
              {studentName}'s Learning Report
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {board ?? "—"} · Grade {grade ?? "—"} ·{" "}
              {new Date(analysis.completedAt).toLocaleDateString(undefined, {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </p>
          </div>
          <OverallScoreRing pct={analysis.overallPercentage} />
        </div>

        {/* Summary stats */}
        <div className="relative mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile
            label="Overall Score"
            value={`${analysis.overallPercentage}%`}
            icon={<Award className="h-5 w-5" />}
          />
          <StatTile
            label="Performance"
            value={analysis.overallLevelLabel}
            icon={<TrendingUp className="h-5 w-5" />}
          />
          <StatTile
            label="Correct"
            value={`${analysis.totalCorrect} / ${analysis.totalQuestions}`}
            icon={<CheckCircle2 className="h-5 w-5" />}
          />
          <StatTile
            label="Incorrect"
            value={`${analysis.totalIncorrect}`}
            icon={<XCircle className="h-5 w-5" />}
          />
        </div>
      </section>

      {/* Subject cards */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {analysis.subjects.map((subj) => (
          <SubjectCard key={subj.subject} subject={subj} />
        ))}
      </section>

      {/* Overall summary */}
      <section className="glass rounded-3xl p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span
            className="grid h-10 w-10 place-items-center rounded-2xl text-primary-foreground shadow"
            style={{ background: "var(--gradient-button)" }}
          >
            <Brain className="h-5 w-5" />
          </span>
          <h2 className="font-display text-2xl font-bold">
            Overall Diagnostic Summary
          </h2>
        </div>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-foreground/85">
          {analysis.summary}
        </p>
      </section>

      {/* CTAs */}
      <div className="flex flex-col justify-end gap-3 sm:flex-row">
        <Link
          to="/dashboard"
          className="rounded-2xl bg-white/70 px-6 py-3 text-center text-sm font-bold text-foreground shadow-md"
        >
          Back to Dashboard
        </Link>
        <Link
          to="/queue"
          className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
          style={{ background: "var(--gradient-button)" }}
        >
          View Learning Prescription
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}

function OverallScoreRing({ pct }: { pct: number }) {
  return (
    <div className="relative h-32 w-32 shrink-0">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r="42" strokeWidth="10" className="fill-none stroke-white/70" />
        <circle
          cx="50"
          cy="50"
          r="42"
          strokeWidth="10"
          strokeLinecap="round"
          className="fill-none stroke-primary transition-all duration-1000"
          strokeDasharray={`${(pct / 100) * 264} 264`}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="font-display text-3xl font-extrabold">{pct}%</div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Overall
          </div>
        </div>
      </div>
    </div>
  );
}

function StatTile({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="glass rounded-2xl p-4">
      <div className="flex items-center gap-3">
        <span
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-primary-foreground shadow"
          style={{ background: "var(--gradient-button)" }}
        >
          {icon}
        </span>
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {label}
          </div>
          <div className="truncate font-display text-base font-extrabold">
            {value}
          </div>
        </div>
      </div>
    </div>
  );
}

const LEVEL_STYLES: Record<PerfLevel, { chip: string; bar: string }> = {
  excellent: {
    chip: "bg-emerald-100 text-emerald-700",
    bar: "linear-gradient(90deg, #10b981, #34d399)",
  },
  good: {
    chip: "bg-sky-100 text-sky-700",
    bar: "linear-gradient(90deg, #0ea5e9, #38bdf8)",
  },
  "needs-improvement": {
    chip: "bg-amber-100 text-amber-700",
    bar: "linear-gradient(90deg, #f59e0b, #fbbf24)",
  },
  critical: {
    chip: "bg-rose-100 text-rose-700",
    bar: "linear-gradient(90deg, #e11d48, #fb7185)",
  },
};

function SubjectCard({ subject }: { subject: SubjectAnalysis }) {
  const s = LEVEL_STYLES[subject.level];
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
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${s.chip}`}
        >
          {subject.levelLabel}
        </span>
      </div>

      <div>
        <div className="flex items-baseline justify-between">
          <span className="font-display text-3xl font-extrabold tabular-nums">
            {subject.percentage}%
          </span>
          <span className="text-xs font-semibold text-muted-foreground">
            {subject.correct} / {subject.total} correct
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/70">
          <div
            className="h-full rounded-full transition-all duration-700"
            style={{
              width: `${subject.percentage}%`,
              background: s.bar,
            }}
          />
        </div>
      </div>

      <TopicList
        title="Strong Concepts"
        icon={<CheckCircle2 className="h-3.5 w-3.5" />}
        tone="strong"
        items={subject.strong}
        empty="Keep practicing — no strong concepts yet."
      />
      <TopicList
        title="Needs Improvement"
        icon={<Target className="h-3.5 w-3.5" />}
        tone="weak"
        items={subject.weak}
        empty="No weak concepts detected in this subject."
      />
    </div>
  );
}

function TopicList({
  title,
  icon,
  tone,
  items,
  empty,
}: {
  title: string;
  icon: React.ReactNode;
  tone: "strong" | "weak";
  items: TopicStat[];
  empty: string;
}) {
  const chipCls =
    tone === "strong"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : "bg-amber-50 text-amber-800 border-amber-200";
  return (
    <div>
      <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
        {icon}
        {title}
      </div>
      {items.length === 0 ? (
        <p className="mt-2 rounded-2xl bg-white/60 px-3 py-2 text-xs text-muted-foreground">
          {empty}
        </p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {items.map((t) => (
            <span
              key={t.topic}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${chipCls}`}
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
  );
}

function GeneratingScreen() {
  return (
    <div className="animate-fade-in grid min-h-[60vh] place-items-center">
      <div className="glass floating flex max-w-lg flex-col items-center gap-4 rounded-[32px] p-8 text-center sm:p-10">
        <div
          className="grid h-16 w-16 place-items-center rounded-3xl text-primary-foreground shadow-lg"
          style={{ background: "var(--gradient-button)" }}
        >
          <Sparkles className="h-7 w-7" />
        </div>
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">
          Generating your report…
        </h1>
        <p className="max-w-md text-base text-muted-foreground">
          Analysing every answer to build a subject-wise and concept-wise picture.
        </p>
        <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-2 text-sm font-semibold text-primary shadow-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          Crunching results…
        </div>
      </div>
    </div>
  );
}
