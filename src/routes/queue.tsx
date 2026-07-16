import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  Compass,
  GraduationCap,
  Lock,
  Play,
  Rocket,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { diagnosticStorage } from "@/modules/diagnostic";
import { generateReport } from "@/modules/reports";
import { buildQueue } from "@/modules/learning";
import type { LectureCard, LectureStatus } from "@/modules/learning";
import type { BloomLevel, Difficulty } from "@/modules/content";

export const Route = createFileRoute("/queue")({
  head: () => ({
    meta: [
      { title: "Learning Roadmap — Edurance" },
      {
        name: "description",
        content:
          "Your personalised learning roadmap — completed, current and upcoming lessons in prerequisite order.",
      },
    ],
  }),
  component: QueuePage,
});

function QueuePage() {
  const navigate = useNavigate();
  const stored = useMemo(() => diagnosticStorage.load(), []);
  const report = useMemo(
    () => (stored ? generateReport(stored.answers) : null),
    [stored],
  );
  const queue = useMemo(() => (report ? buildQueue(report) : null), [report]);
  const [preparing, setPreparing] = useState(true);

  useEffect(() => {
    if (!stored) {
      navigate({ to: "/diagnostic" });
      return;
    }
    const t = window.setTimeout(() => setPreparing(false), 600);
    return () => window.clearTimeout(t);
  }, [stored, navigate]);

  if (!queue || preparing) {
    return (
      <AppLayout>
        <PreparingScreen />
      </AppLayout>
    );
  }

  const totalMinutes = queue.cards.reduce((s, c) => s + c.durationMin, 0);
  const remainingMinutes = queue.cards
    .filter((c) => c.status !== "completed")
    .reduce((s, c) => s + c.durationMin, 0);
  const completed = queue.cards.filter((c) => c.status === "completed").length;
  const currentCard = queue.cards.find((c) => c.id === queue.currentLectureId);
  const overallPct =
    queue.cards.length === 0
      ? 0
      : Math.round((completed / queue.cards.length) * 100);
  const conceptPct =
    queue.cards.length === 0
      ? 0
      : Math.round(
          queue.cards.reduce((s, c) => s + c.completionPct, 0) /
            queue.cards.length,
        );
  const allDone = completed === queue.cards.length && queue.cards.length > 0;

  const startLearning = () => {
    if (currentCard) {
      navigate({
        to: "/teaching",
        search: { lecture: currentCard.conceptId },
      });
    }
  };

  const openLecture = (card: LectureCard) => {
    if (card.status === "locked") return;
    navigate({ to: "/teaching", search: { lecture: card.conceptId } });
  };

  return (
    <AppLayout>
      <div className="animate-fade-in flex flex-col gap-6">
        {/* Header */}
        <section className="glass floating relative overflow-hidden rounded-[32px] p-6 sm:p-8">
          <div
            className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-30 blur-3xl"
            style={{ background: "var(--gradient-hero)" }}
          />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-primary shadow-sm">
                <Sparkles className="h-3.5 w-3.5" />
                Your Learning Journey
              </div>
              <h1 className="mt-3 font-display text-3xl font-extrabold leading-tight sm:text-4xl">
                Learning Roadmap
              </h1>
              <p className="mt-2 max-w-lg text-sm text-muted-foreground">
                Every lesson is stitched together from your Learning MRI — in
                prerequisite order, one clean step at a time.
              </p>
            </div>
            <button
              onClick={startLearning}
              disabled={!currentCard || allDone}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02] disabled:opacity-60"
              style={{ background: "var(--gradient-button)" }}
            >
              <Rocket className="h-4 w-4" />
              {completed === 0 ? "Start Learning" : "Resume Learning"}
            </button>
          </div>

          {/* Overall progress bar */}
          <div className="relative mt-6">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              <span>Overall Learning Progress</span>
              <span className="tabular-nums text-primary">
                {completed} / {queue.cards.length} lessons · {overallPct}%
              </span>
            </div>
            <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-white/60">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${overallPct}%`,
                  background: "var(--gradient-button)",
                }}
              />
            </div>
          </div>
        </section>

        {/* Stat cards */}
        <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard
            label="Overall Progress"
            value={`${overallPct}%`}
            icon={<Trophy className="h-5 w-5" />}
          />
          <StatCard
            label="Concept Mastery"
            value={`${conceptPct}%`}
            icon={<Target className="h-5 w-5" />}
          />
          <StatCard
            label="Time Remaining"
            value={`${remainingMinutes}m`}
            hint={`of ${totalMinutes}m total`}
            icon={<Clock className="h-5 w-5" />}
          />
          <StatCard
            label="Lessons Done"
            value={`${completed}/${queue.cards.length}`}
            icon={<CheckCircle2 className="h-5 w-5" />}
          />
        </section>

        {/* Current lesson callout */}
        {currentCard && !allDone && (
          <section
            className="glass floating relative overflow-hidden rounded-[28px] p-5 sm:p-6"
            style={{
              background:
                "linear-gradient(135deg, color-mix(in oklab, var(--primary) 14%, white), white)",
            }}
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-4">
                <div
                  className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow-lg"
                  style={{ background: "var(--gradient-button)" }}
                >
                  <Play className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
                    Current Lesson
                  </div>
                  <h3 className="mt-0.5 truncate font-display text-xl font-extrabold">
                    {currentCard.conceptName}
                  </h3>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {currentCard.subjectName} · {currentCard.chapterName} ·{" "}
                    {currentCard.durationMin} min
                  </p>
                </div>
              </div>
              <button
                onClick={() => openLecture(currentCard)}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-bold text-white shadow-md transition-transform hover:scale-[1.02]"
                style={{ background: "var(--gradient-button)" }}
              >
                Open Lesson
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </section>
        )}

        {/* Vertical Roadmap Journey */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center gap-3 px-1">
            <span
              className="grid h-9 w-9 place-items-center rounded-2xl text-primary-foreground shadow"
              style={{ background: "var(--gradient-button)" }}
            >
              <Compass className="h-5 w-5" />
            </span>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
                Journey
              </div>
              <h2 className="mt-0.5 font-display text-2xl font-bold sm:text-3xl">
                Your Learning Path
              </h2>
              <p className="text-sm text-muted-foreground">
                Completed lessons unlock the next step automatically.
              </p>
            </div>
          </div>
          <RoadmapJourney cards={queue.cards} onSelect={openLecture} />
        </section>

        {/* Ready for Assessment */}
        <section
          className="glass relative overflow-hidden rounded-[28px] p-6 sm:p-8"
          style={{
            background: allDone
              ? "var(--gradient-hero)"
              : "linear-gradient(135deg, rgba(255,255,255,0.9), rgba(255,255,255,0.7))",
          }}
        >
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/20 blur-3xl" />
          <div
            className={`relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between ${
              allDone ? "text-white" : ""
            }`}
          >
            <div className="min-w-0">
              <div
                className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] shadow-sm ${
                  allDone
                    ? "bg-white/20 text-white"
                    : "bg-white/70 text-primary"
                }`}
              >
                <GraduationCap className="h-3.5 w-3.5" />
                {allDone ? "Ready for Assessment" : "Assessment Locked"}
              </div>
              <h2 className="mt-3 font-display text-2xl font-extrabold leading-tight sm:text-3xl">
                {allDone
                  ? "You've mastered every lesson."
                  : "Finish your lessons to unlock the Assessment."}
              </h2>
              <p
                className={`mt-1 max-w-xl text-sm ${
                  allDone ? "opacity-90" : "text-muted-foreground"
                }`}
              >
                {allDone
                  ? "Time to prove your mastery — a short assessment will finalise your Learning MRI."
                  : `${queue.cards.length - completed} lesson${queue.cards.length - completed === 1 ? "" : "s"} left · about ${remainingMinutes} min of learning to go.`}
              </p>
            </div>
            {allDone ? (
              <Link
                to="/assessment"
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-white px-6 py-3 text-sm font-bold text-primary shadow-lg transition-transform hover:scale-[1.02]"
              >
                Take the Assessment
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <button
                disabled
                className="inline-flex shrink-0 cursor-not-allowed items-center justify-center gap-2 rounded-2xl bg-white/60 px-6 py-3 text-sm font-bold text-muted-foreground opacity-70 shadow-lg"
              >
                <Lock className="h-4 w-4" />
                Locked
              </button>
            )}
          </div>
        </section>

        {/* Bottom secondary */}
        <section className="flex flex-col gap-3 pb-4 sm:flex-row sm:justify-between">
          <Link
            to="/report"
            className="glass inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-foreground/80 shadow hover:-translate-y-0.5 hover:shadow-lg"
          >
            ← Back to Learning MRI
          </Link>
        </section>
      </div>
    </AppLayout>
  );
}

// ---------------- Vertical Roadmap Journey ----------------
function RoadmapJourney({
  cards,
  onSelect,
}: {
  cards: LectureCard[];
  onSelect: (card: LectureCard) => void;
}) {
  return (
    <div className="glass rounded-3xl p-4 sm:p-6">
      <ol className="relative flex flex-col">
        {cards.map((c, i) => (
          <JourneyStep
            key={c.id}
            card={c}
            isLast={i === cards.length - 1}
            onSelect={() => onSelect(c)}
            delayMs={i * 60}
          />
        ))}
      </ol>
    </div>
  );
}

function JourneyStep({
  card,
  isLast,
  onSelect,
  delayMs,
}: {
  card: LectureCard;
  isLast: boolean;
  onSelect: () => void;
  delayMs: number;
}) {
  const locked = card.status === "locked";
  const completed = card.status === "completed";
  const current = card.status === "current";

  const nodeStyle =
    completed
      ? "bg-emerald-500 text-white shadow-md shadow-emerald-500/40"
      : current
        ? "text-white shadow-lg animate-pulse"
        : "bg-white/80 text-muted-foreground border border-dashed border-primary/30";

  const nodeBg = current ? { background: "var(--gradient-button)" } : undefined;

  const connector =
    completed
      ? "bg-emerald-400"
      : current
        ? "bg-gradient-to-b from-emerald-400 to-primary/30"
        : "bg-primary/15";

  return (
    <li
      className="animate-fade-in flex gap-4"
      style={{ animationDelay: `${delayMs}ms` }}
    >
      {/* Node + connector rail */}
      <div className="flex flex-col items-center">
        <div
          className={`grid h-11 w-11 shrink-0 place-items-center rounded-full font-display text-sm font-extrabold transition-transform ${nodeStyle}`}
          style={nodeBg}
        >
          {completed ? (
            <CheckCircle2 className="h-5 w-5" />
          ) : current ? (
            <Play className="h-4 w-4" />
          ) : locked ? (
            <Lock className="h-4 w-4" />
          ) : (
            <Circle className="h-4 w-4" />
          )}
        </div>
        {!isLast && (
          <span
            aria-hidden
            className={`my-1 w-1 flex-1 min-h-8 rounded-full ${connector}`}
          />
        )}
      </div>

      {/* Card */}
      <button
        onClick={onSelect}
        disabled={locked}
        className={`group mb-4 flex flex-1 items-stretch gap-3 overflow-hidden rounded-2xl bg-white/85 p-3 text-left shadow-sm transition-all sm:p-4 ${
          locked
            ? "opacity-60"
            : "hover:-translate-y-0.5 hover:shadow-lg cursor-pointer"
        } ${current ? "ring-2 ring-primary/50" : ""}`}
      >
        {/* Thumbnail strip */}
        <div
          className={`relative hidden h-auto w-24 shrink-0 rounded-xl sm:block ${card.thumbnailGradient}`}
        >
          <div className="absolute inset-0 grid place-items-center">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-white/85 font-bold text-primary">
              {card.teacherAvatarInitial}
            </span>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-primary">
                Lesson {card.order} · {card.subjectName}
              </div>
              <div className="mt-0.5 truncate text-base font-bold">
                {card.conceptName}
              </div>
              <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {card.chapterName} · {card.teacherName}
              </div>
            </div>
            <StatusPill status={card.status} />
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <MetaChip icon={<Clock className="h-3 w-3" />}>
              {card.durationMin} min
            </MetaChip>
            <BloomChip level={card.bloom} />
            <DifficultyChip difficulty={card.difficulty} />
          </div>

          {/* Progress bar */}
          <div className="mt-2.5">
            <div className="flex items-center justify-between text-[10px] font-bold text-muted-foreground">
              <span>Mastery</span>
              <span className="tabular-nums">{card.completionPct}%</span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-primary/10">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${card.completionPct}%`,
                  background: completed
                    ? "linear-gradient(90deg, #10b981, #34d399)"
                    : "var(--gradient-button)",
                }}
              />
            </div>
          </div>
        </div>
      </button>
    </li>
  );
}

// ---------------- Stats ----------------
function StatCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="glass rounded-2xl p-3 sm:p-4">
      <div className="flex items-center gap-3">
        <div
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-primary-foreground shadow"
          style={{ background: "var(--gradient-button)" }}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {label}
          </div>
          <div className="font-display text-lg font-extrabold tabular-nums">
            {value}
          </div>
          {hint && (
            <div className="text-[10px] text-muted-foreground">{hint}</div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------- Chips & bits ----------------
function MetaChip({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-2 py-0.5 text-[10px] font-bold text-foreground/80">
      {icon}
      {children}
    </span>
  );
}

function BloomChip({ level }: { level: BloomLevel }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
      <Target className="h-3 w-3" />
      {level}
    </span>
  );
}

function DifficultyChip({ difficulty }: { difficulty: Difficulty }) {
  const color =
    difficulty === "easy"
      ? "bg-emerald-100 text-emerald-700"
      : difficulty === "medium"
        ? "bg-amber-100 text-amber-700"
        : "bg-rose-100 text-rose-700";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${color}`}
    >
      {difficulty}
    </span>
  );
}

function StatusPill({ status }: { status: LectureStatus }) {
  if (status === "completed")
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-1 text-[10px] font-bold text-white shadow">
        <CheckCircle2 className="h-3 w-3" /> Completed
      </span>
    );
  if (status === "current")
    return (
      <span
        className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold text-primary-foreground shadow"
        style={{ background: "var(--gradient-button)" }}
      >
        <Play className="h-3 w-3" /> Current
      </span>
    );
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/80 px-2.5 py-1 text-[10px] font-bold text-muted-foreground shadow">
      <Lock className="h-3 w-3" /> Locked
    </span>
  );
}

function PreparingScreen() {
  return (
    <div className="animate-fade-in grid min-h-[60vh] place-items-center">
      <div className="glass floating flex max-w-lg flex-col items-center gap-4 rounded-[32px] p-8 text-center sm:p-10">
        <div
          className="grid h-16 w-16 place-items-center rounded-3xl text-primary-foreground shadow-lg"
          style={{ background: "var(--gradient-button)" }}
        >
          <Compass className="h-7 w-7" />
        </div>
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">
          Building your roadmap…
        </h1>
        <p className="max-w-md text-base text-muted-foreground">
          Ordering concepts by prerequisites and unlocking your first lesson.
        </p>
        <div className="mt-2 flex items-center gap-2 text-sm text-primary">
          <BookOpen className="h-4 w-4" /> Personalising your path
        </div>
      </div>
    </div>
  );
}
