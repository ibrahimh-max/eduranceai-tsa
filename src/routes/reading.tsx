// Reading Practice — letters, numbers, then simple words, for early
// learners. A new section alongside the existing diagnostic/report/
// roadmap product, not a replacement for any of it.
//
// Speech recognition (Groq Whisper STT) is an ENHANCEMENT, never a dependency —
// see src/lib/readingSpeech.functions.ts's header comment for the full
// contract. Only measured speech celebrates; technical failures stay neutral
// and manual progression requires an explicit action.
//
// Presentation is the full-screen learner scene (modules/learnerScene): no
// dashboard chrome during a lesson. This file still owns ALL of the reading
// logic — speech evaluation, attempt recording, adaptive selection,
// sequential progression — exactly as before; ListenAndRepeatGame only
// renders the phase derived below and calls back into these handlers.

import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import {
  EduCharacter,
  effectForPhase,
  FeedbackLayer,
  LearnerScene,
  ListenAndRepeatGame,
  MinimalHUD,
  READING_ROOM,
  type LearnerPhase,
} from "@/modules/learnerScene";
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
import { DiscriminationCard } from "@/modules/reading/components/DiscriminationCard";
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
    // Preload only what the first frame needs — the room's background plate
    // and Edu's intro pose. Every other pose is warmed in idle time by
    // ListenAndRepeatGame, so the lesson starts fast and no phase change
    // waits on a download.
    links: [
      { rel: "preload", as: "image", href: "/reading-bg.webp", fetchPriority: "high" },
      { rel: "preload", as: "image", href: "/edu/greeting.jpeg" },
    ],
  }),
  component: ReadingRoute,
});

function ReadingRoute() {
  const router = useRouter();
  // Back leaves the lesson the way the learner came in. Progress is already
  // persisted per completed item (readingProgress + Supabase) and restored
  // by useLiteracyLesson on return, so exiting loses nothing.
  const exit = useCallback(() => {
    if (router.history.canGoBack()) router.history.back();
    else void router.navigate({ to: "/dashboard" });
  }, [router]);
  return (
    <AuthGuard>
      <ReadingPage onExit={exit} />
    </AuthGuard>
  );
}

type ReadingBanner = null | { kind: "celebrate" | "together"; text: string };

const MAX_ATTEMPTS = 2;
/** Items per short lesson. A presentation grouping only — the sequential
 *  order and adaptive selection underneath are unchanged; every N finished
 *  items the learner gets a "lesson complete" moment, then carries on. */
const LESSON_LENGTH = 4;
/** Never strand the learner on "listen" if playback's end event never fires
 *  (a known speechSynthesis quirk): move on to their turn regardless. */
const LISTEN_MAX_MS = 6000;

const STAGE_NOUN: Record<ReadingItem["type"], string> = {
  letter: "letters",
  number: "numbers",
  sound: "sounds",
  blend: "blends",
  word: "words",
  sentence: "sentences",
};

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

function defaultExit() {
  if (typeof window !== "undefined") window.history.back();
}

export function ReadingPage({ onExit = defaultExit }: { onExit?: () => void }) {
  const items = useMemo(() => getReadingItems(), []);
  const adaptiveCandidates = useMemo(() => readingCandidates(items), [items]);
  const adaptivePrerequisites = useMemo(() => buildReadingPrerequisites(items), [items]);
  const transcribe = useServerFn(transcribeReadingAttempt);
  const voice = useVoiceTutor();

  const [currentId, setCurrentId] = useState<string | null>(null);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [attempts, setAttempts] = useState(0);
  const [banner, setBanner] = useState<ReadingBanner>(null);
  const [busy, setBusy] = useState(false);
  // True while the item's audio is playing after Listen — the "listen" phase
  // (and the follow-along highlight). Presentation only.
  const [promptPlaying, setPromptPlaying] = useState(false);
  // Labels of items finished this session, in order. Drives the short-lesson
  // grouping (progress "2 of 4", the lesson-complete summary) — it is read
  // from `advance()`, never fed back into progression or selection.
  const [sessionLog, setSessionLog] = useState<Array<{ label: string; type: ReadingItem["type"] }>>(
    [],
  );
  // How many finished items the learner has already seen the lesson-complete
  // summary for, so it shows exactly once per lesson.
  const [acknowledgedSteps, setAcknowledgedSteps] = useState(0);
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
    setPromptPlaying(false);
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
      setSessionLog((log) => [...log, { label: currentItem.label, type: currentItem.type }]);
    }
    const fallbackItem = getNextReadingItem(currentItem.id);
    const selected = nextCandidateRef.current;
    nextCandidateRef.current = null;
    setAttempts(0);
    setBanner(null);
    setDiscriminationMessage(null);
    setBusy(false);
    setHasListened(false);
    setPromptPlaying(false);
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

  const handleListen = useCallback(async () => {
    if (!currentItem || busy) return;
    setHasListened(true);
    setPromptPlaying(true);
    // Pre-generated ElevenLabs clip when it exists; speakClip() itself
    // falls back to speechSynthesis (via the manifest's `text`) when the
    // MP3 hasn't been generated yet — see modules/audio/player.ts. It
    // resolves when playback ends; the timeout guarantees "listen" always
    // hands over to the learner's turn even if no end event ever arrives.
    let timer: number | undefined;
    try {
      await Promise.race([
        voice.speakClip(currentItem.id),
        new Promise<void>((resolve) => {
          timer = window.setTimeout(resolve, LISTEN_MAX_MS);
        }),
      ]);
    } finally {
      window.clearTimeout(timer);
      setPromptPlaying(false);
    }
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

  // Short-lesson grouping, derived purely from the session log.
  const finishedThisSession = sessionLog.length;
  const lessonComplete =
    finishedThisSession > 0 &&
    finishedThisSession % LESSON_LENGTH === 0 &&
    acknowledgedSteps !== finishedThisSession;
  const handleLessonContinue = useCallback(() => {
    setAcknowledgedSteps(finishedThisSession);
  }, [finishedThisSession]);

  // The single source of truth for the learner-scene phase — the derived
  // states from the previous round (see docs/READING_STATE_DRIVEN_UI.md),
  // renamed to the scene vocabulary (idle→intro, ready-to-speak→ready) and
  // extended with only what was missing: "listen" (item audio playing) and
  // "complete" (end of a short lesson). Every input is state the reading
  // flow already tracks; nothing here is a second state machine.
  //
  // Precedence, top to bottom: the lesson-complete moment; then an active
  // banner (celebrate = correct; together = technical-failure, or the
  // repeated-failure "say it together" remediation, distinguished by `busy`
  // since only the latter auto-advances); then the voice pipeline's own
  // listening/processing; then item audio playing; then a completed wrong
  // attempt; then whether Listen has played yet for this item.
  const phase: LearnerPhase = useMemo(() => {
    if (lessonComplete) return "complete";
    if (banner?.kind === "celebrate") return "correct";
    if (banner?.kind === "together") return busy ? "remediation" : "technical-failure";
    if (voice.state === "listening") return "listening";
    if (voice.state === "processing" || busy) return "processing";
    if (promptPlaying) return "listen";
    if (attempts > 0) return "incorrect";
    if (hasListened) return "ready";
    return "intro";
  }, [lessonComplete, banner, busy, voice.state, promptPlaying, attempts, hasListened]);

  // Short effects that reinforce a moment. Only on a phase *transition*
  // (never on mount or re-render), so every sound follows something the
  // learner just did. Skipped silently when effects are off or unsupplied.
  const previousPhaseRef = useRef<LearnerPhase | null>(null);
  useEffect(() => {
    const effect = effectForPhase(previousPhaseRef.current, phase);
    previousPhaseRef.current = phase;
    if (effect) voice.playEffect(effect);
  }, [phase, voice]);

  const lessonProgress = {
    completed: finishedThisSession % LESSON_LENGTH,
    total: LESSON_LENGTH,
  };

  if (!restored || !currentItem) {
    return (
      <LearnerScene
        scene={READING_ROOM}
        label="Reading practice"
        hud={<MinimalHUD progress={{ completed: 0, total: LESSON_LENGTH }} onBack={onExit} />}
        feedback={<FeedbackLayer message="Getting the reading room ready…" />}
        character={<EduCharacter eduState="waiting" />}
      />
    );
  }

  if (activeDiscrimination) {
    return (
      <LearnerScene
        scene={READING_ROOM}
        label="Reading practice"
        hud={<MinimalHUD progress={lessonProgress} onBack={onExit} />}
        feedback={<FeedbackLayer message={discriminationMessage ?? "Look closely!"} />}
        character={
          <EduCharacter eduState={discriminationMessage ? "celebrating" : "encouraging"} />
        }
        object={
          <div className="w-full max-w-xl">
            <DiscriminationCard
              activity={activeDiscrimination}
              disabled={busy}
              message={discriminationMessage}
              onSelect={handleDiscriminationChoice}
            />
          </div>
        }
      />
    );
  }

  const lastFinished = sessionLog[sessionLog.length - 1];
  const summaryStageType = lastFinished?.type ?? currentItem.type;
  const summaryStage = getReadingItemsByType(summaryStageType);
  const summaryStageDone = summaryStage.filter((i) => completedIds.has(i.id)).length;
  const isWordLike =
    currentItem.type === "word" || currentItem.type === "blend" || currentItem.type === "sentence";

  return (
    <ListenAndRepeatGame
      content={currentItem.label}
      expectedAnswer={currentItem.spokenText ?? currentItem.label}
      skillId={currentItem.skillId}
      audio={currentItem.id}
      illustration={isWordLike ? currentItem.label : undefined}
      mascotPrompt={isWordLike ? "Let's read this together!" : currentItem.prompt}
      phase={phase}
      feedbackText={banner?.text ?? null}
      audioPlaying={promptPlaying}
      progress={lessonProgress}
      summary={{
        items: sessionLog.slice(-LESSON_LENGTH).map((entry) => entry.label),
        overall: `${summaryStageDone} of ${summaryStage.length} ${STAGE_NOUN[summaryStageType]} read so far`,
      }}
      micSupported={voice.supported}
      showManualFallback={technicalFailureStreak >= 2 || !voice.supported}
      onListen={handleListen}
      onAttempt={handleYourTurn}
      onContinue={handleContinueNow}
      onComplete={handleLessonContinue}
      onManualContinue={handleISaidIt}
      onExit={onExit}
    />
  );
}
