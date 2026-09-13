// Reading Practice — letters, numbers, then simple words, for early
// learners. A new section alongside the existing diagnostic/report/
// roadmap product, not a replacement for any of it.
//
// Speech recognition (Sarvam STT) is an ENHANCEMENT, never a dependency —
// see src/lib/readingSpeech.functions.ts's header comment for the full
// contract. Only measured speech celebrates; technical failures stay neutral
// and manual progression requires an explicit action.

import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { AppLayout } from "@/components/AppLayout";
import { EduAvatar, type EduExpression } from "@/components/EduAvatar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Mic, Volume2 } from "lucide-react";
import {
  getNextReadingItem,
  getReadingItems,
  getReadingItemsByType,
  type ReadingItem,
} from "@/modules/reading";
import { readingProgress } from "@/modules/reading/progress";
import { fetchReadingProgress } from "@/modules/reading/progressService";
import { useLiteracyLesson } from "@/modules/literacy";
import { evaluateSpeech, withSpeechTimeout } from "@/modules/reading/speechEvidence";
import { matchTranscript, normalizeTranscript } from "@/modules/reading/matching";
import { recordUnmatchedTranscript } from "@/modules/reading/transcriptLog";
import { useMicRecorder } from "@/modules/reading/useMicRecorder";
import { blobToBase64 } from "@/modules/reading/audioEncoding";
import { transcribeReadingAttempt } from "@/lib/readingSpeech.functions";
import { playClip } from "@/modules/audio/player";
import { ReadingCard, type ReadingCardBanner } from "@/modules/reading/components/ReadingCard";
import { DiscriminationCard } from "@/modules/reading/components/DiscriminationCard";
import { StageProgress } from "@/modules/reading/components/StageProgress";
import {
  adaptiveService,
  buildReadingPrerequisites,
  createReadingDiscriminationAttempt,
  createReadingAttempt,
  getDiscriminationActivity,
  readingCandidates,
  type AdaptiveCandidate,
  type LearningAttemptDraft,
  type ReadingSkillId,
} from "@/modules/adaptive";

export const Route = createFileRoute("/reading")({
  head: () => ({
    meta: [
      { title: "Reading Practice — Edurance" },
      {
        name: "description",
        content: "Letters, numbers, and first words — simple reading practice for early learners.",
      },
    ],
  }),
  component: () => (
    <AuthGuard>
      <ReadingPage />
    </AuthGuard>
  ),
});

const MAX_ATTEMPTS = 2;

function debugReadingSpeech(event: string, details: Record<string, unknown> = {}) {
  if (import.meta.env.DEV) console.debug(`[reading-speech:${event}]`, details);
}

const CELEBRATIONS = [
  "Great job! 🎉",
  "You got it! ⭐",
  "Wonderful! 🌟",
  "Yes! 🎈",
  "Nicely done! 🥳",
];

function speak(text: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
    // Deferred by a tick — an immediate speak() right after cancel() can be
    // silently dropped in Chromium, same race LessonPlayer.tsx works around.
    window.setTimeout(() => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "en-IN";
      u.rate = 0.85;
      u.pitch = 1.05;
      window.speechSynthesis?.speak(u);
    }, 0);
  } catch {
    /* no-op */
  }
}

function playItemAudio(item: ReadingItem) {
  if (item.audio.src) {
    try {
      const audio = new Audio(item.audio.src);
      audio.onerror = () => speak(item.spokenText ?? item.label);
      void audio.play().catch(() => speak(item.spokenText ?? item.label));
      return;
    } catch {
      /* fall through to TTS */
    }
  }
  speak(item.spokenText ?? item.label);
}

function readingAttemptContext(item: ReadingItem) {
  return {
    activityType: item.activityType,
    activityId: item.id,
    learningLevel: item.level,
  } as const;
}

export function ReadingPage() {
  const items = useMemo(() => getReadingItems(), []);
  const adaptiveCandidates = useMemo(() => readingCandidates(items), [items]);
  const adaptivePrerequisites = useMemo(() => buildReadingPrerequisites(items), [items]);
  const transcribe = useServerFn(transcribeReadingAttempt);
  const mic = useMicRecorder();

  const [currentId, setCurrentId] = useState<string | null>(null);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [attempts, setAttempts] = useState(0);
  const [banner, setBanner] = useState<ReadingCardBanner>(null);
  const [busy, setBusy] = useState(false);
  const [eduExpression, setEduExpression] = useState<EduExpression>("reading");
  const [activeDiscriminationId, setActiveDiscriminationId] = useState<string | null>(null);
  const [discriminationAttempt, setDiscriminationAttempt] = useState(0);
  const [discriminationMessage, setDiscriminationMessage] = useState<string | null>(null);
  const advanceTimerRef = useRef<number | null>(null);
  const requestVersionRef = useRef(0);
  const nextCandidateRef = useRef<AdaptiveCandidate | null>(null);
  const discriminationStartedAtRef = useRef(Date.now());

  const loadCompleted = useCallback(async (isCurrent: () => boolean) => {
    const records = await fetchReadingProgress();
    if (!isCurrent()) return [];
    readingProgress.hydrateFromRemote(records);
    return readingProgress.listCompletedIds();
  }, []);
  const restored = useLiteracyLesson({
    domain: "reading",
    progression: "sequential",
    candidates: adaptiveCandidates,
    prerequisites: adaptivePrerequisites,
    loadCompleted,
  });
  const sessionCandidates = adaptiveCandidates;
  const reviewDueSkillIds = useMemo<ReadingSkillId[]>(() => [], []);
  useEffect(() => {
    requestVersionRef.current++;
    if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    setBusy(false);
    setCurrentId(
      restored
        ? restored.candidate.kind === "discrimination"
          ? restored.fallback.activityId
          : restored.candidate.activityId
        : null,
    );
    setActiveDiscriminationId(
      restored?.candidate.kind === "discrimination" ? restored.candidate.activityId : null,
    );
    setCompletedIds(new Set(restored?.completedIds ?? []));
    setAttempts(0);
    setBanner(null);
    nextCandidateRef.current = null;
  }, [restored]);

  useEffect(
    () => () => {
      requestVersionRef.current++;
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    },
    [],
  );

  const currentItem = useMemo(
    () => (currentId ? (items.find((i) => i.id === currentId) ?? null) : null),
    [items, currentId],
  );
  const activeDiscrimination = useMemo(
    () => (activeDiscriminationId ? getDiscriminationActivity(activeDiscriminationId) : null),
    [activeDiscriminationId],
  );

  useEffect(() => {
    if (activeDiscriminationId) discriminationStartedAtRef.current = Date.now();
  }, [activeDiscriminationId]);

  const advance = useCallback(() => {
    if (!currentItem) return;
    if (!activeDiscriminationId) {
      readingProgress.markCompleted(currentItem.id, currentItem.type);
      setCompletedIds((prev) => {
        if (prev.has(currentItem.id)) return prev;
        const next = new Set(prev);
        next.add(currentItem.id);
        return next;
      });
    }
    const fallbackItem = getNextReadingItem(currentItem.id);
    const selected = nextCandidateRef.current;
    nextCandidateRef.current = null;
    setAttempts(0);
    setBanner(null);
    setDiscriminationMessage(null);
    setBusy(false);
    setEduExpression("reading");
    if (selected?.kind === "discrimination") {
      setActiveDiscriminationId(selected.activityId);
      setDiscriminationAttempt((count) => (activeDiscriminationId ? count + 1 : 0));
      return;
    }
    setActiveDiscriminationId(null);
    setDiscriminationAttempt(0);
    setCurrentId(selected?.activityId ?? fallbackItem?.id ?? currentItem.id);
  }, [activeDiscriminationId, currentItem]);

  const prepareAdaptiveNext = useCallback(
    async (attempt: LearningAttemptDraft) => {
      if (!currentItem) return;
      const fallback = getNextReadingItem(currentItem.id);
      try {
        await adaptiveService.recordAndSelect({
          attempt,
          candidates: sessionCandidates,
          prerequisites: adaptivePrerequisites,
          currentActivityId: currentItem.id,
          reviewDueSkillIds,
        });
        nextCandidateRef.current =
          /* Navigation remains sequential; AE selection is advisory here. */
          adaptiveCandidates.find(
            (candidate) => candidate.activityId === (fallback?.id ?? currentItem.id),
          ) ?? null;
      } catch (error) {
        if (import.meta.env.DEV) console.warn("[adaptive-reading-failure]", error);
        nextCandidateRef.current =
          adaptiveCandidates.find(
            (candidate) => candidate.activityId === (fallback?.id ?? currentItem.id),
          ) ?? null;
      }
    },
    [adaptiveCandidates, adaptivePrerequisites, currentItem, reviewDueSkillIds, sessionCandidates],
  );

  const celebrateAndAdvance = useCallback(
    async (attempt: LearningAttemptDraft) => {
      setBanner({
        kind: "celebrate",
        text: CELEBRATIONS[Math.floor(Math.random() * CELEBRATIONS.length)],
      });
      setBusy(true);
      setEduExpression("excited");
      await prepareAdaptiveNext(attempt);
      advanceTimerRef.current = window.setTimeout(advance, 1600);
    },
    [advance, prepareAdaptiveNext],
  );

  const sayItTogetherAndAdvance = useCallback(
    async (attempt: LearningAttemptDraft) => {
      if (!currentItem) return;
      setBanner({ kind: "together", text: "Let's say it together!" });
      setBusy(true);
      playItemAudio(currentItem);
      await prepareAdaptiveNext(attempt);
      advanceTimerRef.current = window.setTimeout(advance, 2600);
    },
    [currentItem, advance, prepareAdaptiveNext],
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
      setEduExpression("reading");
    },
    [prepareAdaptiveNext],
  );

  const handleListen = useCallback(() => {
    if (!currentItem || busy) return;
    // Pre-generated ElevenLabs clip when it exists; playClip() itself
    // falls back to speechSynthesis (via the manifest's `text`) when the
    // MP3 hasn't been generated yet — see modules/audio/player.ts.
    playClip(currentItem.id);
  }, [currentItem, busy]);

  const handleYourTurn = useCallback(async () => {
    if (!currentItem || busy || mic.recording) return;
    const startedAtMs = Date.now();
    const requestVersion = requestVersionRef.current;
    setBusy(true);
    const clip = await mic.record();
    if (requestVersion !== requestVersionRef.current) return;
    if (!clip) {
      // Recording itself failed (permission revoked mid-session, no audio
      // captured) — never block: same graceful fallback as an unreachable
      // transcription API.
      const completedAtMs = Date.now();
      await reportTechnicalFailure(
        createReadingAttempt({
          skillId: currentItem.skillId,
          ...readingAttemptContext(currentItem),
          expectedText: currentItem.spokenText ?? currentItem.label,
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
      debugReadingSpeech("capture-ready", {
        durationMs: clip.durationMs,
        blobSize: clip.blob.size,
        mimeType: clip.mimeType,
        signalPeakRms: clip.signalPeakRms,
        signalAnalysis: clip.signalAnalysis,
      });
      const audioBase64 = await blobToBase64(clip.blob);
      debugReadingSpeech("stt-request", {
        blobSize: clip.blob.size,
        mimeType: clip.mimeType,
      });
      const transcription = await withSpeechTimeout(
        transcribe({ data: { audioBase64, mimeType: clip.mimeType } }),
      );
      const { transcript } = transcription;
      debugReadingSpeech("stt-response", {
        received: true,
        rawTranscript: transcript,
        normalizedTranscript: transcript ? normalizeTranscript(transcript) : null,
        technicalErrorCategory: transcription.errorCategory,
      });
      if (requestVersion !== requestVersionRef.current) return;
      const completedAtMs = Date.now();
      const evaluated = evaluateSpeech(currentItem, transcript);
      if (evaluated.kind === "technical_failure") {
        await reportTechnicalFailure(
          createReadingAttempt({
            skillId: currentItem.skillId,
            ...readingAttemptContext(currentItem),
            expectedText: currentItem.spokenText ?? currentItem.label,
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
          createReadingAttempt({
            skillId: currentItem.skillId,
            ...readingAttemptContext(currentItem),
            expectedText: currentItem.spokenText ?? currentItem.label,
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

      // Only a REAL transcript that simply didn't match is worth logging —
      // a null transcript means the call itself failed/was unconfigured,
      // not a mis-transcription.
      if (transcript) {
        void recordUnmatchedTranscript({ itemId: currentItem.id, transcript });
        setEduExpression("confused"); // curious, not upset — never "sad"
      }

      setAttempts(attemptNumber);

      const confusedWithSkillId = transcript
        ? (items.find(
            (item) =>
              item.id !== currentItem.id &&
              item.type === currentItem.type &&
              matchTranscript(item, transcript) !== "no_match",
          )?.skillId as ReadingSkillId | undefined)
        : undefined;

      // No transcript at all (key missing / call failed) skips straight to
      // the together-fallback rather than spending a second attempt
      // against an API that isn't working this session.
      if (!transcript || attemptNumber >= MAX_ATTEMPTS) {
        await sayItTogetherAndAdvance(
          createReadingAttempt({
            skillId: currentItem.skillId,
            ...readingAttemptContext(currentItem),
            expectedText: currentItem.spokenText ?? currentItem.label,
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
          attempt: createReadingAttempt({
            skillId: currentItem.skillId,
            ...readingAttemptContext(currentItem),
            expectedText: currentItem.spokenText ?? currentItem.label,
            transcript,
            matchType: "no_match",
            attemptNumber,
            startedAt: new Date(startedAtMs).toISOString(),
            completedAt: new Date(completedAtMs).toISOString(),
            responseTimeMs: completedAtMs - startedAtMs,
            confusedWithSkillId,
          }),
          candidates: sessionCandidates,
          prerequisites: adaptivePrerequisites,
          currentActivityId: currentItem.id,
          reviewDueSkillIds,
        });
        setBusy(false);
        setBanner(null);
      }
    } catch (error) {
      debugReadingSpeech("stt-failed", {
        technicalErrorCategory:
          error instanceof Error && error.message === "Speech timeout"
            ? "client_timeout"
            : "request_failed",
      });
      if (requestVersion !== requestVersionRef.current) return;
      const completedAtMs = Date.now();
      await reportTechnicalFailure(
        createReadingAttempt({
          skillId: currentItem.skillId,
          ...readingAttemptContext(currentItem),
          expectedText: currentItem.spokenText ?? currentItem.label,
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
    mic,
    attempts,
    transcribe,
    celebrateAndAdvance,
    sayItTogetherAndAdvance,
    reportTechnicalFailure,
    items,
    sessionCandidates,
    adaptivePrerequisites,
    reviewDueSkillIds,
  ]);

  const handleISaidIt = useCallback(async () => {
    if (!currentItem || busy) return;
    const now = new Date().toISOString();
    await prepareAdaptiveNext(
      createReadingAttempt({
        skillId: currentItem.skillId,
        ...readingAttemptContext(currentItem),
        expectedText: currentItem.spokenText ?? currentItem.label,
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

  const handleNext = useCallback(async () => {
    if (!currentItem || busy) return;
    setBusy(true);
    if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    const now = new Date().toISOString();
    await prepareAdaptiveNext(
      createReadingAttempt({
        skillId: currentItem.skillId,
        ...readingAttemptContext(currentItem),
        expectedText: currentItem.spokenText ?? currentItem.label,
        transcript: null,
        matchType: "unmeasured",
        attemptNumber: Math.max(1, attempts + 1),
        startedAt: now,
        completedAt: now,
        responseTimeMs: null,
        provider: "manual",
      }),
    );
    const fallbackId = getNextReadingItem(currentItem.id)?.id ?? currentItem.id;
    nextCandidateRef.current =
      adaptiveCandidates.find((candidate) => candidate.activityId === fallbackId) ?? null;
    advance();
  }, [adaptiveCandidates, advance, attempts, busy, currentItem, prepareAdaptiveNext]);

  const handleDiscriminationChoice = useCallback(
    async (choice: string) => {
      if (!activeDiscrimination || !currentItem || busy) return;
      setBusy(true);
      const completedAtMs = Date.now();
      const draft = createReadingDiscriminationAttempt({
        activityId: activeDiscrimination.id,
        targetSkillIds: activeDiscrimination.targetSkillIds,
        prompt: activeDiscrimination.prompt,
        choices: activeDiscrimination.choices,
        correctChoice: activeDiscrimination.correctChoice,
        selectedChoice: choice,
        attemptNumber: discriminationAttempt + 1,
        startedAt: new Date(discriminationStartedAtRef.current).toISOString(),
        completedAt: new Date(completedAtMs).toISOString(),
        responseTimeMs: completedAtMs - discriminationStartedAtRef.current,
      });
      setDiscriminationMessage(
        choice === activeDiscrimination.correctChoice
          ? "Great looking! ⭐"
          : "Let's try another one!",
      );
      setEduExpression(choice === activeDiscrimination.correctChoice ? "excited" : "confused");
      try {
        const decision = await adaptiveService.recordAndSelect({
          attempt: draft,
          candidates: sessionCandidates,
          prerequisites: adaptivePrerequisites,
          progressionSkillId: currentItem.skillId,
          currentActivityId: activeDiscrimination.id,
          reviewDueSkillIds,
        });
        const fallbackId = getNextReadingItem(currentItem.id)?.id ?? currentItem.id;
        nextCandidateRef.current =
          decision?.selection.candidate ??
          adaptiveCandidates.find((candidate) => candidate.activityId === fallbackId) ??
          null;
      } catch (error) {
        if (import.meta.env.DEV) console.warn("[adaptive-reading-remediation-failure]", error);
        const fallbackId = getNextReadingItem(currentItem.id)?.id ?? currentItem.id;
        nextCandidateRef.current =
          adaptiveCandidates.find((candidate) => candidate.activityId === fallbackId) ?? null;
      }
      advanceTimerRef.current = window.setTimeout(advance, 1200);
    },
    [
      activeDiscrimination,
      adaptiveCandidates,
      adaptivePrerequisites,
      advance,
      busy,
      currentItem,
      discriminationAttempt,
      reviewDueSkillIds,
      sessionCandidates,
    ],
  );

  if (!restored || !currentItem) {
    return (
      <AppLayout>
        <div className="grid min-h-[50vh] place-items-center text-muted-foreground">
          Preparing reading practice…
        </div>
      </AppLayout>
    );
  }

  const stageItems = getReadingItemsByType(currentItem.type);
  const stageCompleted = stageItems.filter((i) => completedIds.has(i.id)).length;

  return (
    <AppLayout>
      <div className="flex animate-fade-in flex-col items-center gap-8 pb-10">
        <StageProgress
          stage={currentItem.type}
          completed={stageCompleted}
          total={stageItems.length}
        />

        <EduAvatar expression={eduExpression} size="lg" />

        {activeDiscrimination ? (
          <DiscriminationCard
            activity={activeDiscrimination}
            disabled={busy}
            message={discriminationMessage}
            onSelect={handleDiscriminationChoice}
          />
        ) : (
          <div className="flex flex-col items-center gap-3">
            <p className="max-w-xl text-center text-lg font-bold text-muted-foreground">
              {currentItem.prompt}
            </p>
            <ReadingCard item={currentItem} banner={banner} />
          </div>
        )}

        {!activeDiscrimination && (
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

            {mic.supported ? (
              <button
                type="button"
                onClick={handleYourTurn}
                disabled={busy}
                aria-label="Your turn"
                className={`flex h-24 w-24 items-center justify-center rounded-full text-white shadow-xl transition-transform disabled:opacity-50 sm:h-28 sm:w-28 ${
                  mic.recording ? "animate-pulse-ring scale-105" : "hover:scale-105"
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

        {!activeDiscrimination && (
          <div className="flex gap-6 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <span>Listen</span>
            <span>{mic.supported ? "Your Turn" : "I Said It"}</span>
            <span>Next</span>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
