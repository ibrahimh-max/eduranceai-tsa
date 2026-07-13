import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  GraduationCap,
  Lock,
  Play,
  Rocket,
  Sparkles,
  Target,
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
      { title: "Lecture Queue — Edurance" },
      {
        name: "description",
        content:
          "Your personalised lecture queue built from the Learning MRI roadmap.",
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
    const t = window.setTimeout(() => setPreparing(false), 900);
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
  const completed = queue.cards.filter((c) => c.status === "completed").length;
  const currentCard = queue.cards.find((c) => c.id === queue.currentLectureId);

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
                Personalised Lecture Queue
              </div>
              <h1 className="mt-3 font-display text-3xl font-extrabold leading-tight sm:text-4xl">
                Your Learning Path
              </h1>
              <p className="mt-2 max-w-lg text-sm text-muted-foreground">
                Every lecture below is stitched together from your Learning MRI —
                in prerequisite order, one clean step at a time.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Chip icon={<BookOpen className="h-3.5 w-3.5" />}>
                  {queue.cards.length} lecture{queue.cards.length === 1 ? "" : "s"}
                </Chip>
                <Chip icon={<Clock className="h-3.5 w-3.5" />}>
                  {totalMinutes} min total
                </Chip>
                <Chip icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                  {completed} completed
                </Chip>
              </div>
            </div>
            <button
              onClick={startLearning}
              disabled={!currentCard}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-white shadow-lg transition-transform hover:scale-[1.02] disabled:opacity-60"
              style={{ background: "var(--gradient-button)" }}
            >
              <Rocket className="h-4 w-4" />
              Start Learning
            </button>
          </div>
        </section>

        {/* Roadmap Timeline */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center gap-3 px-1">
            <span
              className="grid h-9 w-9 place-items-center rounded-2xl text-white shadow"
              style={{ background: "var(--gradient-button)" }}
            >
              <Compass className="h-5 w-5" />
            </span>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
                Roadmap
              </div>
              <h2 className="mt-0.5 font-display text-2xl font-bold sm:text-3xl">
                Prerequisite Timeline
              </h2>
              <p className="text-sm text-muted-foreground">
                Concepts are connected in the order they build on each other.
              </p>
            </div>
          </div>
          <RoadmapTimeline cards={queue.cards} onSelect={openLecture} />
        </section>

        {/* Lecture Cards Grid */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center gap-3 px-1">
            <span
              className="grid h-9 w-9 place-items-center rounded-2xl text-white shadow"
              style={{ background: "var(--gradient-button)" }}
            >
              <GraduationCap className="h-5 w-5" />
            </span>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
                Queue
              </div>
              <h2 className="mt-0.5 font-display text-2xl font-bold sm:text-3xl">
                Your Lectures
              </h2>
              <p className="text-sm text-muted-foreground">
                Placeholder teachers & videos — real content plugs in later.
              </p>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {queue.cards.map((card) => (
              <LectureCardView
                key={card.id}
                card={card}
                onOpen={() => openLecture(card)}
              />
            ))}
          </div>
        </section>

        {/* Bottom */}
        <section className="flex flex-col gap-3 pb-4 sm:flex-row sm:justify-between">
          <Link
            to="/report"
            className="glass inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-foreground/80 shadow hover:-translate-y-0.5 hover:shadow-lg"
          >
            ← Back to Learning MRI
          </Link>
          <button
            onClick={startLearning}
            disabled={!currentCard}
            className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-white shadow-lg transition-transform hover:scale-[1.02] disabled:opacity-60"
            style={{ background: "var(--gradient-button)" }}
          >
            Continue to Teaching
            <ArrowRight className="h-4 w-4" />
          </button>
        </section>
      </div>
    </AppLayout>
  );
}

// ---------------- Roadmap Timeline ----------------
function RoadmapTimeline({
  cards,
  onSelect,
}: {
  cards: LectureCard[];
  onSelect: (card: LectureCard) => void;
}) {
  return (
    <div className="glass rounded-3xl p-5 sm:p-6">
      <ol className="relative flex flex-col gap-3">
        {cards.map((c, i) => (
          <li key={c.id} className="flex flex-col">
            <button
              onClick={() => onSelect(c)}
              disabled={c.status === "locked"}
              className={`flex items-center gap-3 rounded-2xl bg-white/85 p-3 text-left shadow-sm transition-transform ${
                c.status === "locked"
                  ? "opacity-60"
                  : "hover:-translate-y-0.5 hover:shadow-md"
              }`}
            >
              <span
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl font-display text-sm font-extrabold text-white shadow"
                style={{ background: "var(--gradient-button)" }}
              >
                {c.order}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold">{c.conceptName}</div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">
                  {c.subjectName} · {c.chapterName}
                </div>
              </div>
              <StatusPill status={c.status} />
            </button>
            {i < cards.length - 1 && (
              <span
                aria-hidden
                className="ml-5 my-0.5 block h-4 w-0.5 rounded-full bg-primary/30"
              />
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

// ---------------- Lecture Card ----------------
function LectureCardView({
  card,
  onOpen,
}: {
  card: LectureCard;
  onOpen: () => void;
}) {
  const locked = card.status === "locked";
  return (
    <div
      className={`glass flex flex-col overflow-hidden rounded-3xl transition-transform ${
        locked ? "opacity-70" : "hover:-translate-y-1 hover:shadow-xl"
      }`}
    >
      {/* Thumbnail */}
      <div className={`relative h-36 ${card.thumbnailGradient}`}>
        <div className="absolute inset-0 grid place-items-center">
          <span className="glass rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
            Placeholder Thumbnail
          </span>
        </div>
        <div className="absolute right-3 top-3">
          <StatusPill status={card.status} />
        </div>
        <div className="absolute bottom-3 left-3 flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-white/90 font-bold text-primary shadow">
            {card.teacherAvatarInitial}
          </span>
          <div className="glass rounded-full px-2.5 py-1 text-[10px] font-bold">
            {card.teacherName}
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-primary">
            Lecture {card.order} · {card.subjectName}
          </div>
          <h3 className="mt-1 line-clamp-2 text-base font-bold">{card.title}</h3>
          <p className="mt-1 text-[11px] text-muted-foreground">{card.reason}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <MetaChip icon={<Clock className="h-3 w-3" />}>
            {card.durationMin} min
          </MetaChip>
          <BloomChip level={card.bloom} />
          <DifficultyChip difficulty={card.difficulty} />
        </div>

        {/* Progress bar */}
        <div>
          <div className="flex items-center justify-between text-[10px] font-bold text-muted-foreground">
            <span>Completion</span>
            <span className="tabular-nums">{card.completionPct}%</span>
          </div>
          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-white/60">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{
                width: `${card.completionPct}%`,
                background: "var(--gradient-button)",
              }}
            />
          </div>
        </div>

        <button
          onClick={onOpen}
          disabled={locked}
          className="mt-auto inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-bold text-white shadow transition-transform hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-60"
          style={{ background: "var(--gradient-button)" }}
        >
          {locked ? (
            <>
              <Lock className="h-4 w-4" /> Locked
            </>
          ) : card.status === "completed" ? (
            <>
              <CheckCircle2 className="h-4 w-4" /> Review
            </>
          ) : (
            <>
              <Play className="h-4 w-4" /> Start Lecture
            </>
          )}
        </button>
      </div>
    </div>
  );
}

// ---------------- Chips & bits ----------------
function Chip({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <span className="glass inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold">
      {icon}
      {children}
    </span>
  );
}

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
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400 px-2.5 py-1 text-[10px] font-bold text-white shadow">
        <CheckCircle2 className="h-3 w-3" /> Completed
      </span>
    );
  if (status === "current")
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold text-white shadow"
        style={{ background: "var(--gradient-button)" }}
      >
        <Play className="h-3 w-3" /> Current
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-1 text-[10px] font-bold text-muted-foreground shadow">
      <Lock className="h-3 w-3" /> Locked
    </span>
  );
}

function PreparingScreen() {
  return (
    <div className="animate-fade-in grid min-h-[60vh] place-items-center">
      <div className="glass floating flex max-w-lg flex-col items-center gap-4 rounded-[32px] p-8 text-center sm:p-10">
        <div
          className="grid h-16 w-16 place-items-center rounded-3xl text-white shadow-lg"
          style={{ background: "var(--gradient-button)" }}
        >
          <Compass className="h-7 w-7" />
        </div>
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">
          Building your lecture queue…
        </h1>
        <p className="max-w-md text-base text-muted-foreground">
          Ordering concepts by prerequisites and picking placeholder lectures.
        </p>
      </div>
    </div>
  );
}
