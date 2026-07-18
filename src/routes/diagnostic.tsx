import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import {
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  HeartHandshake,
  Loader2,
  Sparkles,
  Timer,
} from "lucide-react";
import { session } from "@/modules/auth/session";
import {
  DIAGNOSTIC_SUBJECT_LABEL,
  loadDiagnosticPaper,
  type DiagnosticPaper,
  type DiagnosticQuestion,
} from "@/data/diagnostics";
import { diagnosticStorage } from "@/modules/diagnostic";
import { diagnosticService, type DiagnosticAttempt } from "@/modules/diagnostic/service";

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
  component: () => (<AuthGuard><DiagnosticPage /></AuthGuard>),
});

type Phase = "instructions" | "quiz" | "done";

function DiagnosticPage() {
  const [phase, setPhase] = useState<Phase>("instructions");
  const [paper, setPaper] = useState<DiagnosticPaper | null>(null);
  const [attempt, setAttempt] = useState<DiagnosticAttempt | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  // Load the correct paper for the student's Board + Grade after mount so
  // we read localStorage on the client only (avoids SSR hydration drift).
  useEffect(() => {
    const s = session.get();
    setPaper(
      loadDiagnosticPaper(s.onboarding.board, s.onboarding.grade),
    );
  }, []);

  const beginAttempt = async () => {
    if (starting) return;
    setStartError(null);
    setStarting(true);
    try {
      const s = session.get();
      const board = s.onboarding.board;
      const grade = s.onboarding.grade;
      if (!board || !grade) {
        throw new Error("Missing board or grade. Please complete onboarding first.");
      }
      const a = await diagnosticService.start({ board, grade });
      setAttempt(a);
      setPhase("quiz");
    } catch (e) {
      setStartError(e instanceof Error ? e.message : "Could not start diagnostic.");
    } finally {
      setStarting(false);
    }
  };

  if (!paper) {
    return (
      <AppLayout>
        <div className="grid min-h-[50vh] place-items-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      </AppLayout>
    );
  }

  if (phase === "instructions") {
    return (
      <AppLayout>
        <InstructionsScreen
          paper={paper}
          onStart={beginAttempt}
          starting={starting}
          error={startError}
        />
      </AppLayout>
    );
  }

  if (phase === "quiz" && attempt) {
    return (
      <AppLayout>
        <QuizFlow
          paper={paper}
          attempt={attempt}
          onFinish={() => setPhase("done")}
        />
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <CompleteScreen
        onRestart={() => {
          setAttempt(null);
          setPhase("instructions");
        }}
      />
    </AppLayout>
  );
}


// ---------------- Instructions ----------------
function InstructionsScreen({
  paper,
  onStart,
  starting,
  error,
}: {
  paper: DiagnosticPaper;
  onStart: () => void;
  starting: boolean;
  error: string | null;
}) {
  const subjectCounts = paper.questions.reduce<Record<string, number>>(
    (acc, q) => {
      acc[q.subject] = (acc[q.subject] ?? 0) + 1;
      return acc;
    },
    {},
  );
  const types = Array.from(new Set(paper.questions.map((q) => q.type))).map(
    (t) =>
      t === "mcq"
        ? "MCQ"
        : t === "fill_blank"
          ? "Fill in the blanks"
          : "One-word answer",
  );

  return (
    <div className="animate-fade-in flex flex-col gap-6">
      <div className="glass floating rounded-[32px] p-6 sm:p-10">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-primary shadow-sm">
          <Sparkles className="h-3.5 w-3.5" />
          Learning Diagnostic
        </div>
        <h1 className="mt-3 font-display text-3xl font-extrabold leading-tight sm:text-4xl">
          {paper.title}
        </h1>
        <p className="mt-2 max-w-2xl text-base text-muted-foreground sm:text-lg">
          This is <b>not an exam</b>. There is <b>no negative marking</b>. Answer
          honestly — your personalized Learning MRI Report is generated the
          moment you finish.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-4">
          <InfoTile
            icon={<Timer className="h-5 w-5" />}
            label="Time limit"
            value={`${paper.durationMin} minutes`}
          />
          <InfoTile
            icon={<BookOpen className="h-5 w-5" />}
            label="Total questions"
            value={`${paper.questions.length}`}
          />
          <InfoTile
            icon={<Clock className="h-5 w-5" />}
            label="Subjects"
            value={Object.keys(subjectCounts)
              .map(
                (k) =>
                  `${DIAGNOSTIC_SUBJECT_LABEL[k as keyof typeof DIAGNOSTIC_SUBJECT_LABEL]} (${subjectCounts[k]})`,
              )
              .join(" · ")}
          />
          <InfoTile
            icon={<HeartHandshake className="h-5 w-5" />}
            label="Question types"
            value={types.join(", ")}
          />
        </div>

        <div className="mt-6 rounded-3xl bg-white/70 p-5">
          <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
            Instructions
          </div>
          <ul className="mt-3 space-y-2 text-sm">
            {[
              "This is not an exam. Answer honestly.",
              "There is no negative marking.",
              "Complete the diagnostic in one sitting.",
              "Your personalized Learning MRI will be generated afterwards.",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2">
                <span
                  className="mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-full text-primary-foreground"
                  style={{ background: "var(--gradient-button)" }}
                >
                  <Check className="h-3 w-3" />
                </span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>

        <button
          onClick={onStart}
          disabled={starting}
          className="mt-8 inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-60"
          style={{ background: "var(--gradient-button)" }}
        >
          {starting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Starting…
            </>
          ) : (
            <>
              Begin Diagnostic
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
        {error ? (
          <p className="mt-3 text-sm font-semibold text-destructive" role="alert">
            {error}
          </p>
        ) : null}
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
    <div className="glass flex items-start gap-3 rounded-2xl p-4">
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
        <div className="text-sm font-bold leading-snug">{value}</div>
      </div>
    </div>
  );
}

// ---------------- Quiz ----------------
type AnswerMap = Record<string, string>;

function QuizFlow({
  paper,
  attempt,
  onFinish,
}: {
  paper: DiagnosticPaper;
  attempt: DiagnosticAttempt;
  onFinish: () => void;
}) {
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [remainingSec, setRemainingSec] = useState(paper.durationMin * 60);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const startedAtRef = useRef<number>(Date.now());
  const finishedRef = useRef(false);

  const current = paper.questions[idx];
  const total = paper.questions.length;
  const progressPct = Math.round(((idx + (answers[current.id] ? 1 : 0)) / total) * 100);

  const finalize = async () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setSubmitError(null);
    setSubmitting(true);
    const durationSec = Math.round((Date.now() - startedAtRef.current) / 1000);
    const records = paper.questions.map((q) => {
      const given = (answers[q.id] ?? "").trim();
      const correct = given
        ? given.toLowerCase() === q.answer.trim().toLowerCase()
        : false;
      return {
        questionId: q.id,
        conceptId: q.subject, // subject-level bucket for placeholder reports
        bloom: "remember" as const,
        difficulty: "easy" as const,
        correct,
        timeTakenSec: Math.max(1, Math.round(durationSec / total)),
        confidence: correct ? 0.75 : 0.4,
      };
    });
    diagnosticStorage.save({
      completedAt: Date.now(),
      durationSec,
      answers: records,
    });
    try {
      const answerRows = paper.questions.map((q) => {
        const given = (answers[q.id] ?? "").trim();
        const isCorrect = given
          ? given.toLowerCase() === q.answer.trim().toLowerCase()
          : false;
        return {
          questionId: q.id,
          subject: q.subject,
          concept: q.subject,
          selectedAnswer: given.length > 0 ? given : null,
          correctAnswer: q.answer,
          isCorrect,
        };
      });
      await diagnosticService.saveAnswers(attempt.id, answerRows);
      await diagnosticService.complete(attempt.id, durationSec);
      onFinish();
    } catch (e) {
      finishedRef.current = false;
      setSubmitError(
        e instanceof Error ? e.message : "Could not submit diagnostic. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Countdown timer
  useEffect(() => {
    if (finishedRef.current) return;
    const t = window.setInterval(() => {
      setRemainingSec((s) => {
        if (s <= 1) {
          window.clearInterval(t);
          void finalize();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setAnswer = (val: string) =>
    setAnswers((m) => ({ ...m, [current.id]: val }));

  const submit = () => {
    if (submitting) return;
    if (idx + 1 >= total) {
      void finalize();
      return;
    }
    setIdx(idx + 1);
  };

  const value = answers[current.id] ?? "";
  const canSubmit = value.trim().length > 0;

  const mm = Math.floor(remainingSec / 60)
    .toString()
    .padStart(2, "0");
  const ss = (remainingSec % 60).toString().padStart(2, "0");

  return (
    <div className="animate-fade-in flex flex-col gap-5">
      <div className="glass rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
              Question {idx + 1} of {total}
            </p>
            <h2 className="mt-1 truncate text-xl font-bold sm:text-2xl">
              {DIAGNOSTIC_SUBJECT_LABEL[current.subject]}
            </h2>
            <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {current.type === "mcq"
                ? "Multiple choice"
                : current.type === "fill_blank"
                  ? "Fill in the blank"
                  : "One-word answer"}
            </p>
          </div>
          <div
            className="glass inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5"
            aria-label="Time remaining"
          >
            <Timer className="h-4 w-4 text-primary" />
            <span className="text-xs font-bold tabular-nums">
              {mm}:{ss}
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
          <span>{total - idx - 1} remaining</span>
        </div>
      </div>

      <div key={current.id} className="glass animate-fade-in rounded-3xl p-5 sm:p-6">
        <h3 className="text-lg font-bold sm:text-xl">{current.prompt}</h3>
        <div className="mt-5">
          <DiagnosticAnswerInput
            question={current}
            value={value}
            onChange={setAnswer}
          />
        </div>
      </div>

      <div className="flex flex-col items-end gap-2">
        {submitError ? (
          <p className="text-sm font-semibold text-destructive" role="alert">
            {submitError}
          </p>
        ) : null}
        <button
          onClick={submit}
          disabled={!canSubmit || submitting}
          className="inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-all hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-40"
          style={{ background: "var(--gradient-button)" }}
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Submitting…
            </>
          ) : (
            <>
              {idx + 1 >= total ? "Submit" : "Next"}
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}

function DiagnosticAnswerInput({
  question,
  value,
  onChange,
}: {
  question: DiagnosticQuestion;
  value: string;
  onChange: (v: string) => void;
}) {
  if (question.type === "mcq") {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        {(question.options ?? []).map((opt) => {
          const selected = value === opt;
          return (
            <button
              key={opt}
              type="button"
              onClick={() => onChange(opt)}
              className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-semibold shadow-md transition-all ${
                selected
                  ? "text-primary-foreground ring-2 ring-primary"
                  : "bg-white/85 hover:-translate-y-0.5"
              }`}
              style={
                selected ? { background: "var(--gradient-button)" } : undefined
              }
            >
              <span
                className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${
                  selected ? "border-white bg-white/20" : "border-foreground/20"
                }`}
              >
                {selected ? <Check className="h-3.5 w-3.5" /> : null}
              </span>
              <span>{opt}</span>
            </button>
          );
        })}
      </div>
    );
  }

  const placeholder =
    question.type === "fill_blank"
      ? "Type the missing word or phrase…"
      : "Type your one-word answer…";
  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      autoComplete="off"
      className="w-full rounded-2xl border border-white/60 bg-white/85 px-4 py-3 text-sm font-semibold shadow-inner outline-none focus:ring-2 focus:ring-primary"
    />
  );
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
