import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Brain,
  CheckCircle2,
  ClipboardList,
  Clock,
  Compass,
  Flame,
  Layers,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { loadMRI, type MRIEnvelope } from "@/modules/diagnostic/mriStorage";
import type {
  LearningMRI,
  SubjectAnalysis,
  SubjectReadiness,
  SubjectTierAnalysis,
  TierReadinessAnalysis,
} from "@/modules/diagnostic/mri";
import type { PerformanceLevel } from "@/modules/diagnostic/evaluation";
import type { DiagnosticTier } from "@/modules/diagnostic/bank";

export const Route = createFileRoute("/report")({
  head: () => ({
    meta: [
      { title: "Learning MRI Report — Edurance" },
      {
        name: "description",
        content:
          "A structured Learning MRI: subject, tier, concept and readiness analysis from your diagnostic.",
      },
    ],
  }),
  component: () => (
    <AuthGuard>
      <ReportPage />
    </AuthGuard>
  ),
});

function ReportPage() {
  const navigate = useNavigate();
  const [envelope, setEnvelope] = useState<MRIEnvelope | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const e = loadMRI();
    if (!e) {
      void navigate({ to: "/diagnostic" });
      return;
    }
    setEnvelope(e);
    setReady(true);
  }, [navigate]);

  if (!ready || !envelope) {
    return (
      <AppLayout>
        <div className="grid min-h-[50vh] place-items-center text-muted-foreground">
          Preparing your Learning MRI…
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <MRIReport mri={envelope.mri} subjectNames={envelope.subjectNames} />
    </AppLayout>
  );
}

// ================= Report =================
function MRIReport({
  mri,
  subjectNames,
}: {
  mri: LearningMRI;
  subjectNames: Record<string, string>;
}) {
  const nameOf = (id: string) => subjectNames[id] ?? id;

  return (
    <div className="flex animate-fade-in flex-col gap-6">
      {/* SECTION 1 — Summary */}
      <SummarySection mri={mri} />

      {/* SECTION 2 — Subject Performance */}
      <Section
        icon={<BookOpen className="h-5 w-5" />}
        eyebrow="Section 2"
        title="Subject Performance"
        subtitle="How the student performed across each subject."
      >
        {mri.subject_analysis.length === 0 ? (
          <EmptyBlock>No subjects evaluated yet.</EmptyBlock>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {mri.subject_analysis.map((s) => (
              <SubjectCard key={s.subject} subject={s} name={nameOf(s.subject)} />
            ))}
          </div>
        )}
      </Section>

      {/* SECTION 3 — Tier Analysis */}
      <Section
        icon={<Layers className="h-5 w-5" />}
        eyebrow="Section 3"
        title="Tier Analysis"
        subtitle="Foundation, Bridge and Current-Grade readiness for each subject."
      >
        {mri.tier_analysis.length === 0 ? (
          <EmptyBlock>No tier data available.</EmptyBlock>
        ) : (
          <div className="flex flex-col gap-4">
            {mri.tier_analysis.map((t) => (
              <TierRow key={t.subject} row={t} name={nameOf(t.subject)} />
            ))}
          </div>
        )}
      </Section>

      {/* SECTION 4 — Strengths */}
      <Section
        icon={<Sparkles className="h-5 w-5" />}
        eyebrow="Section 4"
        title="Strength Profile"
        subtitle="Where the student is already confident."
        tint="var(--gradient-plant)"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <ChipList
            title="Strong Subjects"
            items={mri.strengths.subjects.map(nameOf)}
            tone="strong"
            empty="No strong subjects yet."
          />
          <ChipList
            title="Strong Concepts"
            items={mri.strengths.concepts.map((c) => c.concept)}
            tone="strong"
            empty="No strong concepts yet."
          />
          <ChipList
            title="High-Performing Tiers"
            items={mri.strengths.tiers.map(
              (t) => `${nameOf(t.subject)} · Tier ${t.tier} (${t.percentage}%)`,
            )}
            tone="strong"
            empty="No high-performing tiers yet."
          />
        </div>
      </Section>

      {/* SECTION 5 — Weaknesses */}
      <Section
        icon={<AlertTriangle className="h-5 w-5" />}
        eyebrow="Section 5"
        title="Areas Needing Attention"
        subtitle="Where focused intervention will help most."
        tint="var(--gradient-time)"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <ChipList
            title="Weak Subjects"
            items={mri.weaknesses.subjects.map(nameOf)}
            tone="weak"
            empty="No weak subjects detected."
          />
          <ChipList
            title="Weak Concepts"
            items={mri.weaknesses.concepts.map((c) => c.concept)}
            tone="weak"
            empty="No weak concepts detected."
          />
          <ChipList
            title="Foundational Gaps"
            items={mri.weaknesses.foundationalGaps.map(
              (t) => `${nameOf(t.subject)} · Tier 1 (${t.percentage}%)`,
            )}
            tone="weak"
            empty="No foundational gaps detected."
          />
        </div>
      </Section>

      {/* SECTION 6 — Priority Concepts */}
      <Section
        icon={<Flame className="h-5 w-5" />}
        eyebrow="Section 6"
        title="Priority Concepts"
        subtitle="Ordered by priority — highest first."
      >
        {mri.priority_concepts.length === 0 ? (
          <EmptyBlock>No priority concepts identified.</EmptyBlock>
        ) : (
          <div className="overflow-hidden rounded-2xl bg-white/70">
            <table className="w-full text-left text-sm">
              <thead className="bg-white/60 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">Concept</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Tier</th>
                  <th className="px-4 py-3">Accuracy</th>
                  <th className="px-4 py-3">Priority</th>
                </tr>
              </thead>
              <tbody>
                {mri.priority_concepts.map((p) => (
                  <tr key={`${p.subject}-${p.concept}-${p.rank}`} className="border-t border-white/60">
                    <td className="px-4 py-3 font-bold tabular-nums">{p.rank}</td>
                    <td className="px-4 py-3 font-semibold">{p.concept}</td>
                    <td className="px-4 py-3 text-muted-foreground">{nameOf(p.subject)}</td>
                    <td className="px-4 py-3 tabular-nums">{p.tier ?? "—"}</td>
                    <td className="px-4 py-3 tabular-nums">{p.accuracy}%</td>
                    <td className="px-4 py-3 tabular-nums">{p.priorityScore}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {/* SECTION 7 — Readiness */}
      <Section
        icon={<Compass className="h-5 w-5" />}
        eyebrow="Section 7"
        title="Learning Readiness"
        subtitle="One readiness badge per subject."
      >
        {mri.readiness.length === 0 ? (
          <EmptyBlock>No readiness data yet.</EmptyBlock>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {mri.readiness.map((r) => (
              <div
                key={r.subject}
                className="glass flex items-center justify-between gap-3 rounded-2xl p-4"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Subject
                  </div>
                  <div className="truncate text-base font-extrabold">{nameOf(r.subject)}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    {r.percentage}%
                  </div>
                </div>
                <ReadinessBadge readiness={r.readiness} />
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* SECTION 8 — Metadata */}
      <Section
        icon={<ClipboardList className="h-5 w-5" />}
        eyebrow="Section 8"
        title="Diagnostic Metadata"
        subtitle="Traceability for this report."
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <MetaTile label="Board" value={mri.metadata.board ?? "—"} />
          <MetaTile label="Grade" value={mri.metadata.grade?.toString() ?? "—"} />
          <MetaTile label="Diagnostic Version" value={mri.metadata.diagnosticVersion} />
          <MetaTile label="MRI Version" value={mri.metadata.mriVersion} />
          <MetaTile label="Question Count" value={mri.metadata.questionCount.toString()} />
          <MetaTile
            label="Completion Time"
            value={formatDuration(mri.metadata.completionTimeSec)}
          />
          <MetaTile
            label="Generated"
            value={new Date(mri.metadata.generatedAt).toLocaleString()}
          />
          <MetaTile label="Student ID" value={mri.metadata.student_id ?? "—"} />
        </div>
      </Section>

      {/* Primary CTA */}
      <div className="flex flex-col justify-end gap-3 pb-4 sm:flex-row">
        <Link
          to="/dashboard"
          className="rounded-2xl bg-white/80 px-6 py-3 text-center text-sm font-bold text-foreground shadow-md"
        >
          Back to Dashboard
        </Link>
        <Link
          to="/queue"
          className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
          style={{ background: "var(--gradient-button)" }}
        >
          View My Personalized Roadmap
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}

// ---------------- Summary ----------------
function SummarySection({ mri }: { mri: LearningMRI }) {
  const pct = mri.overall_performance.overallScore;
  return (
    <section className="glass floating relative overflow-hidden rounded-[32px] p-6 sm:p-10">
      <div
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-30 blur-3xl"
        style={{ background: "var(--gradient-hero)" }}
      />
      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-primary shadow-sm">
            <Brain className="h-3.5 w-3.5" />
            Learning MRI Report
          </div>
          <h1 className="mt-3 font-display text-3xl font-extrabold leading-tight sm:text-4xl">
            Executive Summary
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {mri.metadata.board ?? "—"} · Grade {mri.metadata.grade ?? "—"} ·{" "}
            {new Date(mri.metadata.generatedAt).toLocaleDateString(undefined, {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </p>
        </div>
        <ScoreRing pct={pct} />
      </div>

      <div className="relative mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatTile
          icon={<Award className="h-5 w-5" />}
          label="Overall Score"
          value={`${mri.overall_performance.overallScore}%`}
        />
        <StatTile
          icon={<Activity className="h-5 w-5" />}
          label="Accuracy"
          value={`${mri.overall_performance.accuracy}%`}
        />
        <StatTile
          icon={<TrendingUp className="h-5 w-5" />}
          label="Performance"
          value={levelLabel(mri.overall_performance.level)}
        />
        <StatTile
          icon={<Clock className="h-5 w-5" />}
          label="Completion Time"
          value={formatDuration(mri.overall_performance.completionTimeSec)}
        />
        <StatTile
          icon={<BookOpen className="h-5 w-5" />}
          label="Board"
          value={mri.metadata.board ?? "—"}
        />
        <StatTile
          icon={<Target className="h-5 w-5" />}
          label="Grade"
          value={mri.metadata.grade?.toString() ?? "—"}
        />
      </div>
    </section>
  );
}

function ScoreRing({ pct }: { pct: number }) {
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
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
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
          <div className="truncate font-display text-base font-extrabold">{value}</div>
        </div>
      </div>
    </div>
  );
}

// ---------------- Section shell ----------------
function Section({
  icon,
  eyebrow,
  title,
  subtitle,
  tint = "var(--gradient-button)",
  children,
}: {
  icon: React.ReactNode;
  eyebrow: string;
  title: string;
  subtitle?: string;
  tint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="glass rounded-3xl p-5 sm:p-6">
      <header className="mb-5 flex items-start gap-3">
        <span
          className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow"
          style={{ background: tint }}
        >
          {icon}
        </span>
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
            {eyebrow}
          </div>
          <h2 className="font-display text-xl font-extrabold sm:text-2xl">{title}</h2>
          {subtitle ? (
            <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
      </header>
      {children}
    </section>
  );
}

function EmptyBlock({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-2xl bg-white/60 px-4 py-3 text-sm text-muted-foreground">
      {children}
    </p>
  );
}

// ---------------- Subject card ----------------
const LEVEL_STYLES: Record<PerformanceLevel, { chip: string; bar: string; label: string }> = {
  mastered: {
    chip: "bg-emerald-100 text-emerald-700",
    bar: "linear-gradient(90deg, #10b981, #34d399)",
    label: "Mastered",
  },
  developing: {
    chip: "bg-sky-100 text-sky-700",
    bar: "linear-gradient(90deg, #0ea5e9, #38bdf8)",
    label: "Developing",
  },
  needs_attention: {
    chip: "bg-amber-100 text-amber-700",
    bar: "linear-gradient(90deg, #f59e0b, #fbbf24)",
    label: "Needs Attention",
  },
  insufficient_data: {
    chip: "bg-slate-100 text-slate-700",
    bar: "linear-gradient(90deg, #94a3b8, #cbd5e1)",
    label: "Insufficient Data",
  },
};

function levelLabel(l: PerformanceLevel) {
  return LEVEL_STYLES[l].label;
}

function SubjectCard({ subject, name }: { subject: SubjectAnalysis; name: string }) {
  const style = LEVEL_STYLES[subject.level];
  return (
    <div className="glass flex flex-col gap-4 rounded-3xl p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-primary">
            Subject
          </div>
          <h3 className="mt-0.5 truncate font-display text-xl font-extrabold">{name}</h3>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${style.chip}`}
        >
          {style.label}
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
            style={{ width: `${subject.percentage}%`, background: style.bar }}
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <MiniStat label="Correct" value={subject.correct} tone="emerald" />
        <MiniStat label="Incorrect" value={subject.incorrect} tone="rose" />
        <MiniStat label="Skipped" value={subject.skipped} tone="slate" />
      </div>
    </div>
  );
}

function MiniStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "emerald" | "rose" | "slate";
}) {
  const toneCls =
    tone === "emerald"
      ? "text-emerald-700 bg-emerald-50"
      : tone === "rose"
        ? "text-rose-700 bg-rose-50"
        : "text-slate-700 bg-slate-100";
  return (
    <div className={`rounded-xl px-2 py-2 ${toneCls}`}>
      <div className="font-display text-lg font-extrabold tabular-nums">{value}</div>
      <div className="text-[10px] font-bold uppercase tracking-wider opacity-80">
        {label}
      </div>
    </div>
  );
}

// ---------------- Tier row ----------------
const TIER_LABEL: Record<DiagnosticTier, string> = {
  1: "Tier 1 · Foundation",
  2: "Tier 2 · Bridge",
  3: "Tier 3 · Current Grade",
};

function TierRow({ row, name }: { row: SubjectTierAnalysis; name: string }) {
  return (
    <div className="rounded-3xl bg-white/60 p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-display text-lg font-extrabold">{name}</h3>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {row.tiers.map((t) => (
          <TierCard key={t.tier} tier={t} />
        ))}
      </div>
    </div>
  );
}

function TierCard({ tier }: { tier: TierReadinessAnalysis }) {
  const style = LEVEL_STYLES[tier.level];
  return (
    <div className="glass rounded-2xl p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-primary">
          {TIER_LABEL[tier.tier]}
        </div>
        <ReadinessBadge readiness={tier.readiness} compact />
      </div>
      <div className="mt-2 flex items-baseline justify-between">
        <span className="font-display text-2xl font-extrabold tabular-nums">
          {tier.percentage}%
        </span>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${style.chip}`}>
          {style.label}
        </span>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/70">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${tier.percentage}%`, background: style.bar }}
        />
      </div>
      <div className="mt-2 text-[11px] font-semibold text-muted-foreground tabular-nums">
        {tier.correct} correct · {tier.incorrect} incorrect · {tier.skipped} skipped
      </div>
    </div>
  );
}

// ---------------- Chips ----------------
function ChipList({
  title,
  items,
  tone,
  empty,
}: {
  title: string;
  items: string[];
  tone: "strong" | "weak";
  empty: string;
}) {
  const chipCls =
    tone === "strong"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : "bg-amber-50 text-amber-800 border-amber-200";
  return (
    <div className="rounded-2xl bg-white/60 p-4">
      <div className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
        {tone === "strong" ? (
          <CheckCircle2 className="h-3.5 w-3.5" />
        ) : (
          <AlertTriangle className="h-3.5 w-3.5" />
        )}
        {title}
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">{empty}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {items.map((it) => (
            <span
              key={it}
              className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold ${chipCls}`}
            >
              {it}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------- Readiness badge ----------------
const READINESS_STYLES: Record<
  SubjectReadiness,
  { label: string; chip: string }
> = {
  ready: { label: "Ready", chip: "bg-emerald-100 text-emerald-700 border-emerald-200" },
  needs_reinforcement: {
    label: "Needs Reinforcement",
    chip: "bg-amber-100 text-amber-800 border-amber-200",
  },
  needs_foundation: {
    label: "Needs Foundation",
    chip: "bg-rose-100 text-rose-700 border-rose-200",
  },
};

function ReadinessBadge({
  readiness,
  compact = false,
}: {
  readiness: SubjectReadiness;
  compact?: boolean;
}) {
  const s = READINESS_STYLES[readiness];
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border font-bold uppercase tracking-wider ${
        compact ? "px-2 py-0.5 text-[9px]" : "px-2.5 py-1 text-[10px]"
      } ${s.chip}`}
    >
      {s.label}
    </span>
  );
}

// ---------------- Metadata tile ----------------
function MetaTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/70 p-3">
      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="mt-0.5 truncate text-sm font-bold" title={value}>
        {value}
      </div>
    </div>
  );
}

// ---------------- utils ----------------
function formatDuration(totalSec: number): string {
  if (!totalSec || totalSec <= 0) return "—";
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (m === 0) return `${s}s`;
  return `${m}m ${s}s`;
}
