import { createFileRoute, Link, useNavigate, redirect } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { getConcept } from "@/modules/content";
import type { Question } from "@/modules/content/types";
import {
  pickAssessmentQuestions,
  gradeAssessment,
  buildImprovementReport,
  type AssessmentAnswer,
  type AssessmentResult,
  type ImprovementReport,
  type ConceptComparison,
  type BloomComparison,
} from "@/modules/assessment";
import { diagnosticStorage } from "@/modules/diagnostic";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BarChart3,
  BookOpen,
  Brain,
  CheckCircle2,
  Clock,
  Coins,
  Compass,
  LineChart,
  Mic,
  PartyPopper,
  RotateCcw,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  XCircle,
} from "lucide-react";


export const Route = createFileRoute("/assessment")({
  beforeLoad: () => { throw redirect({ to: "/dashboard" }); },
  validateSearch: (search: Record<string, unknown>) => ({
    concept: typeof search.concept === "string" ? search.concept : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Assessment — Edurance" },
      {
        name: "description",
        content:
          "Reflect on what you learned, then prove your mastery with an interactive assessment.",
      },
    ],
  }),
  component: () => (<AuthGuard><AssessmentPage /></AuthGuard>),
});

type Phase = "reflection" | "quiz" | "summary" | "comparison";

function formatSec(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function AssessmentPage() {
  const search = Route.useSearch();
  const conceptId = search.concept;
  // FIXME: mock catalog namespace mismatch — conceptId, when passed in from
  // /learn or /queue, is a real question-bank slug, but getConcept()
  // resolves against @/modules/content's mock catalog, a disjoint ID space.
  // This route is currently disabled (beforeLoad redirect); do not
  // re-enable it without fixing this lookup first.
  const concept = conceptId ? getConcept(conceptId) : undefined;
  const conceptName = concept?.name ?? "This Lesson";

  const [phase, setPhase] = useState<Phase>("reflection");
  const [reflection, setReflection] = useState("");

  const questions = useMemo(
    () => pickAssessmentQuestions(conceptId, 6),
    [conceptId],
  );

  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, AssessmentAnswer>>({});
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<AssessmentResult | null>(null);
  const timerRef = useRef<number | null>(null);

  // Timer while in quiz.
  useEffect(() => {
    if (phase !== "quiz") return;
    if (startedAt == null) setStartedAt(Date.now());
    const id = window.setInterval(() => {
      if (startedAt != null) {
        setElapsed(Math.floor((Date.now() - startedAt) / 1000));
      }
    }, 1000);
    timerRef.current = id;
    return () => window.clearInterval(id);
  }, [phase, startedAt]);

  const beginQuiz = () => {
    setPhase("quiz");
    setStartedAt(Date.now());
    setElapsed(0);
  };

  const setResponse = (
    qId: string,
    response: AssessmentAnswer["response"],
  ) => {
    setAnswers((prev) => ({
      ...prev,
      [qId]: {
        questionId: qId,
        response,
        timeSpentSec: elapsed,
      },
    }));
  };

  const submit = () => {
    const list = questions.map<AssessmentAnswer>(
      (q) => answers[q.id] ?? { questionId: q.id, response: null, timeSpentSec: 0 },
    );
    setResult(gradeAssessment(questions, list, elapsed));
    setPhase("summary");
  };

  if (questions.length === 0) {
    return (
      <AppLayout>
        <div className="glass rounded-3xl p-8 text-center">
          <h1 className="font-display text-2xl font-extrabold">
            No assessment available yet
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Complete a lesson to unlock your assessment.
          </p>
          <Link
            to="/queue"
            className="mt-6 inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold text-primary-foreground shadow"
            style={{ background: "var(--gradient-button)" }}
          >
            <Compass className="h-4 w-4" />
            Back to Roadmap
          </Link>
        </div>
      </AppLayout>
    );
  }

  if (phase === "reflection") {
    return (
      <AppLayout>
        <ReflectionScreen
          conceptName={conceptName}
          reflection={reflection}
          onChange={setReflection}
          onContinue={beginQuiz}
          onSkip={beginQuiz}
        />
      </AppLayout>
    );
  }

  if (phase === "summary" && result) {
    return (
      <AppLayout>
        <AssessmentSummary
          conceptName={conceptName}
          result={result}
          reflection={reflection}
          onRetake={() => {
            setAnswers({});
            setIdx(0);
            setStartedAt(null);
            setElapsed(0);
            setResult(null);
            setPhase("reflection");
          }}
          onViewComparison={() => setPhase("comparison")}
        />
      </AppLayout>
    );
  }

  if (phase === "comparison" && result) {
    const list = questions.map<AssessmentAnswer>(
      (q) => answers[q.id] ?? { questionId: q.id, response: null, timeSpentSec: 0 },
    );
    const stored = diagnosticStorage.load();
    const improvement = buildImprovementReport({
      diagnosticAnswers: stored?.answers ?? [],
      assessmentQuestions: questions,
      assessmentAnswers: list,
      assessment: result,
      // Placeholder: assume ~4 min of teaching time per completed lesson.
      teachingTimeSec: 4 * 60,
    });
    return (
      <AppLayout>
        <ComparisonReport
          conceptName={conceptName}
          report={improvement}
          onBack={() => setPhase("summary")}
        />
      </AppLayout>
    );
  }


  const q = questions[idx];
  // FIXME: mock catalog namespace mismatch — see note above.
  const qConcept = getConcept(q.conceptId);
  const remaining = questions.length - idx - 1;
  const progressPct = Math.round(((idx) / questions.length) * 100);

  return (
    <AppLayout>
      <div className="animate-fade-in flex flex-col gap-5">
        {/* Header */}
        <section
          className="glass floating relative overflow-hidden rounded-[32px] p-5 text-white sm:p-6"
          style={{ background: "var(--gradient-hero)" }}
        >
          <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-white/20 blur-3xl" />
          <div className="relative flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em]">
                <Brain className="h-3.5 w-3.5" />
                Assessment
              </div>
              <h1 className="mt-2 font-display text-2xl font-extrabold leading-tight sm:text-3xl">
                {conceptName}
              </h1>
              <p className="mt-1 text-sm opacity-90">
                Question {idx + 1} of {questions.length} · {remaining} remaining
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-xs font-bold">
                <Clock className="h-3.5 w-3.5" />
                {formatSec(elapsed)}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-xs font-bold">
                <Target className="h-3.5 w-3.5" />
                {qConcept?.name ?? "Concept"}
              </span>
            </div>
          </div>
          <div className="relative mt-5 h-2.5 w-full overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full bg-white transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </section>

        {/* Question card */}
        <section className="glass rounded-3xl p-5 sm:p-6">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
              {q.type.replace("_", " ")}
            </span>
            <span className="rounded-full bg-white/70 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {q.bloom}
            </span>
            <span className="rounded-full bg-white/70 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {q.difficulty}
            </span>
          </div>
          <h2 className="font-display text-xl font-extrabold leading-snug sm:text-2xl">
            {q.prompt}
          </h2>

          <div className="mt-5">
            <QuestionInput
              q={q}
              value={answers[q.id]?.response ?? null}
              onChange={(r) => setResponse(q.id, r)}
            />
          </div>
        </section>

        {/* Nav */}
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
          <button
            onClick={() => setIdx((i) => Math.max(0, i - 1))}
            disabled={idx === 0}
            className="glass inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold text-foreground/80 shadow disabled:opacity-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Previous
          </button>
          {idx < questions.length - 1 ? (
            <button
              onClick={() => setIdx((i) => i + 1)}
              className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-white shadow-lg transition-transform hover:scale-[1.02]"
              style={{ background: "var(--gradient-button)" }}
            >
              Next
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              onClick={submit}
              className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
              style={{ background: "var(--gradient-button)" }}
            >
              Submit Assessment
              <CheckCircle2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </AppLayout>
  );
}

/* -------------------- Reflection Screen -------------------- */

function ReflectionScreen({
  conceptName,
  reflection,
  onChange,
  onContinue,
  onSkip,
}: {
  conceptName: string;
  reflection: string;
  onChange: (v: string) => void;
  onContinue: () => void;
  onSkip: () => void;
}) {
  return (
    <div className="animate-fade-in flex flex-col gap-6">
      <section
        className="glass floating relative overflow-hidden rounded-[32px] p-6 text-white sm:p-8"
        style={{ background: "var(--gradient-hero)" }}
      >
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/20 blur-3xl" />
        <div className="relative flex flex-col gap-3">
          <div className="inline-flex w-fit items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em]">
            <Sparkles className="h-3.5 w-3.5" />
            Reflection · Not Graded
          </div>
          <h1 className="font-display text-3xl font-extrabold leading-tight sm:text-4xl">
            What did you learn about {conceptName}?
          </h1>
          <p className="max-w-xl text-sm opacity-90 sm:text-base">
            Before your assessment, take a moment to explain the idea in your
            own words. This helps your brain lock it in.
          </p>
        </div>
      </section>

      <section className="glass rounded-3xl p-5 sm:p-6">
        <label className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
          Your reflection
        </label>
        <textarea
          value={reflection}
          onChange={(e) => onChange(e.target.value)}
          placeholder={`In your own words: what is ${conceptName}? What example would you give a friend?`}
          className="mt-2 h-40 w-full resize-none rounded-2xl border border-white/60 bg-white/70 p-4 text-sm outline-none focus:ring-2 focus:ring-primary"
        />
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled
            title="Voice reflection — coming soon"
            className="inline-flex items-center gap-2 rounded-2xl border-2 border-dashed border-white/70 bg-white/60 px-4 py-2.5 text-xs font-bold text-muted-foreground"
          >
            <Mic className="h-4 w-4" />
            Voice Reflection (coming soon)
          </button>
          <span className="text-[11px] text-muted-foreground">
            You can type or skip — this is just for you.
          </span>
        </div>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
        <button
          onClick={onSkip}
          className="glass inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold text-foreground/80 shadow"
        >
          Skip Reflection
        </button>
        <button
          onClick={onContinue}
          className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
          style={{ background: "var(--gradient-button)" }}
        >
          Start Assessment
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

/* -------------------- Assessment Summary -------------------- */

function AssessmentSummary({
  conceptName,
  result,
  reflection,
  onRetake,
  onViewComparison,
}: {
  conceptName: string;
  result: AssessmentResult;
  reflection: string;
  onRetake: () => void;
  onViewComparison: () => void;
}) {

  const passed = result.scorePct >= 60;
  return (
    <div className="animate-fade-in flex flex-col gap-6">
      <section
        className="glass floating relative overflow-hidden rounded-[32px] p-6 text-white sm:p-8"
        style={{ background: "var(--gradient-hero)" }}
      >
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/20 blur-3xl" />
        <div className="relative flex flex-col gap-4">
          <div className="inline-flex w-fit items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em]">
            <PartyPopper className="h-3.5 w-3.5" />
            Assessment Complete
          </div>
          <h1 className="font-display text-3xl font-extrabold leading-tight sm:text-4xl">
            {conceptName}
          </h1>
          <p className="max-w-xl text-sm opacity-90 sm:text-base">
            {passed
              ? "Great work — you're showing real mastery."
              : "Good effort — let's revisit a few ideas and try again."}
          </p>
          <div className="mt-1 flex flex-wrap gap-2">
            <HeroChip icon={<Trophy className="h-3.5 w-3.5" />}>
              Score {result.scorePct}%
            </HeroChip>
            <HeroChip icon={<Target className="h-3.5 w-3.5" />}>
              Accuracy {result.accuracyPct}%
            </HeroChip>
            <HeroChip icon={<Clock className="h-3.5 w-3.5" />}>
              {formatSec(result.timeTakenSec)} taken
            </HeroChip>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard
          label="Correct"
          value={result.correct}
          icon={<CheckCircle2 className="h-5 w-5" />}
          bg="var(--gradient-plant)"
        />
        <StatCard
          label="Incorrect"
          value={result.incorrect + result.skipped}
          icon={<XCircle className="h-5 w-5" />}
          bg="var(--gradient-time)"
        />
        <StatCard
          label="XP Earned"
          value={result.xpEarned}
          suffix="XP"
          icon={<Trophy className="h-5 w-5" />}
          bg="var(--xp, var(--gradient-button))"
        />
        <StatCard
          label="Coins"
          value={result.coinsEarned}
          suffix="Coins"
          icon={<Coins className="h-5 w-5" />}
          bg="var(--coin, var(--gradient-button))"
        />
      </section>

      <section className="glass rounded-3xl p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <div
            className="grid h-10 w-10 place-items-center rounded-2xl text-primary-foreground shadow-md"
            style={{ background: "var(--gradient-button)" }}
          >
            <Sparkles className="h-5 w-5" />
          </div>
          <h3 className="text-lg font-bold">Concept-wise performance</h3>
        </div>
        <ul className="mt-4 flex flex-col gap-3">
          {result.perConcept.map((c) => (
            <li key={c.conceptId} className="rounded-2xl bg-white/70 p-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-bold">{c.conceptName}</span>
                <span className="text-xs font-semibold text-muted-foreground">
                  {c.correct}/{c.total} · {c.accuracyPct}%
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/60">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${c.accuracyPct}%`,
                    background:
                      c.accuracyPct >= 70
                        ? "var(--gradient-plant)"
                        : c.accuracyPct >= 40
                          ? "var(--gradient-time)"
                          : "var(--gradient-hero)",
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      </section>

      {reflection.trim().length > 0 && (
        <section className="glass rounded-3xl p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <div
              className="grid h-10 w-10 place-items-center rounded-2xl text-white shadow-md"
              style={{ background: "var(--gradient-plant)" }}
            >
              <BookOpen className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-bold">Your Reflection</h3>
          </div>
          <p className="mt-3 whitespace-pre-wrap rounded-2xl bg-white/70 p-4 text-sm text-foreground/85">
            {reflection}
          </p>
        </section>
      )}

      <section className="glass rounded-3xl p-5 text-center sm:p-6">
        <div className="flex flex-col items-center gap-3">
          <div
            className="grid h-12 w-12 place-items-center rounded-2xl text-white shadow-md"
            style={{ background: "var(--gradient-hero)" }}
          >
            <TrendingUp className="h-6 w-6" />
          </div>
          <h3 className="font-display text-lg font-extrabold sm:text-xl">
            See how far you've come
          </h3>
          <p className="max-w-md text-sm text-muted-foreground">
            Compare your diagnostic to this assessment — improvement per
            concept, per Bloom level, and total learning time.
          </p>
          <button
            onClick={onViewComparison}
            className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
            style={{ background: "var(--gradient-button)" }}
          >
            <BarChart3 className="h-4 w-4" />
            View Before vs After Report
          </button>
        </div>
      </section>

      <section className="flex flex-col gap-3 pb-4 sm:flex-row sm:justify-between">
        <button
          onClick={onRetake}
          className="glass inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold text-foreground/80 shadow"
        >
          <RotateCcw className="h-4 w-4" />
          Retake Assessment
        </button>
        <Link
          to="/queue"
          className="glass inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold text-foreground/80 shadow"
        >
          <Compass className="h-4 w-4" />
          Back to Roadmap
        </Link>
        <Link
          to="/dashboard"
          className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
          style={{ background: "var(--gradient-button)" }}
        >
          Back to Dashboard
          <ArrowRight className="h-4 w-4" />
        </Link>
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

/* -------------------- Question Input Renderers -------------------- */

function QuestionInput({
  q,
  value,
  onChange,
}: {
  q: Question;
  value: AssessmentAnswer["response"];
  onChange: (v: AssessmentAnswer["response"]) => void;
}) {
  switch (q.type) {
    case "mcq":
    case "true_false":
    case "image":
      return <ChoiceInput q={q} value={value as string | null} onChange={onChange} />;
    case "drag_drop":
      return <MultiSelectInput q={q} value={(value as string[] | null) ?? []} onChange={onChange} />;
    case "sort":
    case "order":
      return <OrderInput q={q} value={value as string[] | null} onChange={onChange} />;
    case "match":
      return (
        <MatchInput
          q={q}
          value={(value as Record<string, string> | null) ?? {}}
          onChange={onChange}
        />
      );
  }
}

function ChoiceInput({
  q,
  value,
  onChange,
}: {
  q: Question;
  value: string | null;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      {q.type === "image" && (
        <div className="mb-2 grid h-32 place-items-center rounded-2xl bg-white/60 text-xs font-semibold text-muted-foreground">
          [Image Placeholder]
        </div>
      )}
      {q.options?.map((opt) => {
        const selected = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`rounded-2xl px-4 py-3 text-left text-sm font-semibold shadow-sm transition-transform ${selected
                ? "scale-[1.01] bg-primary text-primary-foreground"
                : "bg-white/80 hover:bg-white"
              }`}
          >
            {opt.text}
          </button>
        );
      })}
    </div>
  );
}

function MultiSelectInput({
  q,
  value,
  onChange,
}: {
  q: Question;
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const toggle = (id: string) => {
    onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  };
  return (
    <div>
      <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        Select all that apply
      </p>
      <div className="flex flex-wrap gap-2">
        {q.options?.map((opt) => {
          const on = value.includes(opt.id);
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => toggle(opt.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold shadow-sm ${on ? "bg-primary text-primary-foreground" : "bg-white/80 text-foreground"
                }`}
            >
              {on ? <CheckCircle2 className="h-4 w-4" /> : null}
              {opt.text}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function OrderInput({
  q,
  value,
  onChange,
}: {
  q: Question;
  value: string[] | null;
  onChange: (v: string[]) => void;
}) {
  const initial = useMemo(() => q.options?.map((o) => o.id) ?? [], [q]);
  const order = value ?? initial;
  useEffect(() => {
    if (value === null) onChange(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.id]);
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const labelFor = (id: string) => q.options?.find((o) => o.id === id)?.text ?? id;
  return (
    <ol className="flex flex-col gap-2">
      {order.map((id, i) => (
        <li
          key={id}
          className="flex items-center gap-3 rounded-2xl bg-white/80 px-3 py-2.5 shadow-sm"
        >
          <span
            className="grid h-8 w-8 shrink-0 place-items-center rounded-xl font-display text-sm font-extrabold text-primary-foreground shadow"
            style={{ background: "var(--gradient-button)" }}
          >
            {i + 1}
          </span>
          <span className="min-w-0 flex-1 text-sm font-bold">{labelFor(id)}</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => move(i, -1)}
              disabled={i === 0}
              className="grid h-8 w-8 place-items-center rounded-full bg-white text-foreground shadow disabled:opacity-40"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => move(i, 1)}
              disabled={i === order.length - 1}
              className="grid h-8 w-8 place-items-center rounded-full bg-white text-foreground shadow disabled:opacity-40"
            >
              <ArrowDown className="h-4 w-4" />
            </button>
          </div>
        </li>
      ))}
    </ol>
  );
}

function MatchInput({
  q,
  value,
  onChange,
}: {
  q: Question;
  value: Record<string, string>;
  onChange: (v: Record<string, string>) => void;
}) {
  // In our data model for "match", correctAnswer is Record<leftId,rightId>.
  const correct = q.correctAnswer as Record<string, string>;
  const leftIds = Object.keys(correct);
  const rightIds = Object.values(correct);
  const [activeLeft, setActiveLeft] = useState<string | null>(null);
  const labelFor = (id: string) => q.options?.find((o) => o.id === id)?.text ?? id;

  const pickRight = (rightId: string) => {
    if (!activeLeft) return;
    // Ensure right is unique across pairs.
    const cleaned: Record<string, string> = {};
    for (const [l, r] of Object.entries(value)) {
      if (r !== rightId && l !== activeLeft) cleaned[l] = r;
    }
    cleaned[activeLeft] = rightId;
    onChange(cleaned);
    setActiveLeft(null);
  };

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Pick from the left…
        </p>
        {leftIds.map((id) => {
          const paired = value[id];
          const active = activeLeft === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveLeft(active ? null : id)}
              className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left text-sm font-bold shadow-sm ${active ? "bg-primary text-primary-foreground" : "bg-white/80"
                }`}
            >
              <span>{labelFor(id)}</span>
              {paired && (
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  → {labelFor(paired)}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          …then match on the right
        </p>
        {rightIds.map((id) => {
          const taken = Object.values(value).includes(id);
          return (
            <button
              key={id}
              type="button"
              disabled={!activeLeft || taken}
              onClick={() => pickRight(id)}
              className={`rounded-2xl px-3 py-2 text-left text-sm font-bold shadow-sm ${taken
                  ? "bg-emerald-500/20 text-emerald-700"
                  : activeLeft
                    ? "bg-white/90"
                    : "bg-white/60 text-muted-foreground"
                }`}
            >
              {labelFor(id)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* -------------------- Comparison Report -------------------- */

function ComparisonReport({
  conceptName,
  report,
  onBack,
}: {
  conceptName: string;
  report: ImprovementReport;
  onBack: () => void;
}) {
  const delta = report.overallImprovementPct;
  const positive = delta >= 0;
  const learningMin = Math.max(1, Math.round(report.totalLearningTimeSec / 60));
  const headline = positive
    ? `You improved by +${delta}%`
    : `You dipped ${delta}% — let's practice more.`;

  return (
    <div className="animate-fade-in flex flex-col gap-6">
      {/* Hero */}
      <section
        className="glass floating relative overflow-hidden rounded-[32px] p-6 text-white sm:p-8"
        style={{ background: "var(--gradient-hero)" }}
      >
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/20 blur-3xl" />
        <div className="relative flex flex-col gap-3">
          <div className="inline-flex w-fit items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em]">
            <TrendingUp className="h-3.5 w-3.5" />
            Before vs After · {conceptName}
          </div>
          <h1 className="font-display text-3xl font-extrabold leading-tight sm:text-4xl">
            {headline}
          </h1>
          <p className="max-w-xl text-sm opacity-90 sm:text-base">
            Diagnostic {report.beforePct}% → Assessment {report.afterPct}%.
            Same student, sharper thinking.
          </p>

          {/* Big before/after bar */}
          <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
            <BigScorePill label="Diagnostic" value={report.beforePct} tone="soft" />
            <span className="hidden text-2xl font-extrabold sm:block">→</span>
            <BigScorePill label="Assessment" value={report.afterPct} tone="solid" />
          </div>
          <DeltaBadge delta={delta} />
        </div>
      </section>

      {/* Top-line stats */}
      <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard
          label="Overall Improvement"
          value={`${delta >= 0 ? "+" : ""}${delta}%`}
          icon={<TrendingUp className="h-5 w-5" />}
          bg="var(--gradient-plant)"
        />
        <StatCard
          label="Concepts Mastered"
          value={`${report.conceptsMastered.length}`}
          suffix={`of ${report.concepts.length}`}
          icon={<Trophy className="h-5 w-5" />}
          bg="var(--gradient-button)"
        />
        <StatCard
          label="Remaining"
          value={report.remainingConcepts.length}
          icon={<Target className="h-5 w-5" />}
          bg="var(--gradient-time)"
        />
        <StatCard
          label="Learning Time"
          value={`${learningMin}m`}
          icon={<Clock className="h-5 w-5" />}
          bg="var(--gradient-hero)"
        />
      </section>

      {/* Concept improvement chart */}
      <section className="glass rounded-3xl p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <div
            className="grid h-10 w-10 place-items-center rounded-2xl text-primary-foreground shadow-md"
            style={{ background: "var(--gradient-button)" }}
          >
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold">Concept improvement</h3>
            <p className="text-xs text-muted-foreground">
              Diagnostic score (light) vs Assessment score (bold).
            </p>
          </div>
        </div>
        <ul className="mt-4 flex flex-col gap-4">
          {report.concepts.length === 0 && (
            <li className="rounded-2xl bg-white/70 p-3 text-sm text-muted-foreground">
              Take a diagnostic to see per-concept comparisons.
            </li>
          )}
          {report.concepts.map((c) => (
            <ConceptComparisonRow key={c.conceptId} c={c} />
          ))}
        </ul>
      </section>

      {/* Highlight cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <HighlightCard
          icon={<Sparkles className="h-5 w-5" />}
          bg="var(--gradient-plant)"
          title="Strongest improvement"
          empty="Complete more concepts to see a standout."
          concept={report.strongestImprovement}
          detail={(c) =>
            `${c.beforePct}% → ${c.afterPct}% (${c.deltaPct >= 0 ? "+" : ""}${c.deltaPct}%)`
          }
        />
        <HighlightCard
          icon={<Target className="h-5 w-5" />}
          bg="var(--gradient-time)"
          title="Needs more practice"
          empty="Nothing to practice — every concept is strong!"
          concepts={report.needsMorePractice.slice(0, 3)}
          detail={(c) => `${c.afterPct}% mastery`}
        />
      </div>

      {/* Bloom improvement */}
      <section className="glass rounded-3xl p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <div
            className="grid h-10 w-10 place-items-center rounded-2xl text-white shadow-md"
            style={{ background: "var(--gradient-hero)" }}
          >
            <LineChart className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold">Bloom-level improvement</h3>
            <p className="text-xs text-muted-foreground">
              Remember → Understand → Apply.
            </p>
          </div>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {report.bloom.map((b) => (
            <BloomCard key={b.level} b={b} />
          ))}
        </div>
      </section>

      {/* Mastered vs Remaining */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <ConceptList
          title="Concepts mastered"
          icon={<CheckCircle2 className="h-5 w-5" />}
          bg="var(--gradient-plant)"
          concepts={report.conceptsMastered}
          empty="No concepts mastered yet — keep going!"
          showDelta
        />
        <ConceptList
          title="Remaining concepts"
          icon={<BookOpen className="h-5 w-5" />}
          bg="var(--gradient-time)"
          concepts={report.remainingConcepts}
          empty="You mastered everything — brilliant work!"
          showDelta
        />
      </div>

      {/* Bottom actions */}
      <section className="flex flex-col gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <button
          onClick={onBack}
          className="glass inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold text-foreground/80 shadow"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Summary
        </button>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link
            to="/queue"
            className="glass inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold text-foreground/80 shadow"
          >
            <Compass className="h-4 w-4" />
            Continue Learning
          </Link>
          <Link
            to="/report"
            className="glass inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold text-foreground/80 shadow"
          >
            <BookOpen className="h-4 w-4" />
            View Full Report
          </Link>
          <Link
            to="/dashboard"
            className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
            style={{ background: "var(--gradient-button)" }}
          >
            Back to Dashboard
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}

function BigScorePill({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "soft" | "solid";
}) {
  return (
    <div
      className={`rounded-3xl p-4 text-center ${tone === "solid" ? "bg-white text-foreground" : "bg-white/20"
        }`}
    >
      <div
        className={`text-[10px] font-bold uppercase tracking-[0.18em] ${tone === "solid" ? "text-primary" : "text-white/80"
          }`}
      >
        {label}
      </div>
      <div
        className={`font-display text-4xl font-extrabold tabular-nums ${tone === "solid" ? "" : "text-white"
          }`}
      >
        {value}%
      </div>
    </div>
  );
}

function DeltaBadge({ delta }: { delta: number }) {
  const positive = delta >= 0;
  return (
    <div className="mt-1 inline-flex w-fit items-center gap-2 rounded-full bg-white/20 px-3 py-1.5 text-xs font-bold">
      <TrendingUp className={`h-3.5 w-3.5 ${positive ? "" : "rotate-180"}`} />
      {positive ? "+" : ""}
      {delta}% improvement
    </div>
  );
}

function ConceptComparisonRow({ c }: { c: ConceptComparison }) {
  const positive = c.deltaPct >= 0;
  return (
    <li className="rounded-2xl bg-white/70 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-bold">{c.conceptName}</span>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${positive
              ? "bg-emerald-500/15 text-emerald-700"
              : "bg-rose-500/15 text-rose-700"
            }`}
        >
          <TrendingUp className={`h-3 w-3 ${positive ? "" : "rotate-180"}`} />
          {positive ? "+" : ""}
          {c.deltaPct}%
        </span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span className="w-14 shrink-0 text-[11px] font-semibold text-muted-foreground">
          Before
        </span>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/70">
          <div
            className="h-full rounded-full bg-slate-400/70"
            style={{ width: `${c.beforePct}%` }}
          />
        </div>
        <span className="w-10 shrink-0 text-right text-[11px] font-bold tabular-nums">
          {c.beforePct}%
        </span>
      </div>
      <div className="mt-1.5 flex items-center gap-2">
        <span className="w-14 shrink-0 text-[11px] font-semibold text-muted-foreground">
          After
        </span>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/70">
          <div
            className="h-full rounded-full"
            style={{
              width: `${c.afterPct}%`,
              background:
                c.afterPct >= 70
                  ? "var(--gradient-plant)"
                  : c.afterPct >= 40
                    ? "var(--gradient-time)"
                    : "var(--gradient-hero)",
            }}
          />
        </div>
        <span className="w-10 shrink-0 text-right text-[11px] font-bold tabular-nums">
          {c.afterPct}%
        </span>
      </div>
    </li>
  );
}

function HighlightCard({
  icon,
  bg,
  title,
  empty,
  concept,
  concepts,
  detail,
}: {
  icon: React.ReactNode;
  bg: string;
  title: string;
  empty: string;
  concept?: ConceptComparison | null;
  concepts?: ConceptComparison[];
  detail: (c: ConceptComparison) => string;
}) {
  const list = concepts ?? (concept ? [concept] : []);
  return (
    <div className="glass rounded-3xl p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <div
          className="grid h-10 w-10 place-items-center rounded-2xl text-white shadow-md"
          style={{ background: bg }}
        >
          {icon}
        </div>
        <h3 className="text-lg font-bold">{title}</h3>
      </div>
      {list.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-white/70 p-3 text-sm text-muted-foreground">
          {empty}
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {list.map((c) => (
            <li
              key={c.conceptId}
              className="flex items-center justify-between gap-3 rounded-2xl bg-white/80 px-3 py-2 text-sm"
            >
              <span className="min-w-0 truncate font-bold">{c.conceptName}</span>
              <span className="shrink-0 text-xs font-semibold text-muted-foreground">
                {detail(c)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function BloomCard({ b }: { b: BloomComparison }) {
  const positive = b.deltaPct >= 0;
  return (
    <div className="rounded-2xl bg-white/70 p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-bold">{b.label}</span>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${positive
              ? "bg-emerald-500/15 text-emerald-700"
              : "bg-rose-500/15 text-rose-700"
            }`}
        >
          {positive ? "+" : ""}
          {b.deltaPct}%
        </span>
      </div>
      <div className="mt-3 flex items-end gap-2">
        <div className="flex flex-1 flex-col items-center gap-1">
          <div className="relative flex h-24 w-full items-end justify-center">
            <div
              className="w-8 rounded-t-lg bg-slate-400/70"
              style={{ height: `${Math.max(4, b.beforePct)}%` }}
              title={`Before ${b.beforePct}%`}
            />
          </div>
          <span className="text-[10px] font-semibold text-muted-foreground">
            Before
          </span>
          <span className="text-xs font-bold tabular-nums">{b.beforePct}%</span>
        </div>
        <div className="flex flex-1 flex-col items-center gap-1">
          <div className="relative flex h-24 w-full items-end justify-center">
            <div
              className="w-8 rounded-t-lg"
              style={{
                height: `${Math.max(4, b.afterPct)}%`,
                background: "var(--gradient-button)",
              }}
              title={`After ${b.afterPct}%`}
            />
          </div>
          <span className="text-[10px] font-semibold text-muted-foreground">
            After
          </span>
          <span className="text-xs font-bold tabular-nums">{b.afterPct}%</span>
        </div>
      </div>
    </div>
  );
}

function ConceptList({
  title,
  icon,
  bg,
  concepts,
  empty,
  showDelta,
}: {
  title: string;
  icon: React.ReactNode;
  bg: string;
  concepts: ConceptComparison[];
  empty: string;
  showDelta?: boolean;
}) {
  return (
    <div className="glass rounded-3xl p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <div
          className="grid h-10 w-10 place-items-center rounded-2xl text-white shadow-md"
          style={{ background: bg }}
        >
          {icon}
        </div>
        <h3 className="text-lg font-bold">
          {title}{" "}
          <span className="text-sm font-semibold text-muted-foreground">
            ({concepts.length})
          </span>
        </h3>
      </div>
      {concepts.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-white/70 p-3 text-sm text-muted-foreground">
          {empty}
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {concepts.map((c) => (
            <li
              key={c.conceptId}
              className="flex items-center justify-between gap-3 rounded-2xl bg-white/80 px-3 py-2 text-sm"
            >
              <span className="min-w-0 truncate font-bold">{c.conceptName}</span>
              <span className="shrink-0 text-xs font-semibold text-muted-foreground">
                {c.afterPct}%
                {showDelta &&
                  ` · ${c.deltaPct >= 0 ? "+" : ""}${c.deltaPct}%`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

