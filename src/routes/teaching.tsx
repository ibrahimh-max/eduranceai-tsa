import { createFileRoute, Link } from "@tanstack/react-router";
import { AppLayout } from "@/components/AppLayout";
import { useState } from "react";
import { MotionSim } from "@/components/teaching/MotionSim";
import { PlantSim } from "@/components/teaching/PlantSim";
import { DoubtBox } from "@/components/teaching/DoubtBox";
import { VoiceTutor } from "@/components/teaching/VoiceTutor";
import {
  Lightbulb,
  StickyNote,
  BookOpen,
  Trophy,
  Flame,
  Coins,
  ArrowRight,
  Clock,
  Leaf,
} from "lucide-react";

export const Route = createFileRoute("/teaching")({
  validateSearch: (search: Record<string, unknown>) => ({
    lecture: typeof search.lecture === "string" ? search.lecture : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Teaching — Edurance" },
      {
        name: "description",
        content: "Interactive lesson with live simulation and AI doubt box.",
      },
    ],
  }),
  component: TeachingPage,
});

// Map a placeholder conceptId → available teaching topic.
function topicForConcept(conceptId?: string): TopicId | null {
  if (!conceptId) return null;
  if (
    conceptId.includes("photosynth") ||
    conceptId.includes("plant") ||
    conceptId.includes("transpiration")
  ) {
    return "plants";
  }
  // Default all motion/time/force concepts to the time-and-motion simulation.
  return "time";
}

type TopicId = "time" | "plants";

const meta: Record<TopicId, {
  title: string;
  insight: string;
  summary: string[];
  gradient: string;
}> = {
  time: {
    title: "Measurement of Time and Motion",
    insight:
      "Speed tells you how fast something moves. It equals the distance travelled divided by the time taken.",
    summary: [
      "Motion = a change in position over time.",
      "Time is measured in seconds, minutes, hours.",
      "Speed = Distance ÷ Time.",
      "Common tools: stopwatch, clock, speedometer.",
    ],
    gradient: "gradient-time",
  },
  plants: {
    title: "Life Processes in Plants",
    insight:
      "Plants make their own food through photosynthesis using sunlight, water and carbon dioxide.",
    summary: [
      "Roots absorb water and minerals.",
      "Leaves make food via photosynthesis.",
      "Stem transports water and food.",
      "Plants breathe out oxygen — we need it too!",
    ],
    gradient: "gradient-plant",
  },
};

function TeachingPage() {
  const search = Route.useSearch();
  const initial = topicForConcept(search.lecture);
  const [topic, setTopic] = useState<TopicId | null>(initial);
  const [notes, setNotes] = useState("");

  if (!topic) {
    return (
      <AppLayout>
        <div className="flex flex-col gap-6 animate-fade-in">
          <div className="glass rounded-3xl p-6 sm:p-8">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              Teaching
            </p>
            <h1 className="mt-1 text-3xl font-bold sm:text-4xl">
              Pick a lesson to explore
            </h1>
            <p className="mt-2 text-muted-foreground">
              Learn by playing with live simulations. Ask Edu anything along the way.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <PickCard onClick={() => setTopic("time")} title="Measurement of Time and Motion" gradient="gradient-time" icon={<Clock className="h-6 w-6" />} />
            <PickCard onClick={() => setTopic("plants")} title="Life Processes in Plants" gradient="gradient-plant" icon={<Leaf className="h-6 w-6" />} />
          </div>
        </div>
      </AppLayout>
    );
  }

  const t = meta[topic];

  return (
    <AppLayout>
      <div className="flex flex-col gap-6 animate-fade-in">
        {/* Top */}
        <div className="glass rounded-3xl p-5 sm:p-6">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 sm:flex sm:flex-wrap sm:justify-between">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
                Lesson
              </p>
              <h1 className="truncate text-2xl font-bold sm:text-3xl">{t.title}</h1>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <MiniStat icon={Trophy} value="+50" label="XP" color="var(--xp)" />
              <MiniStat icon={Coins} value="+10" label="Coins" color="var(--coin)" />
              <MiniStat icon={Flame} value="7" label="Streak" color="var(--streak)" />
            </div>
          </div>
        </div>

        {/* Simulation + Doubt Box */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section className="flex flex-col gap-5">
            {topic === "time" ? <MotionSim /> : <PlantSim />}

            <div className="glass rounded-3xl p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <div
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white shadow-md"
                  style={{ background: "var(--gradient-button)" }}
                >
                  <Lightbulb className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-bold">Key Insight</h3>
                  <p className="mt-1 text-sm text-foreground/80">{t.insight}</p>
                </div>
              </div>
            </div>
          </section>

          <aside className="flex flex-col gap-5 lg:sticky lg:top-24 lg:h-fit">
            <VoiceTutor topic={topic} />
            <DoubtBox topic={topic} />
          </aside>
        </div>

        {/* Notes + Summary */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="glass rounded-3xl p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <div
                className="grid h-10 w-10 place-items-center rounded-2xl text-white shadow-md"
                style={{ background: "var(--gradient-time)" }}
              >
                <StickyNote className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-bold">Quick Notes</h3>
            </div>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Jot down what you noticed while exploring…"
              className="mt-4 h-32 w-full resize-none rounded-2xl border border-white/60 bg-white/70 p-3 text-sm outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="glass rounded-3xl p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <div
                className="grid h-10 w-10 place-items-center rounded-2xl text-white shadow-md"
                style={{ background: "var(--gradient-plant)" }}
              >
                <BookOpen className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-bold">Concept Summary</h3>
            </div>
            <ul className="mt-3 flex flex-col gap-2">
              {t.summary.map((s) => (
                <li key={s} className="flex items-start gap-2 rounded-2xl bg-white/70 px-3 py-2 text-sm">
                  <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                  {s}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-3 sm:flex-row">
          <button
            onClick={() => setTopic(null)}
            className="rounded-2xl bg-white/70 px-5 py-3 text-center text-sm font-bold text-foreground shadow"
          >
            ← Change topic
          </button>
          <Link
            to="/assessment"
            className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-white shadow-lg transition-transform hover:scale-[1.02]"
            style={{ background: "var(--gradient-button)" }}
          >
            Take Assessment
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </AppLayout>
  );
}

function MiniStat({
  icon: Icon,
  value,
  label,
  color,
}: {
  icon: typeof Trophy;
  value: string;
  label: string;
  color: string;
}) {
  return (
    <div className="flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 shadow-sm">
      <span
        className="grid h-6 w-6 place-items-center rounded-full text-white"
        style={{ backgroundColor: color }}
      >
        <Icon className="h-3.5 w-3.5" strokeWidth={2.5} />
      </span>
      <span className="text-xs font-bold">
        {value}
        <span className="ml-0.5 text-[10px] font-semibold text-muted-foreground">
          {label}
        </span>
      </span>
    </div>
  );
}

function PickCard({
  title,
  gradient,
  icon,
  onClick,
}: {
  title: string;
  gradient: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="glass group flex flex-col overflow-hidden rounded-3xl text-left transition-transform hover:-translate-y-1 hover:shadow-xl"
    >
      <div className={`relative h-32 ${gradient}`} aria-label="Background Placeholder">
        <div className="absolute inset-0 grid place-items-center">
          <span className="glass rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
            Background Placeholder
          </span>
        </div>
      </div>
      <div className="flex items-center gap-3 p-5">
        <div
          className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-white shadow-md"
          style={{ background: "var(--gradient-button)" }}
        >
          {icon}
        </div>
        <h3 className="min-w-0 truncate text-base font-bold">{title}</h3>
      </div>
    </button>
  );
}
