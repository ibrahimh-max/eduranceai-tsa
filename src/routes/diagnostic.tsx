import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import {
  ArrowRight,
  BookOpen,
  Clock,
  HeartHandshake,
  Loader2,
  Sparkles,
} from "lucide-react";
import { getConcept, questions as allQuestions } from "@/modules/content";
import type { Question } from "@/modules/content";
import {
  diagnosticStorage,
  isAnswerCorrect,
  nextDifficulty,
  pickNextQuestion,
  QuestionRenderer,
  summarizeByConcept,
  type AnswerValue,
  type DiagnosticAnswer,
  type DiagnosticState,
} from "@/modules/diagnostic";

export const Route = createFileRoute("/diagnostic")({
  head: () => ({
    meta: [
      { title: "Diagnostic — Edurance" },
      {
        name: "description",
        content:
          "A concept-level adaptive diagnostic that reveals exactly how you learn.",
      },
    ],
  }),
  component: DiagnosticPage,
});

const MAX_QUESTIONS = 8;

type Phase = "intro" | "quiz" | "done";

function DiagnosticPage() {
  const [phase, setPhase] = useState<Phase>("intro");

  // Question pool: every placeholder question for the MVP.
  const pool: Question[] = useMemo(() => allQuestions, []);

  const conceptsCovered = useMemo(() => {
    const ids = Array.from(new Set(pool.map((q) => q.conceptId)));
    return ids
      .map((id) => getConcept(id)?.name)
      .filter((n): n is string => Boolean(n));
  }, [pool]);

  const estTimeMin = useMemo(() => {
    const sec = pool
      .slice(0, MAX_QUESTIONS)
      .reduce((sum, q) => sum + q.estimatedTimeSec, 0);
    return Math.max(1, Math.round(sec / 60));
  }, [pool]);

  if (phase === "intro") {
    return (
      <AppLayout>
        <IntroScreen
          totalQuestions={Math.min(MAX_QUESTIONS, pool.length)}
          estTimeMin={estTimeMin}
          concepts={conceptsCovered}
          onStart={() => setPhase("quiz")}
        />
      </AppLayout>
    );
  }

  if (phase === "quiz") {
    return (
      <AppLayout>
        <QuizFlow pool={pool} onFinish={() => setPhase("done")} />
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <CompleteScreen onRestart={() => setPhase("intro")} />
    </AppLayout>
  );
}

// ---------------- Intro ----------------
function IntroScreen({
  totalQuestions,
  estTimeMin,
  concepts,
  onStart,
}: {
  totalQuestions: number;
  estTimeMin: number;
  concepts: string[];
  onStart: () => void;
}) {
  return (
    <div className="animate-fade-in flex flex-col gap-6">
      <div className="glass floating rounded-[32px] p-6 sm:p-10">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-primary shadow-sm">
          <Sparkles className="h-3.5 w-3.5" />
          Learning Diagnostic
        </div>
        <h1 className="mt-3 font-display text-3xl font-extrabold leading-tight sm:text-4xl">
          Let&apos;s see how you learn
        </h1>
        <p className="mt-2 max-w-2xl text-base text-muted-foreground sm:text-lg">
          This is <b>not a test</b>. There are <b>no marks</b>. We simply want
          to understand how you learn — the moments that click, and the ones we
          can make easier.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <InfoTile
            icon={<BookOpen className="h-5 w-5" />}
            label="Questions"
            value={`${totalQuestions} adaptive`}
          />
          <InfoTile
            icon={<Clock className="h-5 w-5" />}
            label="Estimated time"
            value={`≈ ${estTimeMin} min`}
          />
          <InfoTile
            icon={<HeartHandshake className="h-5 w-5" />}
            label="Pressure"
            value="Zero"
          />
        </div>

        <div className="mt-6">
          <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
            Concepts covered
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {concepts.map((c) => (
              <span
                key={c}
                className="glass rounded-full px-3 py-1 text-xs font-semibold"
              >
                {c}
              </span>
            ))}
          </div>
        </div>

        <button
          onClick={onStart}
          className="mt-8 inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
          style={{ background: "var(--gradient-button)" }}
        >
          Start Diagnostic
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function InfoTile({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="glass flex items-center gap-3 rounded-2xl p-4">
      <span
        className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow"
        style={{ background: "var(--gradient-button)" }}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          {label}
        </div>
        <div className="truncate text-sm font-bold">{value}</div>
      </div>
    </div>
  );
}

// ---------------- Quiz ----------------
function QuizFlow({
  pool,
  onFinish,
}: {
  pool: Question[];
  onFinish: () => void;
}) {
  const [state, setState] = useState<DiagnosticState>(() => ({
    startedAt: Date.now(),
    asked: [],
    answers: [],
    currentDifficulty: "easy",
    finished: false,
  }));

  const [current, setCurrent] = useState<Question | undefined>(() =>
    pickNextQuestion(pool, {
      startedAt: Date.now(),
      asked: [],
      answers: [],
      currentDifficulty: "easy",
      finished: false,
    }),
  );

  const [answer, setAnswer] = useState<AnswerValue>(null);
  const [askedAt, setAskedAt] = useState<number>(() => Date.now());

  // Register the first served question in state.
  useEffect(() => {
    if (current && !state.asked.includes(current.id)) {
      setState((s) => ({ ...s, asked: [...s.asked, current.id] }));
      setAskedAt(Date.now());
      setAnswer(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  const totalAnswered = state.answers.length;
  const progressPct = Math.min(
    100,
    Math.round((totalAnswered / MAX_QUESTIONS) * 100),
  );

  if (!current) {
    // Pool exhausted before hitting the cap.
    finalizeAndExit(state, onFinish);
    return null;
  }

  const concept = getConcept(current.conceptId);
  const conceptQuestionCount = pool.filter(
    (q) => q.conceptId === current.conceptId,
  ).length;
  const conceptAnswered = state.answers.filter(
    (a) => a.conceptId === current.conceptId,
  ).length;

  const submit = () => {
    const correct = isAnswerCorrect(current, answer);
    const timeTakenSec = Math.max(1, Math.round((Date.now() - askedAt) / 1000));
    const record: DiagnosticAnswer = {
      questionId: current.id,
      conceptId: current.conceptId,
      bloom: current.bloom,
      difficulty: current.difficulty,
      correct,
      timeTakenSec,
      confidence: correct ? 0.75 : 0.4, // placeholder
    };
    const nextState: DiagnosticState = {
      ...state,
      answers: [...state.answers, record],
      currentDifficulty: nextDifficulty(state.currentDifficulty, correct),
    };
    setState(nextState);

    if (nextState.answers.length >= MAX_QUESTIONS) {
      finalizeAndExit(nextState, onFinish);
      return;
    }

    const next = pickNextQuestion(pool, nextState);
    if (!next) {
      finalizeAndExit(nextState, onFinish);
      return;
    }
    setState((s) => ({ ...s, asked: [...s.asked, next.id] }));
    setCurrent(next);
    setAnswer(null);
    setAskedAt(Date.now());
  };

  const canSubmit = answer !== null && !(Array.isArray(answer) && answer.length === 0);
  const remaining = Math.max(0, MAX_QUESTIONS - totalAnswered);

  return (
    <div className="animate-fade-in flex flex-col gap-5">
      {/* Progress header */}
      <div className="glass rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
              Question {totalAnswered + 1} of {MAX_QUESTIONS}
            </p>
            <h2 className="mt-1 truncate text-xl font-bold sm:text-2xl">
              {concept?.name ?? "Concept"}
            </h2>
            <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {current.bloom} · {current.difficulty}
            </p>
          </div>
          <div className="glass hidden shrink-0 items-center gap-2 rounded-full px-3 py-1.5 sm:flex">
            <Sparkles className="h-4 w-4 text-primary" />
            <span className="text-xs font-bold">
              {remaining} left
            </span>
          </div>
        </div>

        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/60">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${progressPct}%`,
              background: "var(--gradient-button)",
            }}
          />
        </div>

        <div className="mt-3 flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
          <span>Overall {progressPct}%</span>
          <span>
            {concept?.name}: {conceptAnswered}/{conceptQuestionCount}
          </span>
        </div>
      </div>

      {/* Question card */}
      <div key={current.id} className="glass animate-fade-in rounded-3xl p-5 sm:p-6">
        <h3 className="text-lg font-bold sm:text-xl">{current.prompt}</h3>
        <div className="mt-5">
          <QuestionRenderer
            question={current}
            value={answer}
            onChange={setAnswer}
          />
        </div>
      </div>

      <div className="flex justify-end">
        <button
          onClick={submit}
          disabled={!canSubmit}
          className="inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-all hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-40"
          style={{ background: "var(--gradient-button)" }}
        >
          {totalAnswered + 1 >= MAX_QUESTIONS ? "Submit" : "Next"}
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function finalizeAndExit(state: DiagnosticState, onFinish: () => void) {
  const durationSec = Math.round((Date.now() - state.startedAt) / 1000);
  diagnosticStorage.save({
    completedAt: Date.now(),
    durationSec,
    answers: state.answers,
  });
  // Fire-and-forget summarization so the console shows the concept-level shape.
  const summary = summarizeByConcept(
    state.answers,
    (id) => getConcept(id)?.name ?? id,
  );
  if (typeof console !== "undefined") {
    console.debug("[diagnostic] concept summary", summary);
  }
  onFinish();
}

// ---------------- Complete ----------------
function CompleteScreen({ onRestart }: { onRestart: () => void }) {
  const navigate = useNavigate();
  useEffect(() => {
    const t = window.setTimeout(() => navigate({ to: "/report" }), 1200);
    return () => window.clearTimeout(t);
  }, [navigate]);
  return (
    <div className="animate-fade-in grid min-h-[60vh] place-items-center">
      <div className="glass floating flex max-w-lg flex-col items-center gap-4 rounded-[32px] p-8 text-center sm:p-10">
        <div
          className="grid h-16 w-16 place-items-center rounded-3xl text-primary-foreground shadow-lg"
          style={{ background: "var(--gradient-button)" }}
        >
          <Sparkles className="h-7 w-7" />
        </div>
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">
          Diagnostic Completed
        </h1>
        <p className="max-w-md text-base text-muted-foreground">
          Amazing work. Generating your Learning MRI…
        </p>
        <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-2 text-sm font-semibold text-primary shadow-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          Preparing Learning Report…
        </div>
        <button
          onClick={onRestart}
          className="mt-4 text-xs font-bold uppercase tracking-wider text-muted-foreground underline-offset-4 hover:underline"
        >
          Restart diagnostic
        </button>
      </div>
    </div>
  );
}
