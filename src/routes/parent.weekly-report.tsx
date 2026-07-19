import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { AppLayout } from "@/components/AppLayout";
import {
  Clock,
  BookOpen,
  Trophy,
  AlertTriangle,
  TrendingUp,
  MessageSquareQuote,
  Target,
  Sparkles,
  Download,
  Share2,
  ArrowLeft,
  CheckCircle2,
  Calendar,
} from "lucide-react";
import { useRef, useState } from "react";

export const Route = createFileRoute("/parent/weekly-report")({
  beforeLoad: () => { throw redirect({ to: "/dashboard" }); },
  head: () => ({
    meta: [
      { title: "Weekly Report — Edurance" },
      {
        name: "description",
        content:
          "Your child's weekly learning report — time spent, lessons completed, mastered concepts and next week's goal.",
      },
    ],
  }),
  component: () => (<AuthGuard><WeeklyReport /></AuthGuard>),
});

// -------------------- Placeholder data --------------------
const report = {
  studentName: "Student",
  grade: "Grade 7 · CBSE",
  avatar: "🦊",
  weekLabel: "Week of Mar 3 – Mar 9, 2026",
  reportId: "WR-2026-10",
  learningTimeMins: 214, // 3h 34m
  learningTimeGoalMins: 240,
  lessonsCompleted: 6,
  lessonsPlanned: 7,
  conceptsMastered: 9,
  weakAreas: [
    { name: "Balancing Chemical Equations", accuracy: 52 },
    { name: "Fraction Word Problems", accuracy: 58 },
    { name: "Photosynthesis — Light Reaction", accuracy: 61 },
  ],
  mastered: [
    "Linear Equations",
    "Cell Structure",
    "Force & Motion",
    "Decimals",
    "Simple Interest",
    "Adjectives",
    "Adverbs",
    "Areas of Triangles",
    "The Water Cycle",
  ],
  improvementPercent: 36,
  diagnosticScore: 48,
  assessmentScore: 84,
  streakDays: 7,
  xpEarned: 640,
  coinsEarned: 120,
  dailyMinutes: [22, 38, 41, 28, 35, 20, 30],
  teacherRecommendation:
    "Your child is showing excellent progress in Mathematics and Science this week. Encourage a little extra time on chemical equations — a short 15-minute practice session on Monday and Wednesday will make a big difference. Keep celebrating small wins!",
  teacherName: "Ms. Priya Rao",
  teacherTitle: "Class Mentor",
  nextWeekGoal:
    "Complete Chapter 4 (Chemical Reactions) and take the concept quiz. Target: 30 minutes of daily practice.",
  motivationalMessage:
    "You’re on a 7-day streak! Every question you solve makes you stronger. Keep shining — we’re proud of you! ✨",
};


const dayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// -------------------- UI helpers --------------------
function formatMins(m: number) {
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h > 0 ? `${h}h ${r}m` : `${r}m`;
}

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  tint,
}: {
  icon: typeof Clock;
  label: string;
  value: string;
  hint?: string;
  tint: string;
}) {
  return (
    <div className="glass rounded-3xl p-4">
      <div className="flex items-center gap-3">
        <span
          className="grid h-11 w-11 place-items-center rounded-2xl text-white shadow-md"
          style={{ background: `var(--${tint})` }}
        >
          <Icon className="h-5 w-5" strokeWidth={2.5} />
        </span>
        <div className="min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {label}
          </div>
          <div className="font-display text-xl font-extrabold text-foreground">
            {value}
          </div>
        </div>
      </div>
      {hint && (
        <div className="mt-2 text-xs font-medium text-muted-foreground">
          {hint}
        </div>
      )}
    </div>
  );
}

function SectionTitle({
  icon: Icon,
  title,
  subtitle,
}: {
  icon: typeof Clock;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <span
        className="grid h-9 w-9 place-items-center rounded-2xl text-white shadow-md"
        style={{ background: "var(--gradient-hero)" }}
      >
        <Icon className="h-4.5 w-4.5" strokeWidth={2.5} />
      </span>
      <div>
        <div className="font-display text-lg font-extrabold text-foreground">
          {title}
        </div>
        {subtitle && (
          <div className="text-xs font-medium text-muted-foreground">
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}

// -------------------- Screen --------------------
function WeeklyReport() {
  const cardRef = useRef<HTMLDivElement>(null);
  const [shareState, setShareState] = useState<"idle" | "sent" | "copied">(
    "idle",
  );

  const timePct = Math.min(
    100,
    Math.round((report.learningTimeMins / report.learningTimeGoalMins) * 100),
  );
  const lessonsPct = Math.round(
    (report.lessonsCompleted / report.lessonsPlanned) * 100,
  );
  const maxDaily = Math.max(...report.dailyMinutes);

  async function handleDownloadPdf() {
    // Placeholder PDF: use browser print-to-PDF on the report card.
    window.print();
  }

  async function handleShare() {
    const shareText = `📊 Edurance Weekly Report — ${report.studentName}
Week: ${report.weekLabel}
⏱ Learning Time: ${formatMins(report.learningTimeMins)}
📚 Lessons Completed: ${report.lessonsCompleted}/${report.lessonsPlanned}
🏆 Concepts Mastered: ${report.conceptsMastered}
📈 Improvement: +${report.improvementPercent}% (from ${report.diagnosticScore}% → ${report.assessmentScore}%)
🎯 Next Week Goal: ${report.nextWeekGoal}`;

    const nav = window.navigator as Navigator & {
      share?: (data: { title: string; text: string }) => Promise<void>;
    };

    try {
      if (nav.share) {
        await nav.share({
          title: `Weekly Report — ${report.studentName}`,
          text: shareText,
        });
        setShareState("sent");
      } else {
        await navigator.clipboard.writeText(shareText);
        setShareState("copied");
      }
    } catch {
      // user cancelled or clipboard blocked — silent
      return;
    }
    setTimeout(() => setShareState("idle"), 2500);
  }

  return (
    <AppLayout>
      {/* Print styles: only the report card prints */}
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #weekly-report-card, #weekly-report-card * { visibility: visible !important; }
          #weekly-report-card { position: absolute; inset: 0; margin: 0; box-shadow: none !important; }
          .no-print { display: none !important; }
        }
      `}</style>

      {/* Top actions */}
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/parent"
          className="glass flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-foreground/80 hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Parent Dashboard
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleShare}
            className="glass flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold text-foreground hover:-translate-y-0.5 transition-transform"
          >
            <Share2 className="h-4 w-4" />
            {shareState === "sent"
              ? "Shared!"
              : shareState === "copied"
                ? "Copied to clipboard"
                : "Share Report"}
          </button>
          <button
            onClick={handleDownloadPdf}
            className="flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold text-primary-foreground shadow-lg hover:-translate-y-0.5 transition-transform"
            style={{ background: "var(--gradient-button)" }}
          >
            <Download className="h-4 w-4" />
            Download PDF
          </button>
        </div>
      </div>

      {/* Report Card */}
      <div
        id="weekly-report-card"
        ref={cardRef}
        className="glass floating relative overflow-hidden rounded-[2rem] p-5 sm:p-8"
      >
        {/* Decorative header background */}
        <div
          className="absolute inset-x-0 top-0 h-40"
          style={{ background: "var(--gradient-hero)" }}
        />
        <div
          className="absolute inset-x-0 top-0 h-40 opacity-30"
          style={{
            background:
              "radial-gradient(circle at 20% 20%, white, transparent 55%)",
          }}
        />

        {/* Header */}
        <div className="relative flex flex-wrap items-start justify-between gap-4 text-white">
          <div className="flex items-center gap-4">
            <div className="grid h-16 w-16 place-items-center rounded-3xl bg-white/25 text-3xl ring-2 ring-white/40 backdrop-blur">
              {report.avatar}
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.2em] opacity-90">
                Edurance · Weekly Report
              </div>
              <div className="font-display text-2xl font-extrabold sm:text-3xl">
                {report.studentName}
              </div>
              <div className="text-sm font-semibold opacity-90">
                {report.grade}
              </div>
            </div>
          </div>
          <div className="rounded-2xl bg-white/20 px-4 py-2 text-right backdrop-blur">
            <div className="flex items-center justify-end gap-1.5 text-[11px] font-bold uppercase tracking-wider opacity-90">
              <Calendar className="h-3.5 w-3.5" />
              This week
            </div>
            <div className="text-sm font-bold">{report.weekLabel}</div>
            <div className="text-[10px] font-semibold opacity-80">
              Report ID · {report.reportId}
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="relative mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard
            icon={Clock}
            tint="mint"
            label="Learning Time"
            value={formatMins(report.learningTimeMins)}
            hint={`${timePct}% of ${formatMins(report.learningTimeGoalMins)} goal`}
          />
          <StatCard
            icon={BookOpen}
            tint="coin"
            label="Lessons Completed"
            value={`${report.lessonsCompleted}/${report.lessonsPlanned}`}
            hint={`${lessonsPct}% of weekly plan`}
          />
          <StatCard
            icon={Trophy}
            tint="xp"
            label="Concepts Mastered"
            value={String(report.conceptsMastered)}
            hint={`+${report.xpEarned} XP · +${report.coinsEarned} coins`}
          />
          <StatCard
            icon={TrendingUp}
            tint="streak"
            label="Improvement"
            value={`+${report.improvementPercent}%`}
            hint={`${report.diagnosticScore}% → ${report.assessmentScore}%`}
          />
        </div>

        {/* Daily learning chart + Improvement */}
        <div className="relative mt-6 grid gap-4 lg:grid-cols-3">
          <div className="glass rounded-3xl p-5 lg:col-span-2">
            <SectionTitle
              icon={Clock}
              title="Daily learning time"
              subtitle="Minutes per day this week"
            />
            <div className="mt-4 flex h-40 items-end justify-between gap-2">
              {report.dailyMinutes.map((m, i) => {
                const h = Math.max(8, Math.round((m / maxDaily) * 140));
                return (
                  <div
                    key={i}
                    className="flex flex-1 flex-col items-center gap-2"
                  >
                    <div className="text-[10px] font-bold text-muted-foreground">
                      {m}m
                    </div>
                    <div
                      className="w-full rounded-t-xl shadow-inner"
                      style={{
                        height: `${h}px`,
                        background: "var(--gradient-mint)",
                      }}
                    />
                    <div className="text-[11px] font-semibold text-foreground/70">
                      {dayLabels[i]}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div
            className="relative overflow-hidden rounded-3xl p-5 text-white shadow-lg"
            style={{ background: "var(--gradient-hero)" }}
          >
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] opacity-90">
              Before vs After
            </div>
            <div className="mt-2 font-display text-4xl font-extrabold">
              +{report.improvementPercent}%
            </div>
            <div className="mt-1 text-sm font-semibold opacity-90">
              improvement this week
            </div>
            <div className="mt-4 space-y-2 text-sm">
              <div className="flex items-center justify-between rounded-2xl bg-white/15 px-3 py-2 backdrop-blur">
                <span>Diagnostic</span>
                <span className="font-bold">{report.diagnosticScore}%</span>
              </div>
              <div className="flex items-center justify-between rounded-2xl bg-white/25 px-3 py-2 backdrop-blur">
                <span>Assessment</span>
                <span className="font-bold">{report.assessmentScore}%</span>
              </div>
            </div>
          </div>
        </div>

        {/* Mastered + Weak areas */}
        <div className="relative mt-6 grid gap-4 lg:grid-cols-2">
          <div className="glass rounded-3xl p-5">
            <SectionTitle
              icon={CheckCircle2}
              title="Concepts mastered"
              subtitle={`${report.mastered.length} strong areas this week`}
            />
            <div className="flex flex-wrap gap-2">
              {report.mastered.map((c) => (
                <span
                  key={c}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-primary-foreground shadow-sm"
                  style={{ background: "var(--gradient-mint)" }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {c}
                </span>
              ))}
            </div>
          </div>

          <div className="glass rounded-3xl p-5">
            <SectionTitle
              icon={AlertTriangle}
              title="Areas to practice"
              subtitle="A little focus here will unlock big wins"
            />
            <ul className="space-y-3">
              {report.weakAreas.map((w) => (
                <li key={w.name}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="font-semibold text-foreground">
                      {w.name}
                    </span>
                    <span className="font-bold text-foreground/70">
                      {w.accuracy}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-foreground/10">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${w.accuracy}%`,
                        background:
                          "linear-gradient(90deg, var(--streak), var(--xp))",
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Teacher recommendation */}
        <div className="relative mt-6 glass rounded-3xl p-5">
          <SectionTitle
            icon={MessageSquareQuote}
            title="Teacher's recommendation"
            subtitle={`${report.teacherName} · ${report.teacherTitle}`}
          />
          <p className="text-sm leading-relaxed text-foreground/85">
            “{report.teacherRecommendation}”
          </p>
        </div>

        {/* Next week goal + Motivation */}
        <div className="relative mt-6 grid gap-4 lg:grid-cols-2">
          <div className="glass rounded-3xl p-5">
            <SectionTitle
              icon={Target}
              title="Next week's goal"
              subtitle="What we're working towards"
            />
            <p className="text-sm font-medium text-foreground/85">
              {report.nextWeekGoal}
            </p>
          </div>

          <div
            className="relative overflow-hidden rounded-3xl p-5 text-primary-foreground shadow-lg"
            style={{ background: "var(--gradient-button)" }}
          >
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] opacity-90">
              <Sparkles className="h-4 w-4" />
              A message for {report.studentName.split(" ")[0]}
            </div>
            <p className="mt-3 font-display text-lg font-extrabold leading-snug">
              {report.motivationalMessage}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="relative mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-foreground/10 pt-4 text-[11px] font-semibold text-muted-foreground">
          <span>Edurance · Weekly Parent Report</span>
          <span>
            Generated on {new Date().toLocaleDateString()} · Placeholder data
          </span>
        </div>
      </div>
    </AppLayout>
  );
}
