import { createFileRoute, Link } from "@tanstack/react-router";
import type React from "react";
import { AppLayout } from "@/components/AppLayout";
import { useState, useMemo } from "react";
import {
  DragCategorize,
  SortOrder,
  MatchPairs,
  DragLabels,
} from "@/components/diagnostic/Activities";
import {
  Trophy,
  Target,
  Zap,
  Award,
  Star,
  Flame,
  Sparkles,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";

export const Route = createFileRoute("/assessment")({
  head: () => ({
    meta: [
      { title: "Assessment — Edurance" },
      { name: "description", content: "Show what you've mastered and earn XP." },
    ],
  }),
  component: AssessmentPage,
});

type QResult = { title: string; correct: number; total: number };

interface Q {
  title: string;
  kind: string;
  render: (onDone: (c: number, t: number) => void) => React.ReactElement;
}

function buildQuestions(): Q[] {
  return [
    // MCQ 1
    {
      title: "What is the SI unit of time?",
      kind: "Multiple Choice",
      render: (onDone) => (
        <MCQ
          options={["Meter", "Second", "Kilogram", "Kelvin"]}
          correct={1}
          onDone={(ok) => onDone(ok ? 1 : 0, 1)}
        />
      ),
    },
    // Drag & Drop
    {
      title: "Sort these things — Motion or No Motion?",
      kind: "Drag & Drop",
      render: (onDone) => (
        <DragCategorize
          onComplete={onDone}
          buckets={[
            { id: "m", label: "In Motion", gradient: "gradient-time" },
            { id: "n", label: "No Motion", gradient: "gradient-plant" },
          ]}
          items={[
            { id: "1", label: "Ceiling fan on", emoji: "🌀", bucket: "m" },
            { id: "2", label: "Photo frame", emoji: "🖼️", bucket: "n" },
            { id: "3", label: "Flying bird", emoji: "🐦", bucket: "m" },
            { id: "4", label: "Cup on table", emoji: "☕", bucket: "n" },
          ]}
        />
      ),
    },
    // Sort
    {
      title: "Arrange from Slowest to Fastest",
      kind: "Sort",
      render: (onDone) => (
        <SortOrder
          hintLow="Slowest"
          hintHigh="Fastest"
          onComplete={(ok) => onDone(ok ? 1 : 0, 1)}
          correctOrder={["snail", "walk", "bike", "car", "jet"]}
          items={[
            { id: "car", label: "Car", emoji: "🚗" },
            { id: "snail", label: "Snail", emoji: "🐌" },
            { id: "jet", label: "Jet", emoji: "🛩️" },
            { id: "bike", label: "Bicycle", emoji: "🚲" },
            { id: "walk", label: "Walking", emoji: "🚶" },
          ]}
        />
      ),
    },
    // Match — instruments
    {
      title: "Match each instrument with what it measures",
      kind: "Match",
      render: (onDone) => (
        <MatchPairs
          onComplete={onDone}
          pairs={[
            { id: "sw", left: "Stopwatch", leftEmoji: "⏱️", right: "Short time intervals" },
            { id: "cl", left: "Clock", leftEmoji: "🕐", right: "Time of day" },
            { id: "sp", left: "Speedometer", leftEmoji: "🏁", right: "Speed of a vehicle" },
            { id: "od", left: "Odometer", leftEmoji: "🛣️", right: "Distance travelled" },
          ]}
        />
      ),
    },
    // MCQ Plants
    {
      title: "Which gas do plants absorb during photosynthesis?",
      kind: "Multiple Choice",
      render: (onDone) => (
        <MCQ
          options={["Oxygen", "Carbon Dioxide", "Nitrogen", "Hydrogen"]}
          correct={1}
          onDone={(ok) => onDone(ok ? 1 : 0, 1)}
        />
      ),
    },
    // Label — plant
    {
      title: "Label the parts of the plant",
      kind: "Label",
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
            <div className="absolute inset-0 grid place-items-center text-7xl">🌷</div>
          }
        />
      ),
    },
    // Match — functions
    {
      title: "Match each plant part with its function",
      kind: "Match",
      render: (onDone) => (
        <MatchPairs
          onComplete={onDone}
          pairs={[
            { id: "roots", left: "Roots", leftEmoji: "🌱", right: "Absorb water" },
            { id: "leaves", left: "Leaves", leftEmoji: "🍃", right: "Make food" },
            { id: "stem", left: "Stem", leftEmoji: "🌿", right: "Transport & support" },
            { id: "flower", left: "Flower", leftEmoji: "🌸", right: "Reproduction" },
          ]}
        />
      ),
    },
  ];
}

function AssessmentPage() {
  const questions = useMemo(() => buildQuestions(), []);
  const [step, setStep] = useState(0);
  const [results, setResults] = useState<QResult[]>([]);
  const [done, setDone] = useState(false);
  const current = questions[step];
  const answered = results.some((r) => r.title === current?.title);

  const record = (correct: number, total: number) => {
    setResults((r) => [...r, { title: current.title, correct, total }]);
  };

  const next = () => {
    if (step + 1 < questions.length) setStep(step + 1);
    else setDone(true);
  };

  const pct = ((step + (answered ? 1 : 0)) / questions.length) * 100;

  if (done) return <AppLayout><ResultCard results={results} /></AppLayout>;

  return (
    <AppLayout>
      <div className="flex flex-col gap-5 animate-fade-in">
        <div className="glass rounded-3xl p-5 sm:p-6">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                  {current.kind}
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Question {step + 1} / {questions.length}
                </span>
              </div>
              <h2 className="mt-1 truncate text-xl font-bold sm:text-2xl">
                {current.title}
              </h2>
            </div>
            <div className="glass hidden shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 sm:flex">
              <Trophy className="h-4 w-4" style={{ color: "var(--xp)" }} />
              <span className="text-xs font-bold">+{results.reduce((a, r) => a + r.correct * 20, 0)} XP</span>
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
          {current.render(record)}
        </div>

        <div className="flex justify-end">
          <button
            onClick={next}
            disabled={!answered}
            className="inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-white shadow-lg transition-transform hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-40"
            style={{ background: "var(--gradient-button)" }}
          >
            {step + 1 === questions.length ? "See my results" : "Next question"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </AppLayout>
  );
}

function MCQ({
  options,
  correct,
  onDone,
}: {
  options: string[];
  correct: number;
  onDone: (ok: boolean) => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);

  return (
    <div className="glass rounded-3xl p-5 sm:p-6">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {options.map((opt, i) => {
          const chosen = picked === i;
          return (
            <button
              key={i}
              disabled={picked !== null}
              onClick={() => {
                setPicked(i);
                onDone(i === correct);
              }}
              className={`flex items-center justify-between rounded-2xl border-2 px-4 py-3 text-left text-sm font-semibold transition-all ${
                chosen
                  ? i === correct
                    ? "border-emerald-400 bg-emerald-100/70"
                    : "border-rose-400 bg-rose-100/70"
                  : picked !== null && i === correct
                    ? "border-emerald-400 bg-emerald-100/40"
                    : "border-transparent bg-white/70 hover:bg-white"
              }`}
            >
              <span>{opt}</span>
              {chosen && <CheckCircle2 className="h-5 w-5" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ResultCard({ results }: { results: QResult[] }) {
  const correct = results.reduce((a, r) => a + r.correct, 0);
  const total = results.reduce((a, r) => a + r.total, 0);
  const accuracy = total ? Math.round((correct / total) * 100) : 0;
  const xp = correct * 20;

  const perf =
    accuracy >= 85
      ? { label: "Outstanding", tint: "var(--gradient-plant)", emoji: "🏆" }
      : accuracy >= 65
        ? { label: "Great effort", tint: "var(--gradient-button)", emoji: "⭐" }
        : { label: "Keep practicing", tint: "var(--gradient-time)", emoji: "💪" };

  const achievements = [
    accuracy >= 50 && { icon: Star, label: "Half-mark hero", tint: "var(--xp)" },
    accuracy >= 80 && { icon: Trophy, label: "Sharp shooter", tint: "var(--coin)" },
    total >= 5 && { icon: Flame, label: "Marathon mind", tint: "var(--streak)" },
    correct === total && { icon: Award, label: "Perfect score!", tint: "var(--brand)" },
  ].filter(Boolean) as { icon: typeof Star; label: string; tint: string }[];

  return (
    <div className="flex flex-col gap-5 animate-fade-in">
      <div className="glass overflow-hidden rounded-3xl">
        <div
          className="relative flex flex-col items-center gap-3 p-8 text-center"
          style={{ background: perf.tint }}
          aria-label="Background Placeholder"
        >
          <span className="glass absolute right-3 top-3 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
            Background Placeholder
          </span>
          <div className="grid h-20 w-20 place-items-center rounded-full bg-white/90 text-4xl shadow-xl animate-scale-in">
            {perf.emoji}
          </div>
          <h2 className="text-3xl font-bold text-white drop-shadow sm:text-4xl">
            {perf.label}!
          </h2>
          <p className="text-white/90">You finished the assessment</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={Trophy} label="Score" value={`${correct}/${total}`} tint="var(--coin)" />
        <StatTile icon={Zap} label="XP Earned" value={`+${xp}`} tint="var(--xp)" />
        <StatTile icon={Target} label="Accuracy" value={`${accuracy}%`} tint="var(--brand)" />
        <StatTile icon={Flame} label="Streak" value="7 🔥" tint="var(--streak)" />
      </div>

      <div className="glass rounded-3xl p-6">
        <div className="flex items-center gap-3">
          <div
            className="grid h-10 w-10 place-items-center rounded-2xl text-white"
            style={{ background: "var(--gradient-button)" }}
          >
            <Sparkles className="h-5 w-5" />
          </div>
          <h3 className="text-lg font-bold">Performance Card</h3>
        </div>
        <div className="mt-4 flex flex-col gap-2">
          {results.map((r, i) => {
            const p = Math.round((r.correct / r.total) * 100);
            return (
              <div key={i} className="rounded-2xl bg-white/70 p-3">
                <div className="flex items-center justify-between text-sm font-semibold">
                  <span className="min-w-0 truncate">{r.title}</span>
                  <span className={p >= 70 ? "text-emerald-600" : p >= 40 ? "text-amber-600" : "text-rose-600"}>
                    {p}%
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/70">
                  <div
                    className="h-full rounded-full transition-all duration-700"
                    style={{
                      width: `${p}%`,
                      background:
                        p >= 70
                          ? "var(--gradient-plant)"
                          : p >= 40
                            ? "var(--gradient-button)"
                            : "var(--gradient-time)",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="glass rounded-3xl p-6">
        <div className="flex items-center gap-3">
          <div
            className="grid h-10 w-10 place-items-center rounded-2xl text-white"
            style={{ background: "var(--gradient-plant)" }}
          >
            <Award className="h-5 w-5" />
          </div>
          <h3 className="text-lg font-bold">Achievements unlocked</h3>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {achievements.length === 0 ? (
            <span className="text-sm text-muted-foreground">
              Score higher next time to unlock achievements!
            </span>
          ) : (
            achievements.map((a) => (
              <div
                key={a.label}
                className="flex items-center gap-2 rounded-full bg-white/85 px-3 py-1.5 text-sm font-bold shadow-sm animate-scale-in"
              >
                <span
                  className="grid h-6 w-6 place-items-center rounded-full text-white"
                  style={{ backgroundColor: a.tint }}
                >
                  <a.icon className="h-3.5 w-3.5" />
                </span>
                {a.label}
              </div>
            ))
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-white shadow-lg transition-transform hover:scale-[1.02]"
          style={{ background: "var(--gradient-button)" }}
        >
          Continue
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}

function StatTile({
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
    <div className="glass flex flex-col items-start gap-2 rounded-3xl p-4 transition-transform hover:-translate-y-0.5">
      <span
        className="grid h-9 w-9 place-items-center rounded-2xl text-white shadow-md"
        style={{ backgroundColor: tint }}
      >
        <Icon className="h-4 w-4" strokeWidth={2.5} />
      </span>
      <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="text-xl font-bold">{value}</div>
    </div>
  );
}
