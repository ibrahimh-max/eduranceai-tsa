import type React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppLayout } from "@/components/AppLayout";
import { useMemo, useState } from "react";
import {
  DragCategorize,
  SortOrder,
  MatchPairs,
  DragLabels,
} from "@/components/diagnostic/Activities";
import { DiagnosticReport } from "@/components/diagnostic/Report";
import { ArrowRight, Sparkles, Clock, Leaf } from "lucide-react";

export const Route = createFileRoute("/diagnostic")({
  head: () => ({
    meta: [
      { title: "Diagnostic — Edurance" },
      {
        name: "description",
        content:
          "Interactive diagnostic activities to see what you already know.",
      },
    ],
  }),
  component: DiagnosticPage,
});

type TopicId = "time" | "plants";

interface ActivityDef {
  title: string;
  subtitle: string;
  render: (onDone: (correct: number, total: number) => void) => React.ReactElement;
}

function buildTimeActivities(): ActivityDef[] {
  return [
    {
      title: "Motion or No Motion?",
      subtitle: "Drag each object into the correct box.",
      render: (onDone) => (
        <DragCategorize
          onComplete={onDone}
          buckets={[
            { id: "motion", label: "In Motion", gradient: "gradient-time" },
            { id: "still", label: "No Motion", gradient: "gradient-plant" },
          ]}
          items={[
            { id: "car", label: "Moving car", emoji: "🚗", bucket: "motion" },
            { id: "tree", label: "Standing tree", emoji: "🌳", bucket: "still" },
            { id: "ball", label: "Rolling ball", emoji: "⚽", bucket: "motion" },
            { id: "book", label: "Book on desk", emoji: "📚", bucket: "still" },
            { id: "kid", label: "Running kid", emoji: "🏃", bucket: "motion" },
            { id: "rock", label: "Rock", emoji: "🪨", bucket: "still" },
          ]}
        />
      ),
    },
    {
      title: "Slowest to Fastest",
      subtitle: "Reorder these from slowest at top to fastest at bottom.",
      render: (onDone) => (
        <SortOrder
          hintLow="Slowest"
          hintHigh="Fastest"
          onComplete={(ok) => onDone(ok ? 1 : 0, 1)}
          correctOrder={["snail", "turtle", "kid", "car", "plane", "rocket"]}
          items={[
            { id: "plane", label: "Airplane", emoji: "✈️" },
            { id: "snail", label: "Snail", emoji: "🐌" },
            { id: "rocket", label: "Rocket", emoji: "🚀" },
            { id: "car", label: "Car", emoji: "🚗" },
            { id: "kid", label: "Kid running", emoji: "🏃" },
            { id: "turtle", label: "Turtle", emoji: "🐢" },
          ]}
        />
      ),
    },
    {
      title: "Match the Instrument",
      subtitle: "Tap an instrument, then tap its correct use.",
      render: (onDone) => (
        <MatchPairs
          onComplete={onDone}
          pairs={[
            {
              id: "stopwatch",
              left: "Stopwatch",
              leftEmoji: "⏱️",
              right: "Time a race",
            },
            {
              id: "clock",
              left: "Clock",
              leftEmoji: "🕐",
              right: "Tell time of day",
            },
            {
              id: "speedo",
              left: "Speedometer",
              leftEmoji: "🏁",
              right: "Measure car's speed",
            },
            {
              id: "calendar",
              left: "Calendar",
              leftEmoji: "📅",
              right: "Track days and months",
            },
          ]}
        />
      ),
    },
    {
      title: "Label the Moving Car",
      subtitle: "Drag each label to the correct part of the diagram.",
      render: (onDone) => (
        <DragLabels
          onComplete={onDone}
          backgroundClass="gradient-time"
          slots={[
            { id: "start", label: "Starting Point", x: 15, y: 75 },
            { id: "end", label: "End Point", x: 85, y: 75 },
            { id: "distance", label: "Distance", x: 50, y: 55 },
            { id: "direction", label: "Direction", x: 65, y: 30 },
          ]}
          diagram={
            <>
              <div className="absolute bottom-16 left-0 right-0 h-1 bg-white/70" />
              <div className="absolute bottom-14 left-[12%] text-3xl">🏁</div>
              <div className="absolute bottom-14 right-[10%] text-3xl">🎯</div>
              <div className="absolute bottom-16 left-1/2 -translate-x-1/2 text-4xl">
                🚗➡️
              </div>
            </>
          }
        />
      ),
    },
  ];
}

function buildPlantActivities(): ActivityDef[] {
  return [
    {
      title: "Label the Plant",
      subtitle: "Drag each label onto the matching plant part.",
      render: (onDone) => (
        <DragLabels
          onComplete={onDone}
          backgroundClass="gradient-plant"
          slots={[
            { id: "flower", label: "Flower", x: 50, y: 15 },
            { id: "leaves", label: "Leaves", x: 30, y: 40 },
            { id: "stem", label: "Stem", x: 50, y: 55 },
            { id: "roots", label: "Roots", x: 50, y: 85 },
          ]}
          diagram={
            <div className="absolute inset-0 grid place-items-center text-7xl">
              🌷
            </div>
          }
        />
      ),
    },
    {
      title: "Match the Plant Part",
      subtitle: "Match each part with what it does.",
      render: (onDone) => (
        <MatchPairs
          onComplete={onDone}
          pairs={[
            { id: "roots", left: "Roots", leftEmoji: "🌱", right: "Absorb water & nutrients" },
            { id: "stem", left: "Stem", leftEmoji: "🌿", right: "Supports the plant" },
            { id: "leaves", left: "Leaves", leftEmoji: "🍃", right: "Make food from sunlight" },
            { id: "flower", left: "Flower", leftEmoji: "🌸", right: "Helps in reproduction" },
          ]}
        />
      ),
    },
    {
      title: "Plant Growth Stages",
      subtitle: "Order the stages from earliest to fully grown.",
      render: (onDone) => (
        <SortOrder
          hintLow="Earliest"
          hintHigh="Fully Grown"
          onComplete={(ok) => onDone(ok ? 1 : 0, 1)}
          correctOrder={["seed", "sprout", "seedling", "sapling", "tree"]}
          items={[
            { id: "sapling", label: "Sapling", emoji: "🪴" },
            { id: "seed", label: "Seed", emoji: "🌰" },
            { id: "tree", label: "Full Tree", emoji: "🌳" },
            { id: "sprout", label: "Sprout", emoji: "🌱" },
            { id: "seedling", label: "Seedling", emoji: "🌿" },
          ]}
        />
      ),
    },
    {
      title: "Match Life Processes",
      subtitle: "Connect each process to what it means.",
      render: (onDone) => (
        <MatchPairs
          onComplete={onDone}
          pairs={[
            { id: "photo", left: "Photosynthesis", leftEmoji: "☀️", right: "Using sunlight to make food" },
            { id: "water", left: "Water Absorption", leftEmoji: "💧", right: "Roots pulling water from soil" },
            { id: "food", left: "Food Making", leftEmoji: "🍽️", right: "Turning CO₂ + water into sugar" },
            { id: "resp", left: "Respiration", leftEmoji: "🌬️", right: "Releasing energy from food" },
          ]}
        />
      ),
    },
  ];
}

function DiagnosticPage() {
  const [topic, setTopic] = useState<TopicId | null>(null);
  const [step, setStep] = useState(0);
  const [results, setResults] = useState<{ activity: string; correct: number; total: number }[]>([]);
  const [showReport, setShowReport] = useState(false);

  const activities = useMemo(
    () => (topic === "time" ? buildTimeActivities() : topic === "plants" ? buildPlantActivities() : []),
    [topic],
  );

  const current = activities[step];

  const handleDone = (correct: number, total: number) => {
    setResults((r) => [...r, { activity: current.title, correct, total }]);
  };

  const nextActivity = () => {
    if (step + 1 < activities.length) {
      setStep(step + 1);
    } else {
      setShowReport(true);
    }
  };

  const restart = () => {
    setTopic(null);
    setStep(0);
    setResults([]);
    setShowReport(false);
  };

  const alreadyAnswered = results.some((r) => r.activity === current?.title);

  if (!topic) {
    return (
      <AppLayout>
        <div className="flex flex-col gap-6 animate-fade-in">
          <div className="glass rounded-3xl p-6 sm:p-8">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              Diagnostic
            </p>
            <h1 className="mt-1 text-3xl font-bold sm:text-4xl">
              Choose a topic to explore
            </h1>
            <p className="mt-2 text-muted-foreground">
              A few playful activities so we can tune your lesson perfectly.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <TopicCard
              onClick={() => setTopic("time")}
              title="Measurement of Time and Motion"
              subtitle="Sort, match & label activities"
              gradient="gradient-time"
              icon={<Clock className="h-6 w-6" />}
            />
            <TopicCard
              onClick={() => setTopic("plants")}
              title="Life Processes in Plants"
              subtitle="Explore how plants live and grow"
              gradient="gradient-plant"
              icon={<Leaf className="h-6 w-6" />}
            />
          </div>
        </div>
      </AppLayout>
    );
  }

  if (showReport) {
    return (
      <AppLayout>
        <DiagnosticReport
          topic={
            topic === "time"
              ? "Measurement of Time and Motion"
              : "Life Processes in Plants"
          }
          results={results}
        />
        <div className="mt-4 flex justify-center">
          <button
            onClick={restart}
            className="rounded-2xl bg-white/70 px-5 py-2 text-sm font-bold text-foreground/70 shadow"
          >
            Try another topic
          </button>
        </div>
      </AppLayout>
    );
  }

  const pct = ((step + (alreadyAnswered ? 1 : 0)) / activities.length) * 100;

  return (
    <AppLayout>
      <div className="flex flex-col gap-5 animate-fade-in">
        <div className="glass rounded-3xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
                Activity {step + 1} of {activities.length}
              </p>
              <h2 className="mt-0.5 truncate text-xl font-bold sm:text-2xl">
                {current.title}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {current.subtitle}
              </p>
            </div>
            <div className="glass hidden shrink-0 items-center gap-2 rounded-full px-3 py-1.5 sm:flex">
              <Sparkles className="h-4 w-4 text-primary" />
              <span className="text-xs font-bold">
                {topic === "time" ? "Time & Motion" : "Plants"}
              </span>
            </div>
          </div>
          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/60">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${pct}%`, background: "var(--gradient-button)" }}
            />
          </div>
        </div>

        <div key={step} className="animate-fade-in">
          {current.render(handleDone)}
        </div>

        <div className="flex justify-end">
          <button
            onClick={nextActivity}
            disabled={!alreadyAnswered}
            className="inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-white shadow-lg transition-all hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-40"
            style={{ background: "var(--gradient-button)" }}
          >
            {step + 1 === activities.length ? "See my report" : "Next activity"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </AppLayout>
  );
}

function TopicCard({
  title,
  subtitle,
  gradient,
  icon,
  onClick,
}: {
  title: string;
  subtitle: string;
  gradient: string;
  icon: React.ReactElement;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="glass group flex flex-col overflow-hidden rounded-3xl text-left transition-transform hover:-translate-y-1 hover:shadow-xl"
    >
      <div
        className={`relative h-32 w-full ${gradient}`}
        aria-label="Background Placeholder"
      >
        <div className="absolute inset-0 grid place-items-center">
          <span className="glass rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
            Background Placeholder
          </span>
        </div>
      </div>
      <div className="flex items-start gap-3 p-5">
        <div
          className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-white shadow-md"
          style={{ background: "var(--gradient-button)" }}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <h3 className="truncate text-base font-bold">{title}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
        </div>
      </div>
    </button>
  );
}
