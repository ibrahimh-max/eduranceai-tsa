// Weekly Pulse Check — EDURANCE.md Section 3.8 / 4.9.
//
// Same UI shape as the diagnostic (one question at a time, no back
// button), but only 10 questions, and submission reuses the diagnostic's
// own evaluation pipeline + speed-run validation, scaled — see
// modules/pulse/{generate,merge,scheduling,servedQuestions}.ts.

import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, HeartHandshake, Loader2 } from "lucide-react";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { AppLayout } from "@/components/AppLayout";
import { EduAvatar } from "@/components/EduAvatar";
import { useSession } from "@/modules/auth/session";
import { loadMRI, loadLatestMRI, saveMRI, type MRIEnvelope } from "@/modules/diagnostic/mriStorage";
import type { DiagnosticSubject } from "@/modules/diagnostic/bank";
import { DiagnosticAnswerRenderer } from "@/modules/diagnostic/components/DiagnosticAnswerRenderer";
import { evaluateDiagnostic } from "@/modules/diagnostic/evaluation";
import type { DiagnosticAnswerRecord, DiagnosticSession } from "@/modules/diagnostic/session";
import { validateDiagnosticAttempt } from "@/lib/diagnostic-validation.functions";
import { recordDiagnosticAttempt } from "@/modules/diagnostic/attemptService";
import { generatePulseSet, type PulseSet } from "@/modules/pulse/generate";
import { mergePulseIntoMRI, PULSE_MASTERY_THRESHOLD } from "@/modules/pulse/merge";
import { servedQuestions } from "@/modules/pulse/servedQuestions";
import { scheduleNextPulse } from "@/modules/pulse/scheduling";
import { roadmapProgress } from "@/modules/roadmap/progress";
import { firstNameOf } from "@/modules/shared/studentName";

export const Route = createFileRoute("/pulse")({
  head: () => ({
    meta: [
      { title: "Weekly Pulse Check — Edurance" },
      {
        name: "description",
        content: "A quick 10-question check-in to see this week's progress.",
      },
    ],
  }),
  component: () => (
    <AuthGuard>
      <PulsePage />
    </AuthGuard>
  ),
});

type Phase = "loading" | "intro" | "quiz" | "submitting" | "rejected" | "no_data";

function PulsePage() {
  const navigate = useNavigate();
  const s = useSession();
  const validateAttempt = useServerFn(validateDiagnosticAttempt);
  const submittingRef = useRef(false);

  const [phase, setPhase] = useState<Phase>("loading");
  const [envelope, setEnvelope] = useState<MRIEnvelope | null>(null);
  const [pulseSet, setPulseSet] = useState<PulseSet | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [answeredAt, setAnsweredAt] = useState<Record<string, number>>({});
  const [startedAt, setStartedAt] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cached = loadMRI();
      const env = cached ?? (await loadLatestMRI());
      if (cancelled) return;
      if (!env) {
        setPhase("no_data");
        return;
      }
      setEnvelope(env);
      const set = await generatePulseSet(env.mri);
      if (cancelled) return;
      if (set.slots.length === 0) {
        setPhase("no_data");
        return;
      }
      setPulseSet(set);
      setPhase("intro");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const begin = () => {
    setStartedAt(Date.now());
    setPhase("quiz");
  };

  const answerCurrent = (value: string) => {
    if (!pulseSet) return;
    const q = pulseSet.slots[index]?.question;
    if (!q) return;
    setAnswers((a) => ({ ...a, [q.question_id]: value }));
    setAnsweredAt((a) => ({ ...a, [q.question_id]: Date.now() }));
  };

  const submit = async () => {
    if (submittingRef.current || !pulseSet || !envelope || startedAt == null) return;
    submittingRef.current = true;
    setPhase("submitting");

    try {
      const now = Date.now();
      const board = envelope.mri.student_summary.board ?? "";
      const gradeLevel = envelope.mri.student_summary.grade ?? 0;

      // Same server-side gate as the diagnostic, scaled: 2 minutes of
      // active engagement for 10 questions instead of 8 for 40.
      const validation = await validateAttempt({
        data: {
          startedAt,
          totalQuestions: pulseSet.slots.length,
          attemptType: "pulse",
          answers: pulseSet.slots
            .map((slot) => ({
              questionId: slot.question.question_id,
              answeredAt: answeredAt[slot.question.question_id],
            }))
            .filter(
              (a): a is { questionId: string; answeredAt: number } =>
                typeof a.answeredAt === "number",
            ),
        },
      });

      void recordDiagnosticAttempt({
        board,
        grade: gradeLevel,
        status: validation.status,
        startedAt,
        completedAt: now,
        activeSec: Math.round(validation.activeMs / 1000),
        suspectCount: validation.suspectCount,
        type: "pulse",
      });

      if (!validation.valid) {
        submittingRef.current = false;
        setPhase("rejected");
        return;
      }

      const answersRecord: Record<string, DiagnosticAnswerRecord> = {};
      let answeredCount = 0;
      for (const slot of pulseSet.slots) {
        const raw = answers[slot.question.question_id];
        if (typeof raw !== "string" || raw.trim().length === 0) continue;
        answeredCount += 1;
        answersRecord[slot.question.question_id] = {
          question_id: slot.question.question_id,
          subject: slot.question.subject,
          tier: slot.question.tier,
          question_type: slot.question.question_type,
          response: raw,
          answered_at: answeredAt[slot.question.question_id] ?? now,
        };
      }

      const synthSession: DiagnosticSession = {
        session_id: `pulse_${startedAt.toString(36)}`,
        student_id: s.user?.email ?? null,
        board,
        grade: gradeLevel,
        current_subject: null,
        current_tier: null,
        current_question_index: 0,
        total_questions: pulseSet.slots.length,
        answered_questions: answeredCount,
        answers: answersRecord,
        remaining_time: 0,
        expires_at: now,
        started_at: startedAt,
        completed_at: now,
        status: "submitted",
      };

      // Reuses the exact same scoring engine as the diagnostic — no
      // parallel scorer.
      const pulseEvaluation = evaluateDiagnostic({
        session: synthSession,
        questions: pulseSet.slots.map((slot) => slot.question),
        student: { student_id: synthSession.student_id, board, grade: gradeLevel },
      });

      const studentName = firstNameOf(s.onboarding.profile?.name);
      const { mri, pulseInfo } = mergePulseIntoMRI(
        envelope.mri,
        pulseEvaluation,
        pulseSet.slots,
        studentName,
        pulseSet.filledFromWeak,
        now,
      );

      const subjects: DiagnosticSubject[] = Object.entries(envelope.subjectNames).map(
        ([id, name], i) => ({ id, name, order: i }),
      );
      await saveMRI(mri, subjects);

      // Roadmap update — concepts crossing the mastery threshold on this
      // retest are marked complete and drop out of the active roadmap.
      // The inverse must also hold: a concept that was already marked
      // understood but regresses below threshold on retest has to be
      // un-marked, or it shows a green "Understood" badge and a "Fix
      // First" priority chip at the same time (see queue.tsx's ConceptRow).
      for (const c of pulseInfo.concepts) {
        if (c.crossedMastery) {
          roadmapProgress.markUnderstood(board, c.subject, c.concept, now);
        } else if (
          c.after < PULSE_MASTERY_THRESHOLD &&
          roadmapProgress.isUnderstood(board, c.subject, c.concept)
        ) {
          roadmapProgress.unmarkUnderstood(board, c.subject, c.concept);
        }
      }

      servedQuestions.markServed(
        pulseSet.slots.map((slot) => slot.question.question_id),
        "pulse",
        synthSession.session_id,
      );
      scheduleNextPulse("pulse", now);

      void navigate({ to: "/report" });
    } catch (err) {
      submittingRef.current = false;
      setPhase("quiz");
      if (import.meta.env.DEV) console.error("[pulse] submit failed", err);
    }
  };

  if (phase === "loading") {
    return (
      <AppLayout>
        <div className="grid min-h-[50vh] place-items-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      </AppLayout>
    );
  }

  if (phase === "no_data") {
    return (
      <AppLayout>
        <div className="glass animate-fade-in mx-auto flex max-w-md flex-col items-center gap-3 rounded-3xl p-8 text-center">
          <EduAvatar
            expression="confused"
            size="md"
            message="Take the diagnostic first, then I can check your progress each week!"
          />
          <div className="font-display text-xl font-extrabold">No pulse check yet</div>
          <p className="text-sm text-muted-foreground">
            Take the full diagnostic first — the weekly pulse checks in on what's been worked on
            since.
          </p>
          <Link
            to="/diagnostic"
            className="mt-2 rounded-xl bg-foreground px-4 py-2 text-sm font-bold text-white"
          >
            Start Diagnostic
          </Link>
        </div>
      </AppLayout>
    );
  }

  if (phase === "intro") {
    return (
      <AppLayout>
        <div className="glass floating animate-fade-in mx-auto flex max-w-lg flex-col items-center gap-4 rounded-[32px] p-8 text-center sm:p-10">
          <EduAvatar expression="solve" size="lg" />
          <h1 className="font-display text-3xl font-extrabold sm:text-4xl">Weekly Pulse Check</h1>
          <p className="max-w-md text-base text-muted-foreground">
            Just 10 quick questions on what's been worked on this week, so we can show real progress
            — not just a snapshot.
          </p>
          {pulseSet?.note && (
            <p className="rounded-2xl bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
              {pulseSet.note}
            </p>
          )}
          <button
            onClick={begin}
            className="mt-2 inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
            style={{ background: "var(--gradient-button)" }}
          >
            Start Pulse Check
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </AppLayout>
    );
  }

  if (phase === "rejected") {
    return (
      <AppLayout>
        <div className="glass floating animate-fade-in mx-auto flex max-w-lg flex-col items-center gap-4 rounded-[32px] p-8 text-center sm:p-10">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-amber-100 text-amber-700">
            <HeartHandshake className="h-7 w-7" />
          </div>
          <h1 className="font-display text-2xl font-extrabold sm:text-3xl">Let's try that again</h1>
          <p className="max-w-md text-sm text-muted-foreground">
            It looks like this one went by quite fast. Take your time and give each question a real
            attempt — there's no penalty for getting things wrong, and no time pressure.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg"
            style={{ background: "var(--gradient-button)" }}
          >
            Retake the Pulse Check
          </button>
        </div>
      </AppLayout>
    );
  }

  // quiz / submitting
  if (!pulseSet) return null;
  const slot = pulseSet.slots[index];
  const total = pulseSet.slots.length;
  const value = slot ? (answers[slot.question.question_id] ?? "") : "";
  const canAdvance = value.trim().length > 0;
  const isLast = index === total - 1;
  const answeredCount = Object.values(answers).filter((v) => v.trim().length > 0).length;
  const progressPct = total > 0 ? Math.round((answeredCount / total) * 100) : 0;
  const submitting = phase === "submitting";

  return (
    <AppLayout>
      <div className="animate-fade-in flex flex-col gap-5">
        <div className="glass rounded-3xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
                Question {index + 1} of {total}
              </p>
              <h2 className="mt-1 truncate text-xl font-bold sm:text-2xl">Weekly Pulse Check</h2>
            </div>
          </div>
          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/60">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${progressPct}%`, background: "var(--gradient-button)" }}
            />
          </div>
          <div className="mt-3 flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
            <span>Overall {progressPct}%</span>
            <span>
              {answeredCount} / {total} answered
            </span>
          </div>
        </div>

        {slot && (
          <div
            key={slot.question.question_id}
            className="glass animate-fade-in rounded-3xl p-5 sm:p-6"
          >
            <h3 className="text-lg font-bold sm:text-xl">{slot.question.question}</h3>
            <div className="mt-5">
              <DiagnosticAnswerRenderer
                question={slot.question}
                value={value}
                onChange={answerCurrent}
              />
            </div>
          </div>
        )}

        {/* No back button, per EDURANCE.md Section 3.8. */}
        <div className="flex justify-end">
          <button
            onClick={() => (isLast ? submit() : setIndex((i) => i + 1))}
            disabled={!canAdvance || submitting}
            aria-busy={submitting}
            className="inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-all hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-40"
            style={{ background: "var(--gradient-button)" }}
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Submitting…
              </>
            ) : isLast ? (
              <>
                <Check className="h-4 w-4" />
                Submit
              </>
            ) : (
              <>
                Next
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </AppLayout>
  );
}
