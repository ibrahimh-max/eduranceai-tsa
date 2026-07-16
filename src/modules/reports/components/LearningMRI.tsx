// Learning MRI Report — presentation only. All data comes from the report
// generator (`@/modules/reports/generator`).

import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  Award,
  BookOpen,
  Brain,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Compass,
  GraduationCap,
  Rocket,
  RotateCcw,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
} from "lucide-react";
import type {
  BloomStat,
  ConceptStat,
  LearningReport,
  MasteryBand,
  PrescriptionItem,
  RoadmapStep,
} from "../generator";

interface StudentContext {
  studentName: string;
  grade: string | number;
  board: string;
}

export function LearningMRI({
  report,
  student,
}: {
  report: LearningReport;
  student: StudentContext;
}) {
  const generatedDate = new Date(report.generatedAt).toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="animate-fade-in flex flex-col gap-6">
      <ReportHeader student={student} date={generatedDate} />
      <OverallSection report={report} />
      <ConceptAnalysisSection
        strong={report.strong}
        improving={report.improving}
        weak={report.weak}
      />
      <BloomSection bloom={report.bloom} />
      <PrescriptionSection items={report.prescription} />
      <RoadmapSection steps={report.roadmap} />
      <MotivationSection motivation={report.motivation} />
      <BottomActions />
    </div>
  );
}

// ---------------- Header ----------------
function ReportHeader({
  student,
  date,
}: {
  student: StudentContext;
  date: string;
}) {
  return (
    <section className="glass floating relative overflow-hidden rounded-[32px] p-6 sm:p-10">
      <div
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-30 blur-3xl"
        style={{ background: "var(--gradient-hero)" }}
      />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-primary shadow-sm">
            <Sparkles className="h-3.5 w-3.5" />
            Learning MRI Report
          </div>
          <h1 className="mt-3 font-display text-3xl font-extrabold leading-tight sm:text-4xl">
            {student.studentName}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Tag icon={<GraduationCap className="h-3.5 w-3.5" />}>
              Grade {student.grade}
            </Tag>
            <Tag icon={<BookOpen className="h-3.5 w-3.5" />}>{student.board}</Tag>
            <Tag icon={<Calendar className="h-3.5 w-3.5" />}>{date}</Tag>
          </div>
        </div>

        <div
          className="inline-flex shrink-0 items-center gap-2 rounded-2xl px-4 py-3 text-primary-foreground shadow-lg"
          style={{ background: "var(--gradient-button)" }}
        >
          <Award className="h-5 w-5" />
          <div className="leading-tight">
            <div className="text-[10px] font-bold uppercase tracking-wider opacity-90">
              Status
            </div>
            <div className="text-sm font-bold">Diagnostic Complete</div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Tag({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
      {icon}
      {children}
    </span>
  );
}

// ---------------- Overall performance ----------------
function OverallSection({ report }: { report: LearningReport }) {
  const accuracyPct = Math.round(report.overallAccuracy * 100);
  const completionPct = Math.round(report.diagnosticCompletion * 100);
  const avgSec = Math.round(report.avgTimePerQuestionSec);

  return (
    <Section
      eyebrow="Section 2"
      title="Overall Performance"
      subtitle="A single, honest snapshot of how the diagnostic went."
    >
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <RingCard
          label="Overall Learning Score"
          value={`${report.overallScore}`}
          suffix="/100"
          percent={report.overallScore}
          gradientId="ringScore"
          from="#7c3aed"
          to="#22d3ee"
        />
        <RingCard
          label="Diagnostic Completion"
          value={`${completionPct}%`}
          percent={completionPct}
          gradientId="ringComplete"
          from="#f97316"
          to="#facc15"
        />
        <RingCard
          label="Average Accuracy"
          value={`${accuracyPct}%`}
          percent={accuracyPct}
          gradientId="ringAcc"
          from="#10b981"
          to="#84cc16"
        />
        <StatCard
          icon={<CheckCircle2 className="h-5 w-5" />}
          label="Concepts Mastered"
          value={report.conceptsMastered}
        />
        <StatCard
          icon={<Target className="h-5 w-5" />}
          label="Concepts to Improve"
          value={report.conceptsNeedingImprovement}
        />
        <StatCard
          icon={<Timer className="h-5 w-5" />}
          label="Avg Time / Question"
          value={`${avgSec}s`}
        />
      </div>
    </Section>
  );
}

function RingCard({
  label,
  value,
  suffix,
  percent,
  gradientId,
  from,
  to,
}: {
  label: string;
  value: string;
  suffix?: string;
  percent: number;
  gradientId: string;
  from: string;
  to: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const dash = (clamped / 100) * 264;
  return (
    <div className="glass flex items-center gap-4 rounded-3xl p-5">
      <div className="relative h-24 w-24 shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          <circle
            cx="50"
            cy="50"
            r="42"
            strokeWidth="10"
            className="fill-none stroke-white/70"
          />
          <circle
            cx="50"
            cy="50"
            r="42"
            strokeWidth="10"
            strokeLinecap="round"
            className="fill-none"
            stroke={`url(#${gradientId})`}
            strokeDasharray={`${dash} 264`}
            style={{ transition: "stroke-dasharray 900ms ease" }}
          />
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={from} />
              <stop offset="100%" stopColor={to} />
            </linearGradient>
          </defs>
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <div className="text-center leading-none">
            <div className="font-display text-2xl font-extrabold tabular-nums">
              {value}
            </div>
            {suffix && (
              <div className="text-[10px] font-bold text-muted-foreground">
                {suffix}
              </div>
            )}
          </div>
        </div>
      </div>
      <div>
        <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
          Score
        </div>
        <div className="mt-0.5 text-sm font-bold">{label}</div>
      </div>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string | number;
}) {
  return (
    <div className="glass flex items-center gap-4 rounded-3xl p-5">
      <span
        className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow"
        style={{ background: "var(--gradient-button)" }}
      >
        {icon}
      </span>
      <div>
        <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
          {label}
        </div>
        <div className="mt-0.5 font-display text-2xl font-extrabold tabular-nums">
          {value}
        </div>
      </div>
    </div>
  );
}

// ---------------- Concept analysis ----------------
function ConceptAnalysisSection({
  strong,
  improving,
  weak,
}: {
  strong: ConceptStat[];
  improving: ConceptStat[];
  weak: ConceptStat[];
}) {
  return (
    <Section
      eyebrow="Section 3"
      title="Concept Analysis"
      subtitle="Every concept, grouped by how confidently you handled it."
    >
      <div className="flex flex-col gap-5">
        <ConceptGroup
          emoji="🟢"
          title="Strong Concepts"
          subtitle="Confident and consistent"
          items={strong}
          band="strong"
        />
        <ConceptGroup
          emoji="🟡"
          title="Improving Concepts"
          subtitle="Almost there — a little practice will do it"
          items={improving}
          band="improving"
        />
        <ConceptGroup
          emoji="🔴"
          title="Weak Concepts"
          subtitle="These will be the biggest wins to focus on"
          items={weak}
          band="weak"
        />
      </div>
    </Section>
  );
}

function ConceptGroup({
  emoji,
  title,
  subtitle,
  items,
  band,
}: {
  emoji: string;
  title: string;
  subtitle: string;
  items: ConceptStat[];
  band: MasteryBand;
}) {
  return (
    <div className="glass rounded-3xl p-5 sm:p-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="text-2xl leading-none">{emoji}</div>
          <h3 className="mt-2 font-display text-lg font-bold sm:text-xl">
            {title}
          </h3>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
        <span className="glass rounded-full px-3 py-1 text-xs font-bold text-muted-foreground">
          {items.length} concept{items.length === 1 ? "" : "s"}
        </span>
      </div>
      {items.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-white/60 p-4 text-sm text-muted-foreground">
          Nothing here yet.
        </p>
      ) : (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {items.map((c) => (
            <ConceptCard key={c.conceptId} stat={c} band={band} />
          ))}
        </div>
      )}
    </div>
  );
}

function bandStyles(band: MasteryBand): { ring: string; chip: string } {
  if (band === "strong")
    return {
      ring: "ring-emerald-300",
      chip: "bg-emerald-400 text-white",
    };
  if (band === "improving")
    return {
      ring: "ring-amber-300",
      chip: "bg-amber-400 text-white",
    };
  return {
    ring: "ring-rose-300",
    chip: "bg-rose-400 text-white",
  };
}

function ConceptCard({ stat, band }: { stat: ConceptStat; band: MasteryBand }) {
  const styles = bandStyles(band);
  const accuracyPct = Math.round(stat.accuracy * 100);
  const confidencePct = Math.round(stat.confidence * 100);
  return (
    <div className={`rounded-3xl bg-white/85 p-5 shadow-md ring-2 ${styles.ring}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="truncate text-base font-bold">{stat.conceptName}</h4>
          <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {stat.dominantBloom}
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-[11px] font-bold ${styles.chip}`}
        >
          {stat.status}
        </span>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <MiniMetric label="Accuracy" value={`${accuracyPct}%`} />
        <MiniMetric label="Avg Time" value={`${Math.round(stat.avgTimeSec)}s`} />
        <MiniMetric label="Confidence" value={`${confidencePct}%`} />
      </div>
    </div>
  );
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/70 p-2">
      <div className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="mt-0.5 text-sm font-bold tabular-nums">{value}</div>
    </div>
  );
}

// ---------------- Bloom's Taxonomy ----------------
function BloomSection({ bloom }: { bloom: BloomStat[] }) {
  return (
    <Section
      eyebrow="Section 4"
      title="Bloom's Taxonomy Analysis"
      subtitle="How you performed across levels of thinking."
      icon={<Brain className="h-5 w-5" />}
    >
      <div className="glass flex flex-col gap-4 rounded-3xl p-5 sm:p-6">
        {bloom.map((b) => {
          const pct = Math.round(b.accuracy * 100);
          return (
            <div key={b.level} className="flex flex-col gap-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <div className="text-sm font-bold">{b.label}</div>
                  <p className="text-xs text-muted-foreground">{b.explanation}</p>
                </div>
                <span className="text-xs font-bold text-primary">
                  {b.attempts === 0 ? "—" : `${pct}%`}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/60">
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{
                    width: `${b.attempts === 0 ? 0 : pct}%`,
                    background: "var(--gradient-button)",
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

// ---------------- Prescription ----------------
function PrescriptionSection({ items }: { items: PrescriptionItem[] }) {
  return (
    <Section
      eyebrow="Section 5"
      title="Personalized Learning Prescription"
      subtitle="The 1–3 things to work on next, ordered by impact."
      icon={<ClipboardList className="h-5 w-5" />}
    >
      {items.length === 0 ? (
        <div className="glass rounded-3xl p-6 text-sm text-muted-foreground">
          You&apos;re on top of every concept we tested — new challenges coming
          soon.
        </div>
      ) : (
        <div className="grid gap-3">
          {items.map((it) => (
            <div
              key={it.conceptId}
              className="glass flex flex-col gap-3 rounded-3xl p-5 sm:flex-row sm:items-center"
            >
              <div
                className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow-lg"
                style={{ background: "var(--gradient-button)" }}
              >
                <span className="font-display text-lg font-extrabold">
                  {it.priority}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
                  Priority {it.priority}
                </div>
                <div className="mt-0.5 truncate text-base font-bold">
                  {it.conceptName}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">{it.reason}</p>
                {it.recommendedLectureTitle && (
                  <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1 text-[11px] font-bold text-foreground/80">
                    <BookOpen className="h-3 w-3" />
                    {it.recommendedLectureTitle}
                  </div>
                )}
              </div>
              <div className="glass shrink-0 rounded-2xl px-4 py-3 text-center">
                <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Est. time
                </div>
                <div className="mt-0.5 font-display text-lg font-extrabold tabular-nums">
                  {it.estimatedMinutes} min
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

// ---------------- Roadmap ----------------
function RoadmapSection({ steps }: { steps: RoadmapStep[] }) {
  return (
    <Section
      eyebrow="Section 6"
      title="Learning Roadmap"
      subtitle="The path we recommend, in the order we'll teach it."
      icon={<Compass className="h-5 w-5" />}
    >
      {steps.length === 0 ? (
        <div className="glass rounded-3xl p-6 text-sm text-muted-foreground">
          Roadmap will appear after your first diagnostic.
        </div>
      ) : (
        <div className="glass rounded-3xl p-5 sm:p-6">
          <ol className="flex flex-col gap-2">
            {steps.map((s, i) => (
              <li key={s.conceptId} className="flex flex-col">
                <div className="flex items-center gap-3 rounded-2xl bg-white/85 p-3 shadow-sm">
                  <span
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-xl font-display text-sm font-extrabold text-primary-foreground shadow"
                    style={{ background: "var(--gradient-button)" }}
                  >
                    {s.order}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                    {s.conceptName}
                  </span>
                  <BandDot band={s.band} />
                </div>
                {i < steps.length - 1 && (
                  <span
                    aria-hidden
                    className="ml-4 my-0.5 block h-4 w-0.5 rounded-full bg-primary/30"
                  />
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </Section>
  );
}

function BandDot({ band }: { band: MasteryBand }) {
  const color =
    band === "strong"
      ? "bg-emerald-400"
      : band === "improving"
        ? "bg-amber-400"
        : "bg-rose-400";
  return <span className={`h-2.5 w-2.5 rounded-full ${color}`} />;
}

// ---------------- Motivation ----------------
function MotivationSection({
  motivation,
}: {
  motivation: LearningReport["motivation"];
}) {
  return (
    <section
      className="glass floating relative overflow-hidden rounded-[32px] p-6 sm:p-8"
      style={{ background: "var(--gradient-hero)" }}
    >
      <div className="relative flex items-center gap-4 text-white">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/25 shadow">
          <TrendingUp className="h-6 w-6" />
        </span>
        <div>
          <h3 className="font-display text-2xl font-extrabold">
            {motivation.headline}
          </h3>
          <p className="mt-1 max-w-xl text-sm opacity-95">{motivation.detail}</p>
        </div>
      </div>
    </section>
  );
}

// ---------------- Bottom actions ----------------
function BottomActions() {
  return (
    <section className="flex flex-col gap-3 pb-4 sm:flex-row sm:justify-end">
      <Link
        to="/diagnostic"
        className="glass inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-foreground/80 shadow hover:-translate-y-0.5 hover:shadow-lg"
      >
        <RotateCcw className="h-4 w-4" />
        Retake Diagnostic Later
      </Link>
      <Link
        to="/queue"
        className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
        style={{ background: "var(--gradient-button)" }}
      >
        <Rocket className="h-4 w-4" />
        Start Learning
      </Link>
    </section>
  );
}

// ---------------- Section shell ----------------
function Section({
  eyebrow,
  title,
  subtitle,
  icon,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center gap-3 px-1">
        {icon && (
          <span
            className="grid h-9 w-9 place-items-center rounded-2xl text-primary-foreground shadow"
            style={{ background: "var(--gradient-button)" }}
          >
            {icon}
          </span>
        )}
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
            {eyebrow}
          </div>
          <h2 className="mt-0.5 font-display text-2xl font-bold sm:text-3xl">
            {title}
          </h2>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
      </div>
      {children}
    </section>
  );
}
