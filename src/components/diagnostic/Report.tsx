import { Award, Sparkles, TrendingUp, Brain, Target, Zap } from "lucide-react";
import { Link } from "@tanstack/react-router";

interface Result {
  activity: string;
  correct: number;
  total: number;
}

export function DiagnosticReport({
  topic,
  results,
}: {
  topic: string;
  results: Result[];
}) {
  const totalCorrect = results.reduce((a, r) => a + r.correct, 0);
  const totalPossible = results.reduce((a, r) => a + r.total, 0);
  const pct = totalPossible ? Math.round((totalCorrect / totalPossible) * 100) : 0;

  const strengths = results.filter((r) => r.correct / r.total >= 0.7);
  const weak = results.filter((r) => r.correct / r.total < 0.7);

  const style =
    pct >= 75
      ? { label: "Visual & Kinesthetic", emoji: "🎨", desc: "You learn best by seeing and doing." }
      : pct >= 50
        ? { label: "Interactive Explorer", emoji: "🧪", desc: "You thrive with hands-on activities." }
        : { label: "Guided Learner", emoji: "🧭", desc: "Step-by-step teaching works great for you." };

  const confidence = Math.min(100, Math.round(pct * 0.9 + 10));

  return (
    <div className="flex flex-col gap-5 animate-fade-in">
      <div className="glass rounded-3xl p-6 sm:p-8 text-center">
        <div
          className="mx-auto grid h-20 w-20 place-items-center rounded-full text-primary-foreground shadow-xl"
          style={{ background: "var(--gradient-button)" }}
        >
          <Award className="h-10 w-10" />
        </div>
        <p className="mt-3 text-xs font-bold uppercase tracking-wider text-primary">
          Diagnostic Complete
        </p>
        <h2 className="mt-1 text-3xl font-bold sm:text-4xl">Your Progress Card</h2>
        <p className="mt-1 text-sm text-muted-foreground">{topic}</p>

        <div className="mt-6 flex flex-col items-center gap-3">
          <div className="relative h-32 w-32">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
              <circle cx="50" cy="50" r="42" strokeWidth="10" className="fill-none stroke-white/70" />
              <circle
                cx="50"
                cy="50"
                r="42"
                strokeWidth="10"
                strokeLinecap="round"
                className="fill-none stroke-primary transition-all duration-1000"
                strokeDasharray={`${(pct / 100) * 264} 264`}
              />
            </svg>
            <div className="absolute inset-0 grid place-items-center">
              <div>
                <div className="text-3xl font-bold">{pct}%</div>
                <div className="text-[10px] font-bold uppercase text-muted-foreground">Score</div>
              </div>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            You answered <b className="text-foreground">{totalCorrect}</b> of{" "}
            <b className="text-foreground">{totalPossible}</b> correctly.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <ReportCard
          icon={Sparkles}
          title="Strengths"
          tint="var(--gradient-plant)"
          empty="Keep practicing — strengths coming soon!"
          items={strengths.map((s) => s.activity)}
        />
        <ReportCard
          icon={Target}
          title="Areas to Improve"
          tint="var(--gradient-time)"
          empty="Amazing! No weak spots detected."
          items={weak.map((s) => s.activity)}
        />

        <div className="glass rounded-3xl p-6">
          <div className="flex items-center gap-3">
            <div
              className="grid h-10 w-10 place-items-center rounded-2xl text-primary-foreground"
              style={{ background: "var(--gradient-button)" }}
            >
              <Brain className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold">Learning Style</h3>
          </div>
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-white/70 p-4">
            <span className="text-3xl">{style.emoji}</span>
            <div>
              <div className="font-bold">{style.label}</div>
              <div className="text-xs text-muted-foreground">{style.desc}</div>
            </div>
          </div>
        </div>

        <div className="glass rounded-3xl p-6">
          <div className="flex items-center gap-3">
            <div
              className="grid h-10 w-10 place-items-center rounded-2xl text-white"
              style={{ background: "var(--gradient-plant)" }}
            >
              <TrendingUp className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold">Confidence</h3>
          </div>
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold">
              <span className="text-muted-foreground">Level</span>
              <span>{confidence}%</span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-white/60">
              <div
                className="h-full rounded-full transition-all duration-1000"
                style={{
                  width: `${confidence}%`,
                  background: "var(--gradient-button)",
                }}
              />
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              {confidence >= 70
                ? "You're feeling great about this topic!"
                : "Let's build your confidence with a fun lesson."}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-col justify-end gap-3 sm:flex-row">
        <Link
          to="/dashboard"
          className="rounded-2xl bg-white/70 px-6 py-3 text-center text-sm font-bold text-foreground shadow-md"
        >
          Back to Dashboard
        </Link>
        <Link
          to="/teaching"
          search={{ lecture: undefined, subject: undefined, conceptId: undefined }}
          className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
          style={{ background: "var(--gradient-button)" }}
        >
          <Zap className="h-4 w-4" />
          Start Learning
        </Link>
      </div>
    </div>
  );
}

function ReportCard({
  icon: Icon,
  title,
  tint,
  items,
  empty,
}: {
  icon: typeof Award;
  title: string;
  tint: string;
  items: string[];
  empty: string;
}) {
  return (
    <div className="glass rounded-3xl p-6">
      <div className="flex items-center gap-3">
        <div
          className="grid h-10 w-10 place-items-center rounded-2xl text-white"
          style={{ background: tint }}
        >
          <Icon className="h-5 w-5" />
        </div>
        <h3 className="text-lg font-bold">{title}</h3>
      </div>
      <div className="mt-4 flex flex-col gap-2">
        {items.length === 0 ? (
          <p className="rounded-2xl bg-white/50 p-3 text-sm text-muted-foreground">
            {empty}
          </p>
        ) : (
          items.map((it) => (
            <div
              key={it}
              className="rounded-2xl bg-white/80 px-4 py-2.5 text-sm font-semibold shadow-sm"
            >
              {it}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
