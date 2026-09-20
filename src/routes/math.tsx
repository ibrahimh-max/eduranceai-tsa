// Number Recognition & Counting — numbers 0-20, for early learners.
// Structurally identical to Reading's interaction model (a fixed
// sequential progression through modules/literacy's useLiteracyLesson,
// the same voiceTutor for spoken response), with one new primitive: a
// tap response for counting-to-quantity matching.
//
// "Listen" and the reveal-and-advance fallback both call
// voice.speakClip(`math-number-${label}`) — one manifest entry per
// numeral value (src/data/audio/manifest.ts's MATH_NUMBER_CLIPS), not per
// item id, since every item for a given number speaks the same word.
// Falls through to the browser's speechSynthesis exactly like every
// ReadingItem until scripts/generate-audio.ts has actually been run with
// a real ElevenLabs key (see docs/ELEVENLABS_AUDIO_PIPELINE.md) — no MP3s
// exist yet for any domain, Math included.

import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { AppLayout } from "@/components/AppLayout";
import { type EduExpression } from "@/components/EduAvatar";
import { PracticeBackdrop } from "@/modules/practice/PracticeBackdrop";
import { PracticeEduStage } from "@/modules/practice/PracticeEduStage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Mic, Volume2 } from "lucide-react";
import { getMathItems, getNextMathItem, type MathItem } from "@/modules/math";
import { mathProgress } from "@/modules/math/progress";
import { fetchMathProgress } from "@/modules/math/progressService";
import { useLiteracyLesson } from "@/modules/literacy";
import { evaluateMathSpeech } from "@/modules/math/speechEvidence";
import { matchMathTranscript, normalizeTranscript } from "@/modules/math/matching";
import { cancelSpeech, useVoiceTutor } from "@/modules/voiceTutor";
import { expressionForOutcome } from "@/modules/eduTutor";
import { transcribeReadingAttempt } from "@/lib/readingSpeech.functions";
import { MathCard, type MathCardBanner } from "@/modules/math/components/MathCard";
import { TapChoices } from "@/modules/math/components/TapChoices";
import {
  adaptiveService,
  createMathSpokenAttempt,
  createMathTapAttempt,
  mathCandidates,
  type AdaptiveCandidate,
  type LearningAttemptDraft,
  type MathSkillId,
} from "@/modules/adaptive";

export const Route = createFileRoute("/math")({
  head: () => ({
    meta: [
      { title: "Number Practice — Edurance" },
      {
        name: "description",
        content: "Numbers 0-20 — say them, count them, and tap the matching number.",
      },
    ],
  }),
  component: () => (
    <AuthGuard>
      <MathPage />
    </AuthGuard>
  ),
});

const MAX_ATTEMPTS = 2;

function debugMathSpeech(event: string, details: Record<string, unknown> = {}) {
  if (import.meta.env.DEV) console.debug(`[math-speech:${event}]`, details);
}

const CELEBRATIONS = [
  "Great job! 🎉",
  "You got it! ⭐",
  "Wonderful! 🌟",
  "Yes! 🎈",
  "Nicely done! 🥳",
];

function mathAttemptContext(item: MathItem) {
  return {
    activityType: item.activityType,
    activityId: item.id,
  } as const;
}

export function MathPage() {
  const items = useMemo(() => getMathItems(), []);
  const adaptiveCandidates = useMemo(() => mathCandidates(items), [items]);
  const transcribe = useServerFn(transcribeReadingAttempt);
  const voice = useVoiceTutor();

  const [currentId, setCurrentId] = useState<string | null>(null);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [attempts, setAttempts] = useState(0);
  const [banner, setBanner] = useState<MathCardBanner>(null);
  const [busy, setBusy] = useState(false);
  const [eduExpression, setEduExpression] = useState<EduExpression>("focused");
  const advanceTimerRef = useRef<number | null>(null);
  const requestVersionRef = useRef(0);
  const nextCandidateRef = useRef<AdaptiveCandidate | null>(null);

  const loadCompleted = useCallback(async (isCurrent: () => boolean) => {
    const records = await fetchMathProgress();
    if (!isCurrent()) return [];
    mathProgress.hydrateFromRemote(records);
    return mathProgress.listCompletedIds();
  }, []);
  const restored = useLiteracyLesson({
    domain: "math",
    progression: "sequential",
    candidates: adaptiveCandidates,
    loadCompleted,
  });
  const sessionCandidates = adaptiveCandidates;
  useEffect(() => {
    requestVersionRef.current++;
    if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    setBusy(false);
    setCurrentId(restored?.candidate.activityId ?? null);
    setCompletedIds(new Set(restored?.completedIds ?? []));
    setAttempts(0);
    setBanner(null);
    nextCandidateRef.current = null;
  }, [restored]);

  useEffect(
    () => () => {
      requestVersionRef.current++;
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
      cancelSpeech();
    },
    [],
  );

  const currentItem = useMemo(
    () => (currentId ? (items.find((i) => i.id === currentId) ?? null) : null),
    [items, currentId],
  );

  const advance = useCallback(() => {
    if (!currentItem) return;
    mathProgress.markCompleted(currentItem.id, currentItem.kind);
    setCompletedIds((prev) => {
      if (prev.has(currentItem.id)) return prev;
      const next = new Set(prev);
      next.add(currentItem.id);
      return next;
    });
    const fallbackItem = getNextMathItem(currentItem.id);
    const selected = nextCandidateRef.current;
    nextCandidateRef.current = null;
    setAttempts(0);
    setBanner(null);
    setBusy(false);
    setEduExpression("focused");
    setCurrentId(selected?.activityId ?? fallbackItem?.id ?? currentItem.id);
  }, [currentItem]);

  const prepareAdaptiveNext = useCallback(
    async (attempt: LearningAttemptDraft) => {
      if (!currentItem) return;
      const fallback = getNextMathItem(currentItem.id);
      try {
        await adaptiveService.recordAndSelect({
          attempt,
          selectionMode: "SEQUENTIAL",
          candidates: sessionCandidates,
          currentActivityId: currentItem.id,
        });
        nextCandidateRef.current =
          adaptiveCandidates.find(
            (candidate) => candidate.activityId === (fallback?.id ?? currentItem.id),
          ) ?? null;
      } catch (error) {
        if (import.meta.env.DEV) console.warn("[adaptive-math-failure]", error);
        nextCandidateRef.current =
          adaptiveCandidates.find(
            (candidate) => candidate.activityId === (fallback?.id ?? currentItem.id),
          ) ?? null;
      }
    },
    [adaptiveCandidates, currentItem, sessionCandidates],
  );

  const celebrateAndAdvance = useCallback(
    async (attempt: LearningAttemptDraft) => {
      setBanner({
        kind: "celebrate",
        text: CELEBRATIONS[Math.floor(Math.random() * CELEBRATIONS.length)],
      });
      setBusy(true);
      setEduExpression(expressionForOutcome("correct"));
      await prepareAdaptiveNext(attempt);
      advanceTimerRef.current = window.setTimeout(advance, 1600);
    },
    [advance, prepareAdaptiveNext],
  );

  const revealAndAdvance = useCallback(
    async (attempt: LearningAttemptDraft) => {
      if (!currentItem) return;
      setBanner({ kind: "together", text: `It's ${currentItem.label} — let's count together!` });
      setBusy(true);
      voice.speakClip(`math-number-${currentItem.label}`);
      await prepareAdaptiveNext(attempt);
      advanceTimerRef.current = window.setTimeout(advance, 2600);
    },
    [currentItem, advance, prepareAdaptiveNext, voice],
  );

  const reportTechnicalFailure = useCallback(
    async (attempt: LearningAttemptDraft) => {
      await prepareAdaptiveNext(attempt);
      nextCandidateRef.current = null;
      setBanner({
        kind: "together",
        text: "I couldn't hear you. Try again, or choose Next without a speech check.",
      });
      setBusy(false);
      setEduExpression("focused");
    },
    [prepareAdaptiveNext],
  );

  const handleListen = useCallback(() => {
    if (!currentItem || busy) return;
    voice.speakClip(`math-number-${currentItem.label}`);
  }, [currentItem, busy, voice]);

  const handleYourTurn = useCallback(async () => {
    if (!currentItem || busy || voice.recording) return;
    const startedAtMs = Date.now();
    const requestVersion = requestVersionRef.current;
    setBusy(true);
    const clip = await voice.record();
    if (requestVersion !== requestVersionRef.current) return;
    if (!clip) {
      const completedAtMs = Date.now();
      await reportTechnicalFailure(
        createMathSpokenAttempt({
          skillId: currentItem.skillId,
          ...mathAttemptContext(currentItem),
          expectedAnswer: currentItem.label,
          transcript: null,
          matchType: "no_match",
          attemptNumber: attempts + 1,
          startedAt: new Date(startedAtMs).toISOString(),
          completedAt: new Date(completedAtMs).toISOString(),
          responseTimeMs: completedAtMs - startedAtMs,
          technicalFailureReason: "microphone",
        }),
      );
      return;
    }

    try {
      debugMathSpeech("capture-ready", { durationMs: clip.durationMs, blobSize: clip.blob.size });
      const transcription = await voice.transcribe(clip, (input) => transcribe({ data: input }));
      const { transcript } = transcription;
      debugMathSpeech("stt-response", {
        rawTranscript: transcript,
        normalizedTranscript: transcript ? normalizeTranscript(transcript) : null,
      });
      if (requestVersion !== requestVersionRef.current) return;
      const completedAtMs = Date.now();
      const evaluated = evaluateMathSpeech(currentItem, transcript);
      if (evaluated.kind === "technical_failure") {
        await reportTechnicalFailure(
          createMathSpokenAttempt({
            skillId: currentItem.skillId,
            ...mathAttemptContext(currentItem),
            expectedAnswer: currentItem.label,
            transcript: null,
            matchType: "no_match",
            attemptNumber: attempts + 1,
            startedAt: new Date(startedAtMs).toISOString(),
            completedAt: new Date(completedAtMs).toISOString(),
            responseTimeMs: completedAtMs - startedAtMs,
            technicalFailureReason: "transcription",
          }),
        );
        return;
      }
      const outcome = evaluated.match;
      const attemptNumber = attempts + 1;

      if (outcome !== "no_match") {
        await celebrateAndAdvance(
          createMathSpokenAttempt({
            skillId: currentItem.skillId,
            ...mathAttemptContext(currentItem),
            expectedAnswer: currentItem.label,
            transcript,
            matchType: outcome,
            attemptNumber,
            startedAt: new Date(startedAtMs).toISOString(),
            completedAt: new Date(completedAtMs).toISOString(),
            responseTimeMs: completedAtMs - startedAtMs,
          }),
        );
        return;
      }

      if (transcript) setEduExpression(expressionForOutcome("incorrect"));
      setAttempts(attemptNumber);

      // A number confused for another (e.g. "seventeen" for "seven") is
      // the same domain-agnostic confusion evidence Reading already
      // records — a wrong transcript that happens to match a sibling
      // item's own accepted answers.
      const confusedWithSkillId = transcript
        ? (items.find(
            (item) =>
              item.id !== currentItem.id &&
              item.kind === currentItem.kind &&
              matchMathTranscript(item, transcript) !== "no_match",
          )?.skillId as MathSkillId | undefined)
        : undefined;

      if (!transcript || attemptNumber >= MAX_ATTEMPTS) {
        await revealAndAdvance(
          createMathSpokenAttempt({
            skillId: currentItem.skillId,
            ...mathAttemptContext(currentItem),
            expectedAnswer: currentItem.label,
            transcript,
            matchType: "no_match",
            attemptNumber,
            startedAt: new Date(startedAtMs).toISOString(),
            completedAt: new Date(completedAtMs).toISOString(),
            responseTimeMs: completedAtMs - startedAtMs,
            finalFallback: Boolean(transcript),
            technicalFailureReason: transcript ? undefined : "transcription",
            confusedWithSkillId,
          }),
        );
      } else {
        await adaptiveService.recordAndSelect({
          attempt: createMathSpokenAttempt({
            skillId: currentItem.skillId,
            ...mathAttemptContext(currentItem),
            expectedAnswer: currentItem.label,
            transcript,
            matchType: "no_match",
            attemptNumber,
            startedAt: new Date(startedAtMs).toISOString(),
            completedAt: new Date(completedAtMs).toISOString(),
            responseTimeMs: completedAtMs - startedAtMs,
            confusedWithSkillId,
          }),
          selectionMode: "SEQUENTIAL",
          candidates: sessionCandidates,
          currentActivityId: currentItem.id,
        });
        setBusy(false);
        setBanner(null);
      }
    } catch (error) {
      debugMathSpeech("stt-failed", {
        technicalErrorCategory:
          error instanceof Error && error.message === "Speech timeout"
            ? "client_timeout"
            : "request_failed",
      });
      if (requestVersion !== requestVersionRef.current) return;
      const completedAtMs = Date.now();
      await reportTechnicalFailure(
        createMathSpokenAttempt({
          skillId: currentItem.skillId,
          ...mathAttemptContext(currentItem),
          expectedAnswer: currentItem.label,
          transcript: null,
          matchType: "no_match",
          attemptNumber: attempts + 1,
          startedAt: new Date(startedAtMs).toISOString(),
          completedAt: new Date(completedAtMs).toISOString(),
          responseTimeMs: completedAtMs - startedAtMs,
          technicalFailureReason: "unknown",
        }),
      );
    }
  }, [
    currentItem,
    busy,
    voice,
    attempts,
    transcribe,
    celebrateAndAdvance,
    revealAndAdvance,
    reportTechnicalFailure,
    items,
    sessionCandidates,
  ]);

  const handleTapChoice = useCallback(
    async (choice: string) => {
      if (!currentItem || busy) return;
      const startedAtMs = Date.now();
      setBusy(true);
      const completedAtMs = Date.now();
      const attemptNumber = attempts + 1;
      const success = choice === currentItem.label;
      // A mis-tap of the item's own registered visual-confusion partner
      // (see KNOWN_MATH_CONFUSION_PAIRS) is domain-agnostic negative
      // confusion evidence, same field Reading uses for a spoken mismatch.
      const confusedWithSkillId = !success
        ? (items.find((item) => item.label === choice)?.skillId as MathSkillId | undefined)
        : undefined;

      if (success) {
        await celebrateAndAdvance(
          createMathTapAttempt({
            skillId: currentItem.skillId,
            ...mathAttemptContext(currentItem),
            selectedAnswer: choice,
            expectedAnswer: currentItem.label,
            attemptNumber,
            startedAt: new Date(startedAtMs).toISOString(),
            completedAt: new Date(completedAtMs).toISOString(),
            responseTimeMs: completedAtMs - startedAtMs,
          }),
        );
        return;
      }

      setEduExpression(expressionForOutcome("incorrect"));
      setAttempts(attemptNumber);

      if (attemptNumber >= MAX_ATTEMPTS) {
        await revealAndAdvance(
          createMathTapAttempt({
            skillId: currentItem.skillId,
            ...mathAttemptContext(currentItem),
            selectedAnswer: choice,
            expectedAnswer: currentItem.label,
            attemptNumber,
            startedAt: new Date(startedAtMs).toISOString(),
            completedAt: new Date(completedAtMs).toISOString(),
            responseTimeMs: completedAtMs - startedAtMs,
            finalFallback: true,
            confusedWithSkillId,
          }),
        );
      } else {
        await adaptiveService.recordAndSelect({
          attempt: createMathTapAttempt({
            skillId: currentItem.skillId,
            ...mathAttemptContext(currentItem),
            selectedAnswer: choice,
            expectedAnswer: currentItem.label,
            attemptNumber,
            startedAt: new Date(startedAtMs).toISOString(),
            completedAt: new Date(completedAtMs).toISOString(),
            responseTimeMs: completedAtMs - startedAtMs,
            confusedWithSkillId,
          }),
          selectionMode: "SEQUENTIAL",
          candidates: sessionCandidates,
          currentActivityId: currentItem.id,
        });
        setBusy(false);
      }
    },
    [attempts, busy, celebrateAndAdvance, currentItem, items, revealAndAdvance, sessionCandidates],
  );

  const handleISaidIt = useCallback(async () => {
    if (!currentItem || busy) return;
    const now = new Date().toISOString();
    await prepareAdaptiveNext(
      createMathSpokenAttempt({
        skillId: currentItem.skillId,
        ...mathAttemptContext(currentItem),
        expectedAnswer: currentItem.label,
        transcript: null,
        matchType: "unmeasured",
        attemptNumber: 1,
        startedAt: now,
        completedAt: now,
        responseTimeMs: null,
        provider: "manual",
      }),
    );
    advance();
  }, [currentItem, busy, prepareAdaptiveNext, advance]);

  // Only rendered for spoken-mode items — tap items have no separate
  // "Next" affordance, since TapChoices already lets the child act
  // directly and revealAndAdvance covers the "give up" path after
  // MAX_ATTEMPTS (same as Reading has no "Next" during a discrimination).
  const handleNext = useCallback(async () => {
    if (!currentItem || busy) return;
    setBusy(true);
    if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    cancelSpeech();
    const now = new Date().toISOString();
    await prepareAdaptiveNext(
      createMathSpokenAttempt({
        skillId: currentItem.skillId,
        ...mathAttemptContext(currentItem),
        expectedAnswer: currentItem.label,
        transcript: null,
        matchType: "unmeasured",
        attemptNumber: Math.max(1, attempts + 1),
        startedAt: now,
        completedAt: now,
        responseTimeMs: null,
        provider: "manual",
      }),
    );
    const fallbackId = getNextMathItem(currentItem.id)?.id ?? currentItem.id;
    nextCandidateRef.current =
      adaptiveCandidates.find((candidate) => candidate.activityId === fallbackId) ?? null;
    advance();
  }, [adaptiveCandidates, advance, attempts, busy, currentItem, prepareAdaptiveNext]);

  if (!restored || !currentItem) {
    return (
      <AppLayout>
        <PracticeBackdrop symbols={["1", "2", "3", "7", "9", "10"]} />
        <div className="grid min-h-[50vh] place-items-center text-muted-foreground">
          Preparing number practice…
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PracticeBackdrop symbols={["1", "2", "3", "7", "9", "10"]} />
      <div className="flex animate-fade-in flex-col items-center gap-8 pb-10">
        <PracticeEduStage expression={eduExpression} celebrate={banner?.kind === "celebrate"} />

        <div className="flex flex-col items-center gap-3">
          <p className="max-w-xl text-center text-lg font-bold text-muted-foreground">
            {currentItem.prompt}
          </p>
          <MathCard item={currentItem} banner={banner} />
        </div>

        {currentItem.responseMode === "tap" ? (
          <TapChoices
            choices={currentItem.choices ?? []}
            disabled={busy}
            onChoose={handleTapChoice}
          />
        ) : (
          <div className="flex w-full max-w-xl flex-col items-center gap-5 sm:flex-row sm:justify-center sm:gap-6">
            <button
              type="button"
              onClick={handleListen}
              disabled={busy}
              aria-label="Listen"
              className="flex h-20 w-20 items-center justify-center rounded-full text-white shadow-lg transition-transform hover:scale-105 disabled:opacity-50 disabled:hover:scale-100 sm:h-24 sm:w-24"
              style={{ background: "var(--gradient-button)" }}
            >
              <Volume2 className="h-9 w-9 sm:h-10 sm:w-10" />
            </button>

            {voice.supported ? (
              <button
                type="button"
                onClick={handleYourTurn}
                disabled={busy}
                aria-label="Your turn"
                className={`flex h-24 w-24 items-center justify-center rounded-full text-white shadow-xl transition-transform disabled:opacity-50 sm:h-28 sm:w-28 ${
                  voice.recording ? "animate-pulse-ring scale-105" : "hover:scale-105"
                }`}
                style={{ background: "var(--gradient-hero)" }}
              >
                <Mic className="h-11 w-11 sm:h-12 sm:w-12" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleISaidIt}
                disabled={busy}
                className="flex h-24 items-center justify-center gap-2 rounded-full px-8 text-lg font-extrabold text-white shadow-xl transition-transform hover:scale-105 disabled:opacity-50 sm:h-28"
                style={{ background: "var(--gradient-hero)" }}
              >
                <Check className="h-8 w-8" />
                Continue without speech check
              </button>
            )}

            <button
              type="button"
              onClick={handleNext}
              aria-label="Next"
              disabled={busy}
              className="flex h-20 w-20 items-center justify-center rounded-full bg-white/70 text-foreground shadow-lg transition-transform hover:scale-105 sm:h-24 sm:w-24"
            >
              <ArrowRight className="h-9 w-9 sm:h-10 sm:w-10" />
            </button>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
