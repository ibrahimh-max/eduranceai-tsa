import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { AppLayout } from "@/components/AppLayout";
import {
  TrendingUp,
  Clock,
  Trophy,
  Flame,
  BookOpen,
  Target,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Sparkles,
  Award,
  ArrowRight,
  Calendar,
  BarChart3,
} from "lucide-react";

export const Route = createFileRoute("/parent")({
  beforeLoad: () => { throw redirect({ to: "/dashboard" }); },
  head: () => ({
    meta: [
      { title: "Parent Dashboard — Edurance" },
      {
        name: "description",
        content:
          "See how your child is progressing — weekly time, mastered concepts, streaks and recent improvements.",
      },
    ],
  }),
  component: () => (<AuthGuard><ParentDashboard /></AuthGuard>),
});

// -------------------- Placeholder data --------------------
const student = {
  name: "Student",
  grade: 7,
  board: "CBSE",
  avatar: "🦊",
};


const overview = {
  overallProgress: 62,
  weeklyMinutes: 214,
  weeklyGoalMinutes: 300,
  streakDays: 7,
  conceptsMastered: 12,
  totalConcepts: 22,
  xp: 1240,
  coins: 320,
};

const weeklyActivity = [
  { day: "Mon", minutes: 40 },
  { day: "Tue", minutes: 28 },
  { day: "Wed", minutes: 55 },
  { day: "Thu", minutes: 12 },
  { day: "Fri", minutes: 45 },
  { day: "Sat", minutes: 22 },
  { day: "Sun", minutes: 12 },
];

const masteredConcepts = [
  "Distance",
  "Speed",
  "Photosynthesis",
  "Plant Growth",
  "Fractions",
  "Simple Machines",
];

const weakConcepts = [
  { name: "Acceleration", mastery: 42 },
  { name: "Motion Graphs", mastery: 35 },
  { name: "Force & Friction", mastery: 51 },
];

const completedLessons = [
  { title: "Photosynthesis basics", when: "Yesterday", score: 92 },
  { title: "Measuring motion", when: "2 days ago", score: 88 },
  { title: "Introduction to speed", when: "3 days ago", score: 95 },
];

const upcomingLessons = [
  { title: "Velocity in action", eta: "Today" },
  { title: "Acceleration explained", eta: "Tomorrow" },
  { title: "Motion graphs made easy", eta: "This week" },
];

const roadmap = [
  { name: "Distance", state: "done" },
  { name: "Speed", state: "done" },
  { name: "Velocity", state: "current" },
  { name: "Acceleration", state: "locked" },
  { name: "Motion Graphs", state: "locked" },
] as const;

const improvement = {
  diagnostic: 48,
  assessment: 84,
  strongest: "Speed",
  needsPractice: "Motion Graphs",
};

const assessmentHistory = [
  { title: "Motion — Chapter Quiz", date: "Jul 12", score: 84, delta: +36 },
  { title: "Photosynthesis Check", date: "Jul 8", score: 78, delta: +22 },
  { title: "Fractions Drill", date: "Jul 3", score: 91, delta: +14 },
];

// -------------------- Component --------------------
function ParentDashboard() {
  const weeklyPct = Math.min(
    100,
    Math.round((overview.weeklyMinutes / overview.weeklyGoalMinutes) * 100),
  );
  const masteryPct = Math.round(
    (overview.conceptsMastered / overview.totalConcepts) * 100,
  );
  const maxMinutes = Math.max(...weeklyActivity.map((d) => d.minutes));

  return (
    <AppLayout>
      <div className="flex flex-col gap-8">
        {/* HERO / STUDENT OVERVIEW */}
        <section className="glass floating relative overflow-hidden rounded-[32px] p-6 sm:p-10">
          <div
            className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-30 blur-3xl"
            style={{ background: "var(--gradient-mint)" }}
          />
          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-4">
              <div
                className="grid h-16 w-16 place-items-center rounded-3xl text-3xl shadow-lg ring-2 ring-white"
                style={{ background: "var(--gradient-hero)" }}
              >
                {student.avatar}
              </div>
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-primary shadow-sm">
                  <Sparkles className="h-3.5 w-3.5" /> Parent view
                </div>
                <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
                  {student.name}'s learning
                </h1>
                <div className="mt-1 text-sm text-muted-foreground">
                  Grade {student.grade} · {student.board}
                </div>
              </div>
            </div>

            <Link
              to="/parent/weekly-report"
              className="inline-flex items-center gap-2 self-start rounded-full px-4 py-2 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:-translate-y-0.5"
              style={{ background: "var(--gradient-button)" }}
            >
              <BarChart3 className="h-4 w-4" /> View Weekly Report
              <ArrowRight className="h-4 w-4" />
            </Link>


            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MiniStat icon={TrendingUp} label="Progress" value={`${overview.overallProgress}%`} tint="var(--gradient-hero)" />
              <MiniStat icon={Flame} label="Streak" value={`${overview.streakDays} days`} tint="var(--streak)" />
              <MiniStat icon={Trophy} label="XP" value={overview.xp.toLocaleString()} tint="var(--xp)" />
              <MiniStat icon={Award} label="Mastered" value={`${overview.conceptsMastered}/${overview.totalConcepts}`} tint="var(--gradient-mint)" />
            </div>
          </div>
        </section>

        {/* CURRENT PROGRESS + WEEKLY TIME */}
        <section className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader
              eyebrow="This week"
              title="Learning time"
              icon={Clock}
              trailing={
                <span className="text-sm font-bold text-foreground">
                  {overview.weeklyMinutes} / {overview.weeklyGoalMinutes} min
                </span>
              }
            />
            <div className="mt-4 flex items-end gap-2 sm:gap-3">
              {weeklyActivity.map((d) => {
                const h = Math.max(8, (d.minutes / maxMinutes) * 140);
                return (
                  <div key={d.day} className="flex flex-1 flex-col items-center gap-2">
                    <div className="flex h-[140px] w-full items-end">
                      <div
                        className="w-full rounded-t-xl transition-all"
                        style={{
                          height: `${h}px`,
                          background: "var(--gradient-button)",
                          opacity: d.minutes === 0 ? 0.15 : 1,
                        }}
                        title={`${d.minutes} min`}
                      />
                    </div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {d.day}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/60">
              <div
                className="h-full rounded-full"
                style={{ width: `${weeklyPct}%`, background: "var(--gradient-button)" }}
              />
            </div>
            <div className="mt-2 flex justify-between text-xs font-semibold text-muted-foreground">
              <span>{weeklyPct}% of weekly goal</span>
              <span>Goal: {overview.weeklyGoalMinutes} min</span>
            </div>
          </Card>

          <Card>
            <CardHeader eyebrow="Overall" title="Concept mastery" icon={Target} />
            <div className="mt-4 flex flex-col items-center gap-3">
              <div className="relative h-36 w-36">
                <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                  <circle cx="50" cy="50" r="42" strokeWidth="10" className="fill-none stroke-white/70" />
                  <circle
                    cx="50" cy="50" r="42" strokeWidth="10" strokeLinecap="round"
                    className="fill-none"
                    stroke="url(#pRing)"
                    strokeDasharray={`${(masteryPct / 100) * 264} 264`}
                  />
                  <defs>
                    <linearGradient id="pRing" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#2dd4a8" />
                      <stop offset="100%" stopColor="#73ffb8" />
                    </linearGradient>
                  </defs>
                </svg>
                <div className="absolute inset-0 grid place-items-center">
                  <div className="text-center">
                    <div className="font-display text-3xl font-extrabold tabular-nums">
                      {masteryPct}%
                    </div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      mastered
                    </div>
                  </div>
                </div>
              </div>
              <div className="text-center text-xs text-muted-foreground">
                {overview.conceptsMastered} of {overview.totalConcepts} concepts complete
              </div>
            </div>
          </Card>
        </section>

        {/* MASTERED + WEAK */}
        <section className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader eyebrow="Doing great" title="Concepts mastered" icon={CheckCircle2} />
            <div className="mt-4 flex flex-wrap gap-2">
              {masteredConcepts.map((c) => (
                <span
                  key={c}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1.5 text-xs font-bold text-foreground shadow-sm"
                >
                  <span
                    className="grid h-4 w-4 place-items-center rounded-full text-primary-foreground"
                    style={{ background: "var(--gradient-mint)" }}
                  >
                    <CheckCircle2 className="h-3 w-3" strokeWidth={3} />
                  </span>
                  {c}
                </span>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader eyebrow="Needs practice" title="Weak concepts" icon={AlertTriangle} />
            <ul className="mt-4 flex flex-col gap-3">
              {weakConcepts.map((w) => (
                <li key={w.name}>
                  <div className="flex items-center justify-between text-sm font-semibold">
                    <span>{w.name}</span>
                    <span className="text-muted-foreground">{w.mastery}%</span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-white/60">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${w.mastery}%`,
                        background:
                          "linear-gradient(90deg, #ff8a5c, #ffb26b)",
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </section>

        {/* LESSONS: COMPLETED + UPCOMING */}
        <section className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader eyebrow="Recently finished" title="Completed lessons" icon={BookOpen} />
            <ul className="mt-4 flex flex-col gap-3">
              {completedLessons.map((l) => (
                <li
                  key={l.title}
                  className="flex items-center gap-3 rounded-2xl bg-white/60 p-3"
                >
                  <span
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow-md"
                    style={{ background: "var(--gradient-mint)" }}
                  >
                    <CheckCircle2 className="h-5 w-5" strokeWidth={2.5} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-sm font-bold">
                      {l.title}
                    </div>
                    <div className="text-xs text-muted-foreground">{l.when}</div>
                  </div>
                  <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold text-foreground shadow-sm">
                    {l.score}%
                  </span>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader eyebrow="Coming up" title="Upcoming lessons" icon={Calendar} />
            <ul className="mt-4 flex flex-col gap-3">
              {upcomingLessons.map((l) => (
                <li
                  key={l.title}
                  className="flex items-center gap-3 rounded-2xl bg-white/60 p-3"
                >
                  <span
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-white shadow-md"
                    style={{ background: "var(--gradient-hero)" }}
                  >
                    <BookOpen className="h-5 w-5" strokeWidth={2.5} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-sm font-bold">
                      {l.title}
                    </div>
                    <div className="text-xs text-muted-foreground">{l.eta}</div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground" />
                </li>
              ))}
            </ul>
          </Card>
        </section>

        {/* ROADMAP */}
        <Card>
          <CardHeader eyebrow="Learning journey" title="Current roadmap" icon={Target} />
          <ol className="mt-6 relative flex flex-col gap-3">
            {roadmap.map((r, i) => {
              const done = r.state === "done";
              const current = r.state === "current";
              return (
                <li key={r.name} className="flex items-center gap-3">
                  <span
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow-md ${current ? "animate-pulse-ring" : ""}`}
                    style={{
                      background: done
                        ? "var(--gradient-mint)"
                        : current
                          ? "var(--gradient-button)"
                          : "rgba(120,120,140,0.35)",
                    }}
                  >
                    {done ? (
                      <CheckCircle2 className="h-5 w-5" strokeWidth={2.5} />
                    ) : current ? (
                      <Sparkles className="h-5 w-5" strokeWidth={2.5} />
                    ) : (
                      <Lock className="h-4 w-4" strokeWidth={2.5} />
                    )}
                  </span>
                  <div className="flex-1 rounded-2xl bg-white/60 px-4 py-3">
                    <div className="font-display text-sm font-bold">
                      {i + 1}. {r.name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {done ? "Completed" : current ? "In progress" : "Locked"}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>

        {/* IMPROVEMENT + ASSESSMENT HISTORY */}
        <section className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader eyebrow="Before vs after" title="Recent improvement" icon={TrendingUp} />
            <div className="mt-4 grid grid-cols-3 items-center gap-3">
              <ScorePill label="Diagnostic" value={improvement.diagnostic} tone="muted" />
              <div className="grid place-items-center">
                <div
                  className="rounded-full px-3 py-1 text-xs font-bold text-primary-foreground shadow-md"
                  style={{ background: "var(--gradient-mint)" }}
                >
                  +{improvement.assessment - improvement.diagnostic}%
                </div>
              </div>
              <ScorePill label="Assessment" value={improvement.assessment} tone="primary" />
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-white/60 p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Strongest improvement
                </div>
                <div className="mt-1 font-display text-sm font-bold">
                  {improvement.strongest}
                </div>
              </div>
              <div className="rounded-2xl bg-white/60 p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Needs more practice
                </div>
                <div className="mt-1 font-display text-sm font-bold">
                  {improvement.needsPractice}
                </div>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader eyebrow="History" title="Assessment history" icon={BarChart3} />
            <ul className="mt-4 flex flex-col gap-3">
              {assessmentHistory.map((a) => (
                <li
                  key={a.title}
                  className="flex items-center gap-3 rounded-2xl bg-white/60 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-sm font-bold">
                      {a.title}
                    </div>
                    <div className="text-xs text-muted-foreground">{a.date}</div>
                  </div>
                  <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold shadow-sm">
                    {a.score}%
                  </span>
                  <span
                    className="rounded-full px-2.5 py-1 text-xs font-bold text-white shadow-sm"
                    style={{
                      background:
                        a.delta >= 0
                          ? "var(--gradient-mint)"
                          : "linear-gradient(90deg,#ff8a5c,#ffb26b)",
                    }}
                  >
                    {a.delta >= 0 ? "+" : ""}
                    {a.delta}%
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </section>

        {/* CTA */}
        <section className="glass floating flex flex-col items-center gap-3 rounded-[28px] p-6 text-center sm:p-8">
          <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
            Keep the momentum
          </div>
          <h2 className="font-display text-2xl font-bold sm:text-3xl">
            {student.name} is improving beautifully 🎉
          </h2>
          <p className="max-w-md text-sm text-muted-foreground">
            Encourage another short session today to keep the {overview.streakDays}-day streak alive.
          </p>
          <Link
            to="/dashboard"
            className="mt-2 inline-flex items-center gap-2 rounded-2xl px-5 py-3 font-display text-sm font-bold text-primary-foreground shadow-lg transition-all hover:-translate-y-0.5"
            style={{ background: "var(--gradient-button)" }}
          >
            Open student dashboard
            <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      </div>
    </AppLayout>
  );
}

// -------------------- UI helpers --------------------
function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`glass floating rounded-[28px] p-6 sm:p-7 ${className}`}>{children}</div>
  );
}

function CardHeader({
  eyebrow,
  title,
  icon: Icon,
  trailing,
}: {
  eyebrow: string;
  title: string;
  icon: typeof Target;
  trailing?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-center gap-3">
        <span
          className="grid h-10 w-10 place-items-center rounded-2xl text-white shadow-md"
          style={{ background: "var(--gradient-hero)" }}
        >
          <Icon className="h-5 w-5" strokeWidth={2.5} />
        </span>
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
            {eyebrow}
          </div>
          <div className="font-display text-lg font-bold sm:text-xl">{title}</div>
        </div>
      </div>
      {trailing}
    </div>
  );
}

function MiniStat({
  icon: Icon,
  label,
  value,
  tint,
}: {
  icon: typeof Trophy;
  label: string;
  value: string;
  tint: string;
}) {
  return (
    <div className="glass flex items-center gap-3 rounded-2xl px-3 py-2.5 shadow-sm">
      <span
        className="grid h-9 w-9 place-items-center rounded-xl text-white"
        style={{ background: tint }}
      >
        <Icon className="h-4 w-4" strokeWidth={2.75} />
      </span>
      <div className="min-w-0">
        <div className="font-display text-base font-extrabold leading-tight">{value}</div>
        <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          {label}
        </div>
      </div>
    </div>
  );
}

function ScorePill({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "muted" | "primary";
}) {
  return (
    <div
      className="flex flex-col items-center rounded-2xl p-3 shadow-sm"
      style={{
        background: tone === "primary" ? "var(--gradient-button)" : "rgba(255,255,255,0.7)",
        color: tone === "primary" ? "white" : "inherit",
      }}
    >
      <div className="text-[10px] font-bold uppercase tracking-wider opacity-80">
        {label}
      </div>
      <div className="font-display text-2xl font-extrabold tabular-nums">{value}%</div>
    </div>
  );
}
