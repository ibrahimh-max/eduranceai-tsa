// Reusable progress components for the Teaching module.
// All values are driven from `useLessonProgress`. No backend.

import { Coins, Flame, Timer, Trophy, CheckCircle2, ListChecks } from "lucide-react";
import { formatLessonTime } from "../progress/useLessonProgress";

/* ---------------- Lesson Progress Bar ---------------- */

export interface LessonProgressBarProps {
  completed: number;
  total: number;
  pct: number;
  label?: string;
}

export function LessonProgressBar({
  completed,
  total,
  pct,
  label = "Lesson Progress",
}: LessonProgressBarProps) {
  return (
    <div>
      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        <span>{label}</span>
        <span className="tabular-nums text-primary">
          {completed} / {total} · {pct}%
        </span>
      </div>
      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-white/60">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${pct}%`, background: "var(--gradient-button)" }}
        />
      </div>
    </div>
  );
}

/* ---------------- Concept Progress ---------------- */

export interface ConceptProgressItem {
  id: string;
  name: string;
  done: boolean;
}

export function ConceptProgress({
  concepts,
  title = "Concepts",
}: {
  concepts: ConceptProgressItem[];
  title?: string;
}) {
  const done = concepts.filter((c) => c.done).length;
  return (
    <div className="glass rounded-3xl p-4">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-bold">{title}</h4>
        <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
          {done} / {concepts.length}
        </span>
      </div>
      <ul className="mt-3 flex flex-col gap-1.5">
        {concepts.map((c) => (
          <li
            key={c.id}
            className={`flex items-center gap-2 rounded-2xl px-3 py-1.5 text-xs font-semibold ${
              c.done ? "bg-emerald-500/15 text-emerald-700" : "bg-white/70 text-foreground/75"
            }`}
          >
            <CheckCircle2
              className={`h-3.5 w-3.5 shrink-0 ${
                c.done ? "text-emerald-500" : "text-foreground/30"
              }`}
            />
            <span className="min-w-0 truncate">{c.name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- Learning Streak Card ---------------- */

export function LearningStreakCard({ streak }: { streak: number }) {
  return (
    <div
      className="flex items-center gap-3 rounded-3xl p-4 text-white shadow-md"
      style={{ background: "var(--gradient-hero)" }}
    >
      <div className="grid h-11 w-11 place-items-center rounded-2xl bg-white/20">
        <Flame className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <div className="text-[10px] font-bold uppercase tracking-wider opacity-80">
          Learning Streak
        </div>
        <div className="font-display text-xl font-extrabold">
          {streak} <span className="text-xs font-bold opacity-80">days</span>
        </div>
      </div>
    </div>
  );
}

/* ---------------- XP Counter ---------------- */

export function XPCounter({ xp, coins }: { xp: number; coins: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 shadow-sm">
        <span
          className="grid h-6 w-6 place-items-center rounded-full text-white"
          style={{ backgroundColor: "var(--xp)" }}
        >
          <Trophy className="h-3.5 w-3.5" strokeWidth={2.5} />
        </span>
        <span className="text-xs font-bold tabular-nums">
          {xp}
          <span className="ml-0.5 text-[10px] font-semibold text-muted-foreground">
            XP
          </span>
        </span>
      </span>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 shadow-sm">
        <span
          className="grid h-6 w-6 place-items-center rounded-full text-white"
          style={{ backgroundColor: "var(--coin)" }}
        >
          <Coins className="h-3.5 w-3.5" strokeWidth={2.5} />
        </span>
        <span className="text-xs font-bold tabular-nums">
          {coins}
          <span className="ml-0.5 text-[10px] font-semibold text-muted-foreground">
            Coins
          </span>
        </span>
      </span>
    </div>
  );
}

/* ---------------- Lesson Timer ---------------- */

export function LessonTimer({
  seconds,
  running,
}: {
  seconds: number;
  running: boolean;
}) {
  return (
    <div className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 shadow-sm">
      <span
        className={`grid h-6 w-6 place-items-center rounded-full text-primary-foreground ${
          running ? "animate-pulse" : ""
        }`}
        style={{ background: "var(--gradient-button)" }}
      >
        <Timer className="h-3.5 w-3.5" strokeWidth={2.5} />
      </span>
      <span className="text-xs font-bold tabular-nums">
        {formatLessonTime(seconds)}
        <span className="ml-0.5 text-[10px] font-semibold text-muted-foreground">
          Time
        </span>
      </span>
    </div>
  );
}

/* ---------------- Activity Counter ---------------- */

export function ActivityCounter({
  completed,
  total,
}: {
  completed: number;
  total: number;
}) {
  const remaining = Math.max(0, total - completed);
  return (
    <div className="glass rounded-3xl p-4">
      <div className="flex items-center gap-3">
        <div
          className="grid h-10 w-10 place-items-center rounded-2xl text-primary-foreground shadow-md"
          style={{ background: "var(--gradient-button)" }}
        >
          <ListChecks className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Activities
          </div>
          <div className="font-display text-base font-extrabold">
            {completed} done · {remaining} left
          </div>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-1">
        {Array.from({ length: total }).map((_, i) => (
          <span
            key={i}
            className={`h-1.5 flex-1 rounded-full ${
              i < completed ? "bg-emerald-500" : "bg-primary/20"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
