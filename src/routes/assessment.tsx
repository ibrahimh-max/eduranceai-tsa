import { createFileRoute, Link } from "@tanstack/react-router";
import { AppLayout } from "@/components/AppLayout";
import { ClipboardCheck, Trophy, CheckCircle2, Home } from "lucide-react";
import { useState } from "react";

export const Route = createFileRoute("/assessment")({
  head: () => ({
    meta: [
      { title: "Assessment — Edurance" },
      {
        name: "description",
        content: "Show what you learned and earn XP.",
      },
    ],
  }),
  component: AssessmentPage,
});

const questions = [
  {
    q: "1 minute equals how many seconds?",
    options: ["30", "60", "100", "24"],
    correct: 1,
  },
  {
    q: "Which instrument measures very short time intervals?",
    options: ["Ruler", "Stopwatch", "Beaker", "Thermometer"],
    correct: 1,
  },
  {
    q: "An object at rest has a speed of...",
    options: ["Zero", "One", "Infinite", "Ten"],
    correct: 0,
  },
];

function AssessmentPage() {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);

  const score = Object.entries(answers).filter(
    ([i, v]) => questions[Number(i)].correct === v,
  ).length;

  return (
    <AppLayout>
      <div className="flex flex-col gap-6">
        <div className="glass rounded-3xl p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div
              className="grid h-12 w-12 place-items-center rounded-2xl text-white shadow-md"
              style={{ background: "var(--gradient-button)" }}
            >
              <ClipboardCheck className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Step 3 of 3
              </p>
              <h1 className="text-2xl font-bold sm:text-3xl">
                Prove your powers!
              </h1>
            </div>
          </div>
        </div>

        {!submitted && (
          <>
            <div className="flex flex-col gap-4">
              {questions.map((item, idx) => (
                <div key={idx} className="glass rounded-3xl p-5 sm:p-6">
                  <h3 className="text-base font-bold sm:text-lg">{item.q}</h3>
                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {item.options.map((opt, oi) => {
                      const picked = answers[idx] === oi;
                      return (
                        <button
                          key={oi}
                          onClick={() =>
                            setAnswers((s) => ({ ...s, [idx]: oi }))
                          }
                          className={`flex items-center justify-center gap-2 rounded-2xl border-2 px-4 py-3 text-sm font-semibold transition-all ${
                            picked
                              ? "border-primary bg-primary/10"
                              : "border-transparent bg-white/60 hover:bg-white/80"
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => setSubmitted(true)}
                disabled={Object.keys(answers).length < questions.length}
                className="inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-white shadow-lg transition-transform hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-50"
                style={{ background: "var(--gradient-button)" }}
              >
                <CheckCircle2 className="h-4 w-4" />
                Submit Answers
              </button>
            </div>
          </>
        )}

        {submitted && (
          <div className="glass flex flex-col items-center gap-4 rounded-3xl p-8 text-center animate-scale-in">
            <div
              className="grid h-20 w-20 place-items-center rounded-full text-white shadow-xl"
              style={{ background: "var(--gradient-plant)" }}
            >
              <Trophy className="h-10 w-10" />
            </div>
            <h2 className="text-3xl font-bold">Awesome work! 🎉</h2>
            <p className="text-muted-foreground">
              You scored{" "}
              <span className="font-bold text-foreground">
                {score} / {questions.length}
              </span>{" "}
              and earned{" "}
              <span className="font-bold" style={{ color: "var(--xp)" }}>
                +{score * 50} XP
              </span>
            </p>
            <Link
              to="/"
              className="mt-2 inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-white shadow-lg transition-transform hover:scale-[1.02]"
              style={{ background: "var(--gradient-button)" }}
            >
              <Home className="h-4 w-4" />
              Back to Home
            </Link>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
