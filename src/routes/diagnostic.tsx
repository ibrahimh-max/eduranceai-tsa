import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  HeartHandshake,
  Loader2,
  Sparkles,
  Timer,
} from "lucide-react";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { AppLayout } from "@/components/AppLayout";
import { useSession } from "@/modules/auth/session";
import {
  type DiagnosticQuestion,
  type DiagnosticQuestionType,
  type DiagnosticSubject,
} from "@/modules/diagnostic/bank";
import { useQuestionBank } from "@/modules/diagnostic/useQuestionBank";
import {
  advance,
  buildOrder,
  clearState,
  computeCursor,
  computeRemainingSec,
  DIAGNOSTIC_DURATION_SEC,
  grade,
  initialState,
  loadState,
  retreat,
  saveState,
  setAnswer,
  type DiagnosticEngineState,
} from "@/modules/diagnostic/engineV2";
import { evaluateDiagnostic } from "@/modules/diagnostic/evaluation";
import { generateLearningMRI } from "@/modules/diagnostic/mri";
import { saveMRI } from "@/modules/diagnostic/mriStorage";
import { recordDiagnosticAttempt } from "@/modules/diagnostic/attemptService";
import { validateDiagnosticAttempt } from "@/lib/diagnostic-validation.functions";
import type {
  DiagnosticAnswerRecord,
  DiagnosticSession,
} from "@/modules/diagnostic/session";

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
  component: () => (
    <AuthGuard>
      <DiagnosticPage />
    </AuthGuard>
  ),
});

type Phase = "instructions" | "quiz" | "done" | "rejected";

function DiagnosticPage() {
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>("instructions");
  const [ready, setReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const validateAttempt = useServerFn(validateDiagnosticAttempt);
  const [engineState, setEngineState] = useState<DiagnosticEngineState>(() =>
    initialState(),
  );

  // Repository-driven bank load. The engine never touches storage
  // directly — it receives `bank` through this hook.
const s = useSession();

const query = useMemo(
  () => ({
    board: s.onboarding.board ?? "",
    grade: Number(s.onboarding.grade ?? 0),
  }),
  [s.onboarding.board, s.onboarding.grade],
);
  const result = useQuestionBank(query);
  const bank: { subjects: DiagnosticSubject[]; questions: DiagnosticQuestion[] } = {
    subjects: result.subjects,
    questions: result.questions,
  };
  const isLoadingBank = result.status === "loading" || result.status === "idle";

  // Resume any in-flight attempt (client-only).
  useEffect(() => {
    const subjectOrder = bank.subjects.map((sub: DiagnosticSubject) => sub.id);
    const order = buildOrder(bank.questions, subjectOrder);
    const persisted = loadState();
    if (persisted && order.length > 0) {
      setEngineState(persisted);
      setPhase("quiz");
    }
    if (!isLoadingBank) setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoadingBank]);

  const subjectOrder = useMemo(
    () => bank.subjects.map((sub: DiagnosticSubject) => sub.id),
    [bank.subjects],
  );
  const order = useMemo(
    () => buildOrder(bank.questions, subjectOrder),
    [bank.questions, subjectOrder],
  );
  const hasQuestions = order.length > 0;

  const begin = () => {
    const fresh = initialState();
    if (hasQuestions) {
      fresh.currentSubject = order[0].subject;
      fresh.currentTier = order[0].tier;
      fresh.currentQuestionIndex = 0;
      saveState(fresh);
    }
    setEngineState(fresh);
    setPhase("quiz");
  };

  const submit = async () => {
    // Prevent duplicate submissions (network, double-click, timer + button).
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);

    try {
      const result = grade(order, engineState);
      const finalState = { ...engineState, submitted: true };
      setEngineState(finalState);

      const now = Date.now();
      const board = s.onboarding.board ?? "";
      const gradeLevel = s.onboarding.grade ?? 0;

      // Server-side gate: computes active engagement time from per-question
      // answer timestamps (never raw wall-clock) and per-question suspect
      // flags. Runs before any scoring or report generation — a client
      // that skips this call simply never gets a `valid: true` verdict.
      const validation = await validateAttempt({
        data: {
          startedAt: engineState.startedAt,
          totalQuestions: order.length,
          answers: order
            .map((q) => ({
              questionId: q.question_id,
              answeredAt: engineState.answeredAt[q.question_id],
            }))
            .filter(
              (a): a is { questionId: string; answeredAt: number } =>
                typeof a.answeredAt === "number",
            ),
        },
      });

      // Recoverable for admin review regardless of outcome — fire-and-forget,
      // never blocks the student-facing flow.
      void recordDiagnosticAttempt({
        board,
        grade: gradeLevel,
        status: validation.status,
        startedAt: engineState.startedAt,
        completedAt: now,
        activeSec: Math.round(validation.activeMs / 1000),
        suspectCount: validation.suspectCount,
      });

      if (!validation.valid) {
        clearState();
        submittingRef.current = false;
        setSubmitting(false);
        setPhase("rejected");
        return;
      }

      const answersRecord: Record<string, DiagnosticAnswerRecord> = {};
      let answered = 0;
      for (const q of order) {
        const raw = engineState.answers[q.question_id];
        if (typeof raw !== "string" || raw.trim().length === 0) continue;
        answered += 1;
        answersRecord[q.question_id] = {
          question_id: q.question_id,
          subject: q.subject,
          tier: q.tier,
          question_type: q.question_type,
          response: raw,
          answered_at: engineState.answeredAt[q.question_id] ?? now,
        };
      }
      const synthSession: DiagnosticSession = {
        session_id: `sess_${engineState.startedAt.toString(36)}`,
        student_id: s.user?.email ?? null,
        board,
        grade: gradeLevel,
        current_subject: null,
        current_tier: null,
        current_question_index: 0,
        total_questions: order.length,
        answered_questions: answered,
        answers: answersRecord,
        remaining_time: 0,
        expires_at: engineState.expiresAt,
        started_at: engineState.startedAt,
        completed_at: now,
        status: "submitted",
      };

      const evaluation = evaluateDiagnostic({
        session: synthSession,
        questions: bank.questions,
        student: {
          student_id: synthSession.student_id,
          board: synthSession.board,
          grade: synthSession.grade,
        },
      });
      const mri = generateLearningMRI({ evaluation });
      await saveMRI(mri, bank.subjects);

      clearState();
      if (import.meta.env.DEV) {
        console.info("[diagnostic] submitted", result);
      }
      void navigate({ to: "/report" });
    } catch (err) {
      submittingRef.current = false;
      setSubmitting(false);
      if (import.meta.env.DEV) console.error("[diagnostic] submit failed", err);
    }
  };

  if (!ready) {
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
          hasQuestions={hasQuestions}
          totalQuestions={order.length}
          subjectCount={bank.subjects.length}
          onStart={begin}
        />
      </AppLayout>
    );
  }

  if (phase === "quiz") {
    return (
      <AppLayout>
        <QuizFlow
          bank={bank}
          order={order}
          state={engineState}
          submitting={submitting}
          onState={(next) => {
            setEngineState(next);
            if (!next.submitted) saveState(next);
          }}
          onSubmit={submit}
        />
      </AppLayout>
    );
  }

  if (phase === "rejected") {
    return (
      <AppLayout>
        <RejectedScreen
          onRetake={() => {
            const fresh = initialState();
            setEngineState(fresh);
            setPhase("instructions");
          }}
        />
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <CompleteScreen
        onDashboard={() => {
          void navigate({ to: "/dashboard" });
        }}
        onRestart={() => {
          const fresh = initialState();
          setEngineState(fresh);
          setPhase("instructions");
        }}
      />
    </AppLayout>
  );
}

// ---------------- Instructions ----------------
function InstructionsScreen({
  hasQuestions,
  totalQuestions,
  subjectCount,
  onStart,
}: {
  hasQuestions: boolean;
  totalQuestions: number;
  subjectCount: number;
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
          Your Learning Diagnostic
        </h1>
        <p className="mt-2 max-w-2xl text-base text-muted-foreground sm:text-lg">
          This is <b>not an exam</b>. There is <b>no negative marking</b>. Answer
          honestly — your personalized Learning MRI Report is generated the
          moment you finish.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <InfoTile
            icon={<Timer className="h-5 w-5" />}
            label="Time limit"
            value={`${Math.round(DIAGNOSTIC_DURATION_SEC / 60)} minutes`}
          />
          <InfoTile
            icon={<BookOpen className="h-5 w-5" />}
            label="Total questions"
            value={hasQuestions ? `${totalQuestions}` : "Coming soon"}
          />
          <InfoTile
            icon={<Clock className="h-5 w-5" />}
            label="Subjects"
            value={hasQuestions ? `${subjectCount}` : "Coming soon"}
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
              "You will move through Tier 1 → Tier 2 → Tier 3 for each subject.",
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
          className="mt-8 inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
          style={{ background: "var(--gradient-button)" }}
        >
          Begin Diagnostic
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
function QuizFlow({
  bank,
  order,
  state,
  submitting,
  onState,
  onSubmit,
}: {
  bank: { subjects: DiagnosticSubject[]; questions: DiagnosticQuestion[] };
  order: DiagnosticQuestion[];
  state: DiagnosticEngineState;
  submitting: boolean;
  onState: (s: DiagnosticEngineState) => void;
  onSubmit: () => void;
}) {
  const [remainingSec, setRemainingSec] = useState(() =>
    computeRemainingSec(state),
  );
  const timedOutRef = useRef(false);

  // Countdown driven from the persisted `expiresAt`, so a refresh resumes
  // from the real clock rather than restarting the timer.
  useEffect(() => {
    if (state.submitted) return;
    const tick = () => {
      const left = computeRemainingSec(state);
      setRemainingSec(left);
      if (left <= 0 && !timedOutRef.current) {
        timedOutRef.current = true;
        onSubmit();
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.expiresAt, state.submitted]);

  const cursor = useMemo(() => computeCursor(order, state), [order, state]);
  const hasQuestions = order.length > 0;

  const subjectName = (id: string) =>
    bank.subjects.find((s) => s.id === id)?.name ?? id;

  const answeredCount = Object.values(state.answers).filter(
    (v) => typeof v === "string" && v.trim().length > 0,
  ).length;
  const progressPct = hasQuestions
    ? Math.round((answeredCount / order.length) * 100)
    : 0;

  const mm = Math.floor(remainingSec / 60).toString().padStart(2, "0");
  const ss = (remainingSec % 60).toString().padStart(2, "0");

  const value = cursor ? (state.answers[cursor.question.question_id] ?? "") : "";
  const canAdvance = value.trim().length > 0;

  const handleAnswer = (v: string) => {
    if (!cursor) return;
    onState(setAnswer(state, cursor.question.question_id, v));
  };

  const handlePrev = () => {
    if (!cursor || cursor.isFirst) return;
    onState(retreat(order, state));
  };

  const handleNext = () => {
    if (!cursor) return;
    if (cursor.isLast) {
      onSubmit();
      return;
    }
    onState(advance(order, state));
  };

  return (
    <div className="animate-fade-in flex flex-col gap-5">
      {/* Header */}
      <div className="glass rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
              {cursor
                ? `Question ${cursor.globalIndex + 1} of ${cursor.globalTotal}`
                : "Question 0 of 0"}
            </p>
            <h2 className="mt-1 truncate text-xl font-bold sm:text-2xl">
              {cursor ? subjectName(cursor.subject) : "Diagnostic"}
            </h2>
            <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {cursor
                ? `Tier ${cursor.tier} · ${cursor.index + 1} / ${cursor.totalInTier}`
                : "Tier —"}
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
          <span>
            {answeredCount} / {order.length} answered
          </span>
        </div>
      </div>

      {/* Question + Answer */}
      {cursor ? (
        <div
          key={cursor.question.question_id}
          className="glass animate-fade-in rounded-3xl p-5 sm:p-6"
        >
          <h3 className="text-lg font-bold sm:text-xl">
            {cursor.question.question}
          </h3>
          <div className="mt-5">
            <AnswerRenderer
              question={cursor.question}
              value={value}
              onChange={handleAnswer}
            />
          </div>
        </div>
      ) : (
        <EmptyBankCard />
      )}

      {/* Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={handlePrev}
          disabled={!cursor || cursor.isFirst || submitting}
          className="inline-flex items-center gap-2 rounded-2xl bg-white/85 px-5 py-3 text-sm font-bold shadow-md transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ArrowLeft className="h-4 w-4" />
          Previous
        </button>

        <div className="flex gap-2">
          <button
            onClick={handleNext}
            disabled={!cursor || (cursor.isLast ? true : !canAdvance) || submitting}
            className="inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-all hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-40"
            style={{ background: "var(--gradient-button)" }}
          >
            Next
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            onClick={onSubmit}
            disabled={!hasQuestions || submitting}
            aria-busy={submitting}
            className="inline-flex items-center gap-2 rounded-2xl bg-white/85 px-6 py-3 text-sm font-bold shadow-md transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Submitting…
              </>
            ) : (
              "Submit"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------- Empty state ----------------
function EmptyBankCard() {
  return (
    <div className="glass animate-fade-in rounded-3xl p-8 text-center sm:p-12">
      <div
        className="mx-auto grid h-14 w-14 place-items-center rounded-2xl text-primary-foreground shadow"
        style={{ background: "var(--gradient-button)" }}
      >
        <BookOpen className="h-6 w-6" />
      </div>
      <h3 className="mt-4 text-xl font-extrabold sm:text-2xl">
        Question Bank Coming Soon
      </h3>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        The diagnostic engine is ready. Questions for your board and grade
        will appear here once the question bank is connected.
      </p>
    </div>
  );
}

// ---------------- Answer Renderer ----------------
function AnswerRenderer({
  question,
  value,
  onChange,
}: {
  question: DiagnosticQuestion;
  value: string;
  onChange: (v: string) => void;
}) {
  const type: DiagnosticQuestionType = question.question_type;
  if (type === "mcq") {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        {(question.options ?? []).map((opt) => {
          const selected = value === opt;
          return (
            <button
              key={opt}
              type="button"
              onClick={() => onChange(opt)}
              className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-semibold shadow-md transition-all ${selected
                  ? "text-primary-foreground ring-2 ring-primary"
                  : "bg-white/85 hover:-translate-y-0.5"
                }`}
              style={selected ? { background: "var(--gradient-button)" } : undefined}
            >
              <span
                className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${selected ? "border-white bg-white/20" : "border-foreground/20"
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
  if (type === "fill_blank") {
    return (
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Type your answer…"
        className="w-full rounded-2xl bg-white/90 px-4 py-3 text-sm font-semibold shadow-md outline-none ring-primary/40 transition-all focus:ring-2"
      />
    );
  }
  // one_word
  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\s+/g, " "))}
      placeholder="One word answer…"
      className="w-full rounded-2xl bg-white/90 px-4 py-3 text-sm font-semibold shadow-md outline-none ring-primary/40 transition-all focus:ring-2"
      maxLength={40}
    />
  );
}

// ---------------- Complete ----------------
function CompleteScreen({
  onDashboard,
  onRestart,
}: {
  onDashboard: () => void;
  onRestart: () => void;
}) {
  return (
    <div className="animate-fade-in glass floating rounded-[32px] p-6 text-center sm:p-10">
      <div
        className="mx-auto grid h-14 w-14 place-items-center rounded-2xl text-primary-foreground shadow"
        style={{ background: "var(--gradient-button)" }}
      >
        <Check className="h-6 w-6" />
      </div>
      <h1 className="mt-4 font-display text-2xl font-extrabold sm:text-3xl">
        Diagnostic Submitted
      </h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        Once the question bank is connected, your Learning MRI Report will
        appear here automatically.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <button
          onClick={onDashboard}
          className="inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
          style={{ background: "var(--gradient-button)" }}
        >
          Back to Dashboard
        </button>
        <button
          onClick={onRestart}
          className="inline-flex items-center gap-2 rounded-2xl bg-white/85 px-6 py-3 text-sm font-bold shadow-md transition-all hover:-translate-y-0.5"
        >
          Restart
        </button>
      </div>
    </div>
  );
}

// ---------------- Rejected (too fast — non-punitive retry) ----------------
function RejectedScreen({ onRetake }: { onRetake: () => void }) {
  return (
    <div className="animate-fade-in glass floating rounded-[32px] p-6 text-center sm:p-10">
      <div
        className="mx-auto grid h-14 w-14 place-items-center rounded-2xl text-primary-foreground shadow"
        style={{ background: "var(--gradient-button)" }}
      >
        <HeartHandshake className="h-6 w-6" />
      </div>
      <h1 className="mt-4 font-display text-2xl font-extrabold sm:text-3xl">
        Let&apos;s try that again
      </h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        It looks like this one went by quite fast. This test only helps if it
        reflects what you actually know — so take your time and give each
        question a real attempt. There&apos;s no penalty for getting things
        wrong, and no time pressure.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <button
          onClick={onRetake}
          className="inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
          style={{ background: "var(--gradient-button)" }}
        >
          Retake the test
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
