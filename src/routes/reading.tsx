// Reading Practice — letters, numbers, then simple words, for early
// learners. A new section alongside the existing diagnostic/report/
// roadmap product, not a replacement for any of it.
//
// Speech recognition (Groq Whisper STT) is an ENHANCEMENT, never a dependency —
// see src/lib/readingSpeech.functions.ts's header comment for the full
// contract. Only measured speech celebrates; technical failures stay neutral
// and manual progression requires an explicit action.

import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { AppLayout } from "@/components/AppLayout";
import {
  ReadingSceneBackground,
  type ReadingScene,
} from "@/modules/reading/components/ReadingSceneBackground";
import {
  ReadingActionArea,
  type ReadingUiState,
} from "@/modules/reading/components/ReadingActionArea";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getNextReadingItem,
  getReadingItems,
  getReadingItemsByType,
  type ReadingItem,
} from "@/modules/reading";
import { readingProgress } from "@/modules/reading/progress";
import { fetchReadingProgress } from "@/modules/reading/progressService";
import { useLiteracyLesson } from "@/modules/literacy";
import { evaluateSpeech } from "@/modules/reading/speechEvidence";
import { matchTranscript, normalizeTranscript } from "@/modules/reading/matching";
import { recordUnmatchedTranscript } from "@/modules/reading/transcriptLog";
import { cancelSpeech, useVoiceTutor } from "@/modules/voiceTutor";
import { transcribeReadingAttempt } from "@/lib/readingSpeech.functions";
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
    // Preload all three scene images up front — the crossfade in
    // ReadingSceneBackground only looks smooth if the browser has already
    // fetched/decoded the target image before a state change makes it the
    // active layer; without this hint, the (~1.3MB each) PNGs can still be
    // mid-decode the first time a given scene is revealed, which shows as
    // the old scene holding a beat past the CSS transition before the new
    // one snaps in — verified in-browser during this round.
    links: [
      { rel: "preload", as: "image", href: "/scenes/reading-idle.png" },
      { rel: "preload", as: "image", href: "/scenes/reading-listening.png" },
      { rel: "preload", as: "image", href: "/scenes/reading-correct.png" },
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
  const voice = useVoiceTutor();

  const [currentId, setCurrentId] = useState<string | null>(null);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [attempts, setAttempts] = useState(0);
  const [banner, setBanner] = useState<ReadingCardBanner>(null);
  const [busy, setBusy] = useState(false);
  // Whether Listen has been played at least once for the current item —
  // the one genuinely new piece of state this round adds (nothing existing
  // already tracked "has the learner heard this yet"). Drives the
  // idle -> ready-to-speak transition below.
  const [hasListened, setHasListened] = useState(false);
  // Consecutive technical (no-transcript/API/timeout) failures on the
  // current item — resets the moment a real transcript comes back, or a
  // new item loads. Drives when the secondary manual fallback appears
  // inside the technical-failure state (only after it's happened more
  // than once in a row, never on the very first hiccup).
  const [technicalFailureStreak, setTechnicalFailureStreak] = useState(0);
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
    setHasListened(false);
    setTechnicalFailureStreak(0);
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
    setHasListened(false);
    setTechnicalFailureStreak(0);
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
          selectionMode: "SEQUENTIAL",
          candidates: sessionCandidates,
          prerequisites: adaptivePrerequisites,
          currentActivityId: currentItem.id,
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
    [adaptiveCandidates, adaptivePrerequisites, currentItem, sessionCandidates],
  );

  const celebrateAndAdvance = useCallback(
    async (attempt: LearningAttemptDraft) => {
      setBanner({
        kind: "celebrate",
        text: CELEBRATIONS[Math.floor(Math.random() * CELEBRATIONS.length)],
      });
      setBusy(true);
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
      voice.speakWithFallback(currentItem.audio.src, currentItem.spokenText ?? currentItem.label);
      await prepareAdaptiveNext(attempt);
      advanceTimerRef.current = window.setTimeout(advance, 2600);
    },
    [currentItem, advance, prepareAdaptiveNext, voice],
  );

  const reportTechnicalFailure = useCallback(
    async (attempt: LearningAttemptDraft) => {
      await prepareAdaptiveNext(attempt);
      nextCandidateRef.current = null;
      setBanner({ kind: "together", text: "I couldn't hear you. Let's try again." });
      setBusy(false);
      setTechnicalFailureStreak((n) => n + 1);
    },
    [prepareAdaptiveNext],
  );

  const handleListen = useCallback(() => {
    if (!currentItem || busy) return;
    setHasListened(true);
    // Pre-generated ElevenLabs clip when it exists; speakClip() itself
    // falls back to speechSynthesis (via the manifest's `text`) when the
    // MP3 hasn't been generated yet — see modules/audio/player.ts.
    voice.speakClip(currentItem.id);
  }, [currentItem, busy, voice]);

  const handleYourTurn = useCallback(async () => {
    if (!currentItem || busy || voice.recording) return;
    const startedAtMs = Date.now();
    const requestVersion = requestVersionRef.current;
    setBusy(true);
    const clip = await voice.record();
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
      debugReadingSpeech("stt-request", {
        blobSize: clip.blob.size,
        mimeType: clip.mimeType,
      });
      const transcription = await voice.transcribe(clip, (input) => transcribe({ data: input }));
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
      // A real transcript came back — whether it matched or not, the mic/STT
      // pipeline itself is clearly working, so the technical-failure streak
      // (which only exists to escalate the manual fallback's visibility) no
      // longer applies.
      setTechnicalFailureStreak(0);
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
          selectionMode: "SEQUENTIAL",
          candidates: sessionCandidates,
          prerequisites: adaptivePrerequisites,
          currentActivityId: currentItem.id,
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
    voice,
    attempts,
    transcribe,
    celebrateAndAdvance,
    sayItTogetherAndAdvance,
    reportTechnicalFailure,
    items,
    sessionCandidates,
    adaptivePrerequisites,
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

  // Fast-forwards the already-scheduled advance for the "correct" and
  // "remediation" states — the attempt itself was already recorded when
  // celebrateAndAdvance/sayItTogetherAndAdvance ran; this just lets the
  // learner skip the rest of the timed wait instead of the screen doing
  // nothing until it elapses. Only reachable from those two states' own
  // Continue button (see ReadingActionArea).
  const handleContinueNow = useCallback(() => {
    if (advanceTimerRef.current) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    cancelSpeech();
    advance();
  }, [advance]);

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
      try {
        const decision = await adaptiveService.recordAndSelect({
          attempt: draft,
          selectionMode: "SEQUENTIAL",
          candidates: sessionCandidates,
          prerequisites: adaptivePrerequisites,
          progressionSkillId: currentItem.skillId,
          currentActivityId: activeDiscrimination.id,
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
      sessionCandidates,
    ],
  );

  // The single source of truth for what the action area shows — derived
  // from state that already existed (voice.state/voice.recording from
  // useVoiceTutor, banner/busy/attempts from the existing reading flow)
  // plus the one new flag from the previous round (hasListened). Nothing
  // here invents a second copy of any existing state; it's a pure read of
  // what's already tracked.
  //
  // Precedence, top to bottom: an active banner always wins (it's the
  // most specific signal — celebrate = correct, together = either
  // technical-failure or the repeated-failure "say it together" fallback,
  // distinguished by `busy` since only the latter auto-advances); then the
  // voice pipeline's own listening/processing phases; then a completed
  // wrong attempt; then whether Listen has played yet for this item.
  const uiState: ReadingUiState = useMemo(() => {
    if (banner?.kind === "celebrate") return "correct";
    if (banner?.kind === "together") return busy ? "remediation" : "technical-failure";
    if (voice.state === "listening") return "listening";
    if (voice.state === "processing" || busy) return "processing";
    if (attempts > 0) return "incorrect";
    if (hasListened) return "ready-to-speak";
    return "idle";
  }, [banner, busy, voice.state, attempts, hasListened]);

  // Maps the same eight interaction states onto the three painted scenes.
  // Only "listening" and "correct" have dedicated art; every other state
  // (including the transitional "processing" and the neutral incorrect/
  // technical-failure/remediation states) reuses the idle scene, per this
  // round's explicit instruction rather than inventing more art.
  const scene: ReadingScene =
    uiState === "listening" || uiState === "processing"
      ? "listening"
      : uiState === "correct"
        ? "correct"
        : "idle";

  if (!restored || !currentItem) {
    return (
      <AppLayout>
        <ReadingSceneBackground scene="idle" />
        <div className="grid min-h-[50vh] place-items-center">
          <span className="rounded-full bg-white/92 px-6 py-3 font-semibold text-foreground shadow-lg">
            Preparing reading practice…
          </span>
        </div>
      </AppLayout>
    );
  }

  const stageItems = getReadingItemsByType(currentItem.type);
  const stageCompleted = stageItems.filter((i) => completedIds.has(i.id)).length;

  return (
    <AppLayout sidebarCollapsed>
      <ReadingSceneBackground scene={scene} />
      <div className="relative z-10 flex animate-fade-in flex-col items-center gap-6 px-4 pb-10 pt-2 sm:gap-8">
        <StageProgress
          stage={currentItem.type}
          completed={stageCompleted}
          total={stageItems.length}
        />

        {activeDiscrimination ? (
          <DiscriminationCard
            activity={activeDiscrimination}
            disabled={busy}
            message={discriminationMessage}
            onSelect={handleDiscriminationChoice}
          />
        ) : (
          <>
            <div className="flex flex-col items-center gap-3">
              <p className="max-w-xl rounded-full bg-white/85 px-5 py-1.5 text-center text-lg font-bold text-foreground shadow-sm">
                {currentItem.prompt}
              </p>
              <ReadingCard item={currentItem} banner={banner} />
            </div>

            <ReadingActionArea
              uiState={uiState}
              micSupported={voice.supported}
              onListen={handleListen}
              onSpeak={handleYourTurn}
              onContinue={handleContinueNow}
              onManualContinue={handleISaidIt}
              showManualFallback={technicalFailureStreak >= 2 || !voice.supported}
            />
          </>
        )}
      </div>
    </AppLayout>
  );
}
