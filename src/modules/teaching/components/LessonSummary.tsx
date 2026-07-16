// Lesson Summary — celebratory recap shown after a lesson is completed.
// Pure presentation. Data comes from the parent (progress state + lesson).

import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Coins,
  Compass,
  ListChecks,
  PartyPopper,
  RotateCcw,
  Sparkles,
  Trophy,
} from "lucide-react";
import { formatLessonTime } from "../progress/useLessonProgress";
import type { Lesson } from "../data/lessons";

export interface LessonSummaryProps {
  lesson: Lesson;
  timeSpentSec: number;
  completedActivities: number;
  totalActivities: number;
  completionPct: number;
  xp: number;
  coins: number;
  conceptsLearned: string[];
  quickNotes: string;
  hasNext: boolean;
  onContinue: () => void;
  onBackToRoadmap: () => void;
  onRetake: () => void;
}

const ENCOURAGEMENTS = [
  "Brilliant work — you crushed it!",
  "You're building serious mastery.",
  "Every activity done — that's a real streak of focus.",
  "Big step forward. Keep the momentum.",
];

export function LessonSummary({
  lesson,
  timeSpentSec,
  completedActivities,
  totalActivities,
  completionPct,
  xp,
  coins,
  conceptsLearned,
  quickNotes,
  hasNext,
  onContinue,
  onBackToRoadmap,
  onRetake,
}: LessonSummaryProps) {
  const encouragement =
    ENCOURAGEMENTS[Math.floor(Math.random() * ENCOURAGEMENTS.length)];

  return (
    <div className="animate-fade-in flex flex-col gap-6">
      {/* Hero */}
      <section
        className="glass floating relative overflow-hidden rounded-[32px] p-6 text-white sm:p-8"
        style={{ background: "var(--gradient-hero)" }}
      >
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/20 blur-3xl" />
        <div className="relative flex flex-col gap-4">
          <div className="inline-flex w-fit items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em]">
            <PartyPopper className="h-3.5 w-3.5" />
            Lesson Complete
          </div>
          <h1 className="font-display text-3xl font-extrabold leading-tight sm:text-4xl">
            {lesson.conceptName}
          </h1>
          <p className="max-w-xl text-sm opacity-90 sm:text-base">
            {encouragement}
          </p>
          <div className="mt-1 flex flex-wrap gap-2">
            <HeroChip icon={<Clock className="h-3.5 w-3.5" />}>
              {formatLessonTime(timeSpentSec)} spent
            </HeroChip>
            <HeroChip icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
              {completionPct}% complete
            </HeroChip>
            <HeroChip icon={<ListChecks className="h-3.5 w-3.5" />}>
              {completedActivities}/{totalActivities} activities
            </HeroChip>
          </div>
        </div>
      </section>

      {/* Stats grid */}
      <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard
          label="XP Earned"
          value={xp}
          suffix="XP"
          icon={<Trophy className="h-5 w-5" />}
          bg="var(--xp)"
        />
        <StatCard
          label="Coins Earned"
          value={coins}
          suffix="Coins"
          icon={<Coins className="h-5 w-5" />}
          bg="var(--coin)"
        />
        <StatCard
          label="Time Spent"
          value={formatLessonTime(timeSpentSec)}
          icon={<Clock className="h-5 w-5" />}
          bg="var(--gradient-button)"
        />
        <StatCard
          label="Activities"
          value={`${completedActivities}/${totalActivities}`}
          icon={<ListChecks className="h-5 w-5" />}
          bg="var(--gradient-button)"
        />
      </section>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {/* Concepts Learned */}
        <div className="glass rounded-3xl p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <div
              className="grid h-10 w-10 place-items-center rounded-2xl text-primary-foreground shadow-md"
              style={{ background: "var(--gradient-button)" }}
            >
              <Sparkles className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold">Concepts You Learned</h3>
          </div>
          <ul className="mt-3 flex flex-col gap-2">
            {conceptsLearned.map((c) => (
              <li
                key={c}
                className="flex items-start gap-2 rounded-2xl bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-700"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <span>{c}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Key Insights */}
        <div className="glass rounded-3xl p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <div
              className="grid h-10 w-10 place-items-center rounded-2xl text-white shadow-md"
              style={{ background: "var(--gradient-plant)" }}
            >
              <BookOpen className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold">Key Insights</h3>
          </div>
          <ul className="mt-3 flex flex-col gap-2">
            {lesson.keyTakeaways.map((s) => (
              <li
                key={s}
                className="flex items-start gap-2 rounded-2xl bg-white/70 px-3 py-2 text-sm"
              >
                <span className="mt-0.5 inline-block h-4 w-4 shrink-0 rounded-full bg-emerald-500/20 text-center text-[10px] font-bold leading-4 text-emerald-600">
                  ✓
                </span>
                {s}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Quick Revision Notes */}
      <div className="glass rounded-3xl p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <div
            className="grid h-10 w-10 place-items-center rounded-2xl text-primary-foreground shadow-md"
            style={{ background: "var(--gradient-time)" }}
          >
            <BookOpen className="h-5 w-5" />
          </div>
          <h3 className="text-lg font-bold">Quick Revision Notes</h3>
        </div>
        {quickNotes.trim().length > 0 ? (
          <p className="mt-3 whitespace-pre-wrap rounded-2xl bg-white/70 p-4 text-sm text-foreground/85">
            {quickNotes}
          </p>
        ) : (
          <div className="mt-3 rounded-2xl bg-white/70 p-4 text-sm text-muted-foreground">
            <p className="font-semibold text-foreground/80">
              Revise in 30 seconds:
            </p>
            <ul className="mt-2 list-disc pl-5">
              {lesson.keyTakeaways.slice(0, 3).map((k) => (
                <li key={k}>{k}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Actions */}
      <section className="flex flex-col gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <button
          onClick={onRetake}
          className="glass inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold text-foreground/80 shadow hover:-translate-y-0.5 hover:shadow-lg"
        >
          <RotateCcw className="h-4 w-4" />
          Retake Lesson
        </button>
        <button
          onClick={onBackToRoadmap}
          className="glass inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold text-foreground/80 shadow hover:-translate-y-0.5 hover:shadow-lg"
        >
          <Compass className="h-4 w-4" />
          Back to Learning Roadmap
        </button>
        <button
          onClick={onContinue}
          disabled={!hasNext}
          className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02] disabled:opacity-60"
          style={{ background: "var(--gradient-button)" }}
        >
          {hasNext ? "Continue to Next Lesson" : "All lessons complete"}
          <ArrowRight className="h-4 w-4" />
        </button>
      </section>
    </div>
  );
}

function HeroChip({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold">
      {icon}
      {children}
    </span>
  );
}

function StatCard({
  label,
  value,
  suffix,
  icon,
  bg,
}: {
  label: string;
  value: string | number;
  suffix?: string;
  icon: React.ReactNode;
  bg: string;
}) {
  return (
    <div className="glass rounded-3xl p-4">
      <div className="flex items-center gap-3">
        <div
          className="grid h-10 w-10 place-items-center rounded-2xl text-white shadow-md"
          style={{ background: bg }}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {label}
          </div>
          <div className="font-display text-xl font-extrabold tabular-nums">
            {value}
            {suffix ? (
              <span className="ml-1 text-xs font-bold text-muted-foreground">
                {suffix}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
