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
  isHandlerAllowed,
  READING_ROOM,
  type ActionContext,
  type ControlHandler,
  type LearnerPhase,
} from "@/modules/learnerScene";
import { useSceneWithBackground } from "@/modules/sceneBackground";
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
import { recordUnmatchedTranscript, reportVoiceAttempt } from "@/modules/reading/transcriptLog";
import { cancelSpeech, useVoiceTutor } from "@/modules/voiceTutor";
import { PERSIST_WAIT_MS, PLAYBACK_MAX_MS, settleWithin } from "@/modules/voiceTutor/settle";
import {
  INITIAL_ITEM_FLOW,
  LADDER_COPY,
  SUPPORTED_TRIES,
  advanceQueue,
  clearReview,
  createLessonQueue,
  isInReviewBlock,
  REVIEW_BLOCK_COPY,
  currentEntry,
  isLessonDone,
  markForReview,
  queueProgress,
  reduceItemFlow,
  requeueCurrent,
  buildLesson,
  dueReviews,
  nextLessonStart,
  LESSON_MIN_ITEMS,
  type ItemFlowState,
  type LessonQueue,
} from "@/modules/lessonFlow";
import { LETTER_SAY_AS } from "@/modules/reading/letterTries";
import { heardSignalsFrom } from "@/modules/voiceTutor/heardCheck";
import { scorerVerdict } from "@/modules/voiceTutor/voiceTelemetry";
import {
  closeTryText,
  confusionHintFor,
  pendingFamily,
  type PendingCloseTry,
} from "@/modules/reading/letterTries";
import { sttPromptFor } from "@/modules/voiceTutor/sttHint";
import { activeSttConfig, sttRequestFacts, type SttConfig } from "@/modules/voiceTutor/sttConfig";
import {
  LISTEN_ISSUE_COPY,
  PRACTICE_COPY,
  listenIssueFor,
  listenIssueForTranscription,
  quietAware,
  practiceChoices,
  type ListenIssue,
} from "@/modules/voiceTutor/listenIssue";
import { transcribeReadingAttempt } from "@/lib/readingSpeech.functions";
import { DiscriminationCard } from "@/modules/reading/components/DiscriminationCard";
import { eduStateForPhase } from "@/modules/eduTutor";
import {
  ReadingTeacherEventMapper,
  useTeacherDialogue,
  type TeacherEvent,
} from "@/modules/edu/dialogue";
import { useEduPersonalization } from "@/modules/edu/personalization";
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
    // Preload Edu's intro pose only. The background is chosen per learner
    // (modules/sceneBackground) once the child id is known, so it can't be
    // named here; its <img> loads eagerly at high priority instead. Every
    // other pose is warmed in idle time by ListenAndRepeatGame.
    links: [{ rel: "preload", as: "image", href: "/edu/greeting.jpeg" }],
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

type ReadingBanner = null | { kind: "celebrate" | "together"; text?: string };

/** A lesson is a queue of new items in curriculum order, then a short
 *  labelled review block (lessonFlow/buildLesson: LESSON_NEW_ITEMS,
 *  REVIEW_BLOCK_MAX); the lesson-complete moment comes when the whole queue
 *  is done. Review is never mixed in between the new items. */
/** Never strand the learner on "listen" if playback's end event never fires
 *  (a known speechSynthesis quirk): move on to their turn regardless. */
const LISTEN_MAX_MS = 6000;

/** How the item is said, for the hint and the demonstration lines. */
function sayAsFor(item: ReadingItem): string {
  if (item.type === "letter") return LETTER_SAY_AS[item.label.toUpperCase()] ?? item.label;
  return item.label;
}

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

function readingAttemptContext(item: ReadingItem) {
  return {
    activityType: item.activityType,
    activityId: item.id,
    learningLevel: item.level,
  } as const;
}

/** The Whisper prompt for a Reading item under a configuration: its fixed
 *  letter prompt, or the hint naming how the item should be said. */
function readingSttHint(config: SttConfig, item: ReadingItem): string | undefined {
  return sttPromptFor(config, item.type, item.spokenText ?? item.label);
}

function defaultExit() {
  if (typeof window !== "undefined") window.history.back();
}


/** A3: the recorder's raw peak, only when the analyser measured it. */
function measuredPeak(clip: { signalPeakRms: number; signalAnalysis: string }): number | null {
  return clip.signalAnalysis === "detected" ? clip.signalPeakRms : null;
}

export function ReadingPage({ onExit = defaultExit }: { onExit?: () => void }) {
  const items = useMemo(() => getReadingItems(), []);
  const adaptiveCandidates = useMemo(() => readingCandidates(items), [items]);
  const adaptivePrerequisites = useMemo(() => buildReadingPrerequisites(items), [items]);
  const transcribe = useServerFn(transcribeReadingAttempt);
  const voice = useVoiceTutor();
  const teacher = useTeacherDialogue();
  // Resolved once for the whole lesson and shared by every state below, so
  // loading → lesson → discrimination never changes the background.
  const scene = useSceneWithBackground(READING_ROOM, "reading");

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
  // Today's lesson (a queue of items) and where the current item is on the
  // try ladder: hint, demonstration, "we'll come back to it later". The
  // learner only moves on after a success or "Skip for now" (lessonFlow).
  const [queue, setQueue] = useState<LessonQueue | null>(null);
  const [flow, setFlow] = useState<ItemFlowState>(INITIAL_ITEM_FLOW);
  // Whether Listen has been played at least once for the current item —
  // the one genuinely new piece of state this round adds (nothing existing
  // already tracked "has the learner heard this yet"). Drives the
  // idle -> ready-to-speak transition below.
  const [hasListened, setHasListened] = useState(false);
  // Why the last spoken attempt could not be scored (shown on the
  // technical-failure screen), and tap practice when it is open.
  const [listenIssue, setListenIssue] = useState<ListenIssue | null>(null);
  // T4 / T5: a coaching line shown instead of the generic one ("Very close!
  // Say the whole letter: gee", or a hint for a known confusion). Cleared by
  // the next attempt and by a new item.
  const [coachText, setCoachText] = useState<string | null>(null);
  // T4: the close try waiting for its second attempt (same item only).
  const closeTryRef = useRef<PendingCloseTry | null>(null);
  const [practice, setPractice] = useState<{
    choices: string[];
    done: boolean;
    message: string | null;
  } | null>(null);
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
  const teacherEventsRef = useRef(new ReadingTeacherEventMapper());
  const lessonGreetingSentRef = useRef(false);
  const previousActivityTypeRef = useRef<ReadingItem["type"] | null>(null);
  const completedAnnouncementRef = useRef(0);
  // Read by the handlers, written each render from the derived `phase` -- the
  // action table (learnerScene/actionTable) is the one place that says which
  // handler may run in which phase, for the buttons and the handlers alike.
  const phaseRef = useRef<LearnerPhase>("intro");
  const actionContextRef = useRef<ActionContext>({
    micSupported: true,
    offerPractice: false,
    micBusy: false,
  });
  const isAllowed = useCallback(
    (handler: ControlHandler) =>
      isHandlerAllowed(phaseRef.current, actionContextRef.current, handler),
    [],
  );
  // Changes whenever the item is left or Edu's demonstration is interrupted:
  // the demonstration stops talking, and a celebration's delayed advance never
  // fires for an item that was already left (Continue pressed during the wait
  // used to advance twice, skipping an item).
  const itemSeqRef = useRef(0);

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
    const startId = restored
      ? restored.candidate.kind === "discrimination"
        ? restored.fallback.activityId
        : restored.candidate.activityId
      : null;
    setQueue(
      startId
        ? createLessonQueue(
            buildLesson({
              orderedIds: items.map((i) => i.id),
              startId,
              completed: new Set(restored?.completedIds ?? []),
              dueReviews: dueReviews("reading"),
            }),
          )
        : null,
    );
    setFlow(INITIAL_ITEM_FLOW);
    setAttempts(0);
    setCoachText(null);
    closeTryRef.current = null;
    setBanner(null);
    setHasListened(false);
    setPromptPlaying(false);
    setTechnicalFailureStreak(0);
    setListenIssue(null);
    setPractice(null);
    nextCandidateRef.current = null;
    teacherEventsRef.current = new ReadingTeacherEventMapper();
    lessonGreetingSentRef.current = false;
    previousActivityTypeRef.current = null;
    completedAnnouncementRef.current = 0;
    teacher.controller.cancel();
  }, [restored, teacher.controller, items]);

  useEffect(
    () => () => {
      requestVersionRef.current++;
      itemSeqRef.current++;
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
    if (!currentItem || !lessonGreetingSentRef.current) return;
    const previousType = previousActivityTypeRef.current;
    if (previousType && previousType !== currentItem.type) {
      void teacher.controller.handle({ type: "skill_transition", context: currentItem.type });
    }
    previousActivityTypeRef.current = currentItem.type;
  }, [currentItem, teacher.controller]);

  useEffect(() => {
    if (voice.state === "listening") teacher.controller.setInputBehavior("listening");
    else if (voice.state === "processing") teacher.controller.setInputBehavior("thinking");
    else teacher.controller.setInputBehavior("idle");
  }, [teacher.controller, voice.state]);

  useEffect(() => {
    if (!activeDiscriminationId) return;
    discriminationStartedAtRef.current = Date.now();
    if (lessonGreetingSentRef.current) {
      void teacher.controller.handle({ type: "activity_started", context: "discrimination" });
    }
  }, [activeDiscriminationId, teacher.controller]);

  // Leaves the current item for the queue's next one. Called only after a
  // success (`advance`) or "Skip for now" (`handleSkip`).
  const moveTo = useCallback(
    (next: LessonQueue) => {
      setQueue(next);
      const entry = currentEntry(next);
      if (entry) setCurrentId(entry.itemId);
    },
    [],
  );

  const resetItemState = useCallback(() => {
    itemSeqRef.current++;
    setFlow(INITIAL_ITEM_FLOW);
    setAttempts(0);
    setCoachText(null);
    closeTryRef.current = null;
    setBanner(null);
    setBusy(false);
    setHasListened(false);
    setPromptPlaying(false);
    setTechnicalFailureStreak(0);
    setListenIssue(null);
    setPractice(null);
  }, []);

  // After a success only (celebration, a correct tap, a discrimination).
  const advance = useCallback(() => {
    if (!currentItem) return;
    teacher.controller.cancel();
    if (!activeDiscriminationId) {
      readingProgress.markCompleted(currentItem.id, currentItem.type);
      clearReview("reading", currentItem.id);
      setCompletedIds((prev) => {
        if (prev.has(currentItem.id)) return prev;
        const next = new Set(prev);
        next.add(currentItem.id);
        return next;
      });
      setSessionLog((log) => [...log, { label: currentItem.label, type: currentItem.type }]);
    }
    const selected = nextCandidateRef.current;
    nextCandidateRef.current = null;
    resetItemState();
    setDiscriminationMessage(null);
    if (selected?.kind === "discrimination") {
      setActiveDiscriminationId(selected.activityId);
      setDiscriminationAttempt((count) => (activeDiscriminationId ? count + 1 : 0));
      return;
    }
    setActiveDiscriminationId(null);
    setDiscriminationAttempt(0);
    // A discrimination sits between queue entries: return to the current one.
    if (activeDiscriminationId || !queue) return;
    moveTo(advanceQueue(queue));
  }, [activeDiscriminationId, currentItem, teacher.controller, queue, moveTo, resetItemState]);

  // Records an attempt in the background. The screen never waits on it for
  // longer than PERSIST_WAIT_MS: a slow or stuck network must not leave the
  // child on "Checking…" with no way to try again.
  const recordAttempt = useCallback(
    (attempt: LearningAttemptDraft): Promise<void> => {
      if (!currentItem) return Promise.resolve();
      return Promise.resolve(
        adaptiveService.recordAndSelect({
          attempt,
          selectionMode: "SEQUENTIAL",
          candidates: sessionCandidates,
          prerequisites: adaptivePrerequisites,
          currentActivityId: currentItem.id,
        }),
      ).then(
        () => undefined,
        (error: unknown) => {
          if (import.meta.env.DEV) console.warn("[adaptive-reading-failure]", error);
        },
      );
    },
    [adaptivePrerequisites, currentItem, sessionCandidates],
  );

  const prepareAdaptiveNext = useCallback(
    async (attempt: LearningAttemptDraft) => {
      if (!currentItem) return;
      const fallback = getNextReadingItem(currentItem.id);
      // Navigation remains sequential; AE selection is advisory here. Set
      // before the (bounded) wait so a late save can never overwrite it.
      nextCandidateRef.current =
        adaptiveCandidates.find(
          (candidate) => candidate.activityId === (fallback?.id ?? currentItem.id),
        ) ?? null;
      await settleWithin(recordAttempt(attempt), PERSIST_WAIT_MS);
    },
    [adaptiveCandidates, currentItem, recordAttempt],
  );

  // The one way back to "try again": every result that leaves the item
  // unfinished (not heard, too quiet, close, wrong, a technical error, a
  // provider timeout) calls this, so the microphone is always re-armed the
  // same way. Nothing here waits on the network or on audio.
  const readyForNextTry = useCallback(
    ({ issue = null, coach = null }: { issue?: ListenIssue | null; coach?: string | null }) => {
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
      setBanner(issue ? { kind: "together", text: LISTEN_ISSUE_COPY[issue].bubble } : null);
      setListenIssue(issue);
      setCoachText(coach);
      setPromptPlaying(false);
      setBusy(false);
    },
    [],
  );

  const celebrateAndAdvance = useCallback(
    async (attempt: LearningAttemptDraft, teacherEvent: TeacherEvent) => {
      setBanner({ kind: "celebrate" });
      setBusy(true);
      setFlow((f) => reduceItemFlow(f, { type: "result", result: "success" }).state);
      void teacher.controller.handle(teacherEvent);
      const token = itemSeqRef.current;
      await prepareAdaptiveNext(attempt);
      if (token !== itemSeqRef.current) return; // Continue was already pressed
      advanceTimerRef.current = window.setTimeout(advance, 1600);
    },
    [advance, prepareAdaptiveNext, teacher.controller],
  );

  // Wrong try 2: Edu shows how it's said, then the child repeats it. Bounded,
  // and stopped as soon as the learner moves on.
  const demonstrate = useCallback(async (teacherEvent: TeacherEvent) => {
    if (!currentItem) return;
    const token = ++itemSeqRef.current;
    setBanner(null);
    setCoachText(null);
    setBusy(false);
    setHasListened(true);
    setPromptPlaying(true);
    // "Listen to me first." (the second wrong try's line), then the item.
    await settleWithin(teacher.controller.handle(teacherEvent), PLAYBACK_MAX_MS);
    if (token !== itemSeqRef.current) return;
    await settleWithin(voice.speakClip(currentItem.id), PLAYBACK_MAX_MS);
    if (token !== itemSeqRef.current) return;
    readyForNextTry({ coach: LADDER_COPY.repeat(sayAsFor(currentItem)) });
  }, [currentItem, readyForNextTry, teacher.controller, voice]);

  // The try ladder after a wrong answer (lessonFlow/itemFlow): a hint, then a
  // demonstration, then "we'll come back to it later" with Skip for now. It
  // never moves on by itself.
  const afterWrongTry = useCallback(
    (attempt: LearningAttemptDraft, hint: string | null) => {
      if (!currentItem) return;
      const { state: next } = reduceItemFlow(flow, { type: "result", result: "wrong" });
      setFlow(next);
      const errorEvent = teacherEventsRef.current.genuineError(next.wrongTries, currentItem.type);
      if (next.step === "hint") {
        // The targeted hint (T5) when one fits; otherwise the screen's own
        // "Good try! Listen, then say it again." is the hint.
        readyForNextTry({ coach: hint });
        void teacher.controller.handle(errorEvent);
      } else if (next.step === "demonstrate") {
        void demonstrate(errorEvent);
      } else {
        markForReview("reading", currentItem.id);
        readyForNextTry({ coach: LADDER_COPY.later });
        void teacher.controller.handle({ type: "come_back_later", context: currentItem.type });
      }
      void recordAttempt(attempt);
    },
    [currentItem, demonstrate, flow, readyForNextTry, recordAttempt, teacher.controller],
  );

  const reportTechnicalFailure = useCallback(
    async (attempt: LearningAttemptDraft, issue: ListenIssue) => {
      nextCandidateRef.current = null;
      // Each problem has its own short line and its own Edu line: a blocked
      // microphone, not hearing the child, or our side failing. None of them
      // is ever framed as the child's mistake.
      const copy = LISTEN_ISSUE_COPY[issue];
      readyForNextTry({ issue });
      setTechnicalFailureStreak((n) => n + 1);
      void recordAttempt(attempt);
      void teacher.controller.handle({
        ...teacherEventsRef.current.technicalRetry(currentItem?.type),
        spokenText: copy.spoken ?? undefined,
      });
    },
    [readyForNextTry, recordAttempt, teacher.controller, currentItem],
  );

  const handleListen = useCallback(async () => {
    if (!currentItem || !isAllowed("onListen")) return;
    itemSeqRef.current++; // a replay ends any demonstration in progress
    teacher.controller.cancel("pointing");
    setHasListened(true);
    setPromptPlaying(true);
    // Pre-generated ElevenLabs clip when it exists; speakClip() itself
    // falls back to speechSynthesis (via the manifest's `text`) when the
    // MP3 hasn't been generated yet -- see modules/audio/player.ts. It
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
      teacher.controller.cancel();
      setPromptPlaying(false);
    }
  }, [currentItem, isAllowed, voice, teacher.controller]);

  const handleYourTurn = useCallback(async () => {
    if (!currentItem || !isAllowed("onAttempt")) return;
    teacher.controller.cancel("listening");
    const startedAtMs = Date.now();
    const requestVersion = requestVersionRef.current;
    // A new attempt leaves the "couldn't hear you" screen behind. Keeping its
    // banner while busy made the phase read "remediation" during the retry
    // recording, which drew a live Continue that skipped the item unscored.
    setBanner(null);
    setListenIssue(null);
    setCoachText(null);
    setBusy(true);
    // T4: a close try counts only for the very next attempt on this item.
    const previousCloseFamily = pendingFamily(closeTryRef.current, currentItem.id);
    closeTryRef.current = null;
    const clip = await voice.record();
    if (requestVersion !== requestVersionRef.current) return;
    if (!clip) {
      const failedCapture = voice.lastCapture();
      reportVoiceAttempt({
        itemId: currentItem.id,
        expectedAnswer: currentItem.label,
        attemptNumber: attempts + 1,
        capture: failedCapture,
      });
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
        failedCapture?.failure ? listenIssueFor(failedCapture.failure) : "not_heard",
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
      teacher.controller.setInputBehavior("thinking");
      const transcribeStartedAtMs = Date.now();
      // Built from THIS attempt's item, sent with this request only.
      // The active configuration (voiceTutor/sttConfig) decides the model and
      // whether a hint is sent; by default it is not (Whisper echoed it back).
      const sttConfig = activeSttConfig();
      const hint = readingSttHint(sttConfig, currentItem);
      const transcription = await voice.transcribe(clip, (input) =>
        transcribe({
          data: {
            ...input,
            hint,
            model: sttConfig.model,
            ...sttRequestFacts(currentItem.type, clip.signalPeakRms),
          },
        }),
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
      const capture = voice.lastCapture();
      const evaluated = evaluateSpeech(
        currentItem,
        transcript,
        heardSignalsFrom({
          clip,
          capture,
          diagnostics: transcription.diagnostics,
          speechMs: clip.speechMs,
        }),
        {
          hint,
          acceptYouForU: sttConfig.acceptYouForU,
          acceptRepeats: sttConfig.acceptRepeats,
          // The server's switches, sent with the result.
          experimentalAliases: transcription.diagnostics?.experimentalAliases === true,
          sameLetterRepeats: transcription.diagnostics?.sameLetterRepeats === true,
          lenientVowelRetry: transcription.diagnostics?.lenientVowelRetry === true,
          accentAliases: transcription.diagnostics?.accentAliases === true,
          previousCloseFamily,
        },
      );
      // T5: a known confusion (F heard as "ess", P as "bee", U as "cue") stays
      // wrong but gets a targeted on-screen hint instead of the generic line.
      const confusionHint =
        evaluated.kind === "incorrect" &&
        currentItem.type === "letter" &&
        transcription.diagnostics?.confusionHints === true
          ? confusionHintFor(currentItem.label, transcript)
          : null;
      reportVoiceAttempt({
        itemId: currentItem.id,
        expectedAnswer: currentItem.label,
        attemptNumber: attempts + 1,
        capture,
        transcription,
        roundTripMs: completedAtMs - transcribeStartedAtMs,
        hintShown: confusionHint ? `${confusionHint.expected}_as_${confusionHint.heardAs}` : null,
        accentAlias: "accentAlias" in evaluated ? (evaluated.accentAlias ?? null) : null,
        matched: evaluated.kind === "success",
        notHeard:
          evaluated.kind === "not_heard"
            ? {
                filler: evaluated.filler,
                weakSignals: evaluated.weakSignals,
                reason: evaluated.reason,
              }
            : null,
        normalizedTranscript: transcript ? normalizeTranscript(transcript) : null,
        experimentalAlias: "experimentalAlias" in evaluated ? evaluated.experimentalAlias : null,
        scorer: scorerVerdict(evaluated, transcription.errorCategory),
        leniency:
          "acceptedLenient" in evaluated && evaluated.acceptedLenient
            ? { acceptedLenient: true, leniencyReason: evaluated.leniencyReason }
            : null,
      });
      if (evaluated.kind === "close") {
        // T4: a bare vowel for a family letter ("ee" for G). Not a wrong
        // attempt and no remediation: show how to say the whole letter and
        // let the child try again. The next try alone may be accepted leniently.
        closeTryRef.current = { itemId: currentItem.id, family: evaluated.vowelFamily };
        setTechnicalFailureStreak(0);
        readyForNextTry({ coach: closeTryText(currentItem.label) });
        return;
      }
      if (evaluated.kind === "not_heard") {
        // An invented filler on a weak recording: "I didn't hear you", never a
        // wrong answer, and it does not use up one of the child's tries.
        await reportTechnicalFailure(
          createReadingAttempt({
            skillId: currentItem.skillId,
            ...readingAttemptContext(currentItem),
            expectedText: currentItem.spokenText ?? currentItem.label,
            transcript: evaluated.transcript,
            matchType: "no_match",
            attemptNumber: attempts + 1,
            startedAt: new Date(startedAtMs).toISOString(),
            completedAt: new Date(completedAtMs).toISOString(),
            responseTimeMs: completedAtMs - startedAtMs,
            technicalFailureReason: "not_heard",
          }),
          quietAware("not_heard", measuredPeak(clip)),
        );
        return;
      }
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
            technicalFailureReason:
              transcription.errorCategory === "no_speech_guard" ? "not_heard" : "transcription",
          }),
          transcription.errorCategory
            ? quietAware(listenIssueForTranscription(transcription.errorCategory), measuredPeak(clip))
            : quietAware("not_heard", measuredPeak(clip)),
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
          teacherEventsRef.current.success(currentItem.type),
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

      if (!transcript) {
        // Nothing was heard after all: never a wrong try.
        await reportTechnicalFailure(
          createReadingAttempt({
            skillId: currentItem.skillId,
            ...readingAttemptContext(currentItem),
            expectedText: currentItem.spokenText ?? currentItem.label,
            transcript: null,
            matchType: "no_match",
            attemptNumber,
            startedAt: new Date(startedAtMs).toISOString(),
            completedAt: new Date(completedAtMs).toISOString(),
            responseTimeMs: completedAtMs - startedAtMs,
            technicalFailureReason: "transcription",
          }),
          "technical",
        );
        return;
      }
      afterWrongTry(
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
          // The third supported try: recorded as the old "say it together"
          // fallback was, so mastery reads it the same way.
          finalFallback: flow.wrongTries + 1 >= SUPPORTED_TRIES,
          confusedWithSkillId,
        }),
        confusionHint?.text ?? null,
      );
    } catch (error) {
      debugReadingSpeech("stt-failed", {
        technicalErrorCategory:
          error instanceof Error && error.message === "Speech timeout"
            ? "client_timeout"
            : "request_failed",
      });
      reportVoiceAttempt({
        itemId: currentItem.id,
        expectedAnswer: currentItem.label,
        attemptNumber: attempts + 1,
        capture: voice.lastCapture(),
        thrown: error,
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
        "technical",
      );
    }
  }, [
    currentItem,
    busy,
    voice,
    attempts,
    transcribe,
    celebrateAndAdvance,
    afterWrongTry,
    flow,
    reportTechnicalFailure,
    items,
    teacher.controller,
  ]);

  // Tap practice: offered after repeated problems hearing the child, at once
  // when the microphone is blocked, or as the way through with no microphone.
  // It is practice, never a spoken pass: the attempt is recorded as unmeasured
  // (provider "manual"), exactly what the old "continue without speech check"
  // recorded, so it has no effect on mastery.
  const handlePractice = useCallback(() => {
    if (!currentItem || !isAllowed("onPractice")) return;
    teacher.controller.cancel("pointing");
    const family = currentItem.id.split("-")[0];
    const pool = items
      .filter((i) => i.type === currentItem.type && i.id.split("-")[0] === family)
      .map((i) => i.label);
    setBanner(null);
    setPractice({ choices: practiceChoices(currentItem.label, pool), done: false, message: null });
  }, [currentItem, isAllowed, items, teacher.controller]);

  const handlePracticeChoice = useCallback(
    async (choice: string) => {
      if (!currentItem || !practice || !isAllowed("onChoose")) return;
      if (choice !== currentItem.label) {
        setPractice({ ...practice, message: PRACTICE_COPY.wrongChoice });
        return;
      }
      setPractice({ ...practice, done: true, message: PRACTICE_COPY.done });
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
      advanceTimerRef.current = window.setTimeout(advance, 1500);
    },
    [currentItem, practice, isAllowed, prepareAdaptiveNext, advance],
  );

  // Fast-forwards the already-scheduled advance for the "correct" and
  // "remediation" states — the attempt itself was already recorded when
  // celebrateAndAdvance/sayItTogetherAndAdvance ran; this just lets the
  // learner skip the rest of the timed wait instead of the screen doing
  // nothing until it elapses. Only reachable from those two states' own
  // Continue button (see ReadingActionArea).
  const handleContinueNow = useCallback(() => {
    if (!isAllowed("onContinue")) return;
    if (advanceTimerRef.current) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    cancelSpeech();
    advance();
  }, [advance, isAllowed]);

  // "Skip for now": only after the third supported try. The item goes back
  // near the end of this lesson and is due for review tomorrow; it is never
  // marked as learned.
  const handleSkip = useCallback(() => {
    if (!currentItem || !queue || !isAllowed("onSkip")) return;
    if (reduceItemFlow(flow, { type: "skip" }).effect !== "requeue") return;
    teacher.controller.cancel();
    if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    markForReview("reading", currentItem.id);
    resetItemState();
    moveTo(requeueCurrent(queue));
  }, [currentItem, queue, isAllowed, flow, teacher.controller, resetItemState, moveTo]);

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
          : "Let's look again!",
      );
      if (choice === activeDiscrimination.correctChoice) {
        void teacher.controller.handle(teacherEventsRef.current.success("discrimination"));
      } else {
        void teacher.controller.handle(
          teacherEventsRef.current.genuineError(discriminationAttempt + 1, "discrimination"),
        );
        // A wrong choice is never moved past: record it and choose again.
        setDiscriminationAttempt((n) => n + 1);
        void adaptiveService
          .recordAndSelect({
            attempt: draft,
            selectionMode: "SEQUENTIAL",
            candidates: sessionCandidates,
            prerequisites: adaptivePrerequisites,
            progressionSkillId: currentItem.skillId,
            currentActivityId: activeDiscrimination.id,
          })
          .catch(() => {});
        setBusy(false);
        return;
      }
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
      teacher.controller,
    ],
  );

  // The lesson is the queue: complete once every entry is learned or skipped.
  const finishedThisSession = sessionLog.length;
  const lessonComplete = queue !== null && isLessonDone(queue);
  const [lessonsCompleted, setLessonsCompleted] = useState(0);
  const handleLessonContinue = useCallback(() => {
    if (!isAllowed("onContinue") || !queue) return;
    teacher.controller.cancel();
    // The next lesson starts after the furthest new item this one reached.
    const ids = items.map((i) => i.id);
    const startId = nextLessonStart(ids, queue.entries, completedIds);
    setLessonsCompleted((n) => n + 1);
    resetItemState();
    moveTo(
      createLessonQueue(
        buildLesson({
          orderedIds: ids,
          startId,
          completed: completedIds,
          dueReviews: dueReviews("reading"),
        }),
      ),
    );
  }, [queue, items, completedIds, teacher.controller, isAllowed, resetItemState, moveTo]);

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
    if (practice) return "practice";
    if (banner?.kind === "celebrate") return "correct";
    if (banner?.kind === "together") return busy ? "remediation" : "technical-failure";
    if (voice.state === "listening") return "listening";
    if (voice.state === "processing" || busy) return "processing";
    if (promptPlaying) return "listen";
    if (flow.step === "come_back_later") return "later";
    if (attempts > 0) return "incorrect";
    if (hasListened) return "ready";
    return "intro";
  }, [lessonComplete, practice, banner, busy, voice.state, promptPlaying, attempts, hasListened, flow.step]);

  // What the action table needs besides the phase. `micBusy` is separate from
  // the phase on purpose: replay and Continue stay inert while the mic is in
  // use, whatever the phase reads.
  const offerPractice =
    technicalFailureStreak >= 2 || !voice.supported || listenIssue === "mic_blocked";
  const micBusy = voice.recording || voice.state === "listening" || voice.state === "processing";
  phaseRef.current = phase;
  actionContextRef.current = {
    micSupported: voice.supported,
    offerPractice,
    micBusy,
    listenIssue,
    practiceChoices: practice?.choices,
    practiceDone: practice?.done,
  };

  // Edu's name moments. `greet` / `celebrate` return the personalized sentence
  // (or null) and the same text feeds the bubble; it is passed to the teacher
  // controller as `spokenText` so the learner hears their name too. A
  // session-level guard keeps each moment to once, so item changes and
  // re-renders can't repeat them.
  const personalization = useEduPersonalization({
    progressReady: Boolean(restored),
    introActive: phase === "intro",
    completeActive: phase === "complete",
  });
  const { settled: personalSettled, greet, celebrate } = personalization;
  useEffect(() => {
    if (!currentItem || !personalSettled || lessonGreetingSentRef.current) return;
    lessonGreetingSentRef.current = true;
    previousActivityTypeRef.current = currentItem.type;
    void teacher.controller.handle({
      type: "lesson_started",
      context: currentItem.type,
      spokenText: greet(currentItem.type) ?? undefined,
      // G4: "Welcome back," + the name aloud, then the recorded line.
      ...(personalization.greetingVoice?.() ?? {}),
    });
  }, [currentItem, personalSettled, greet, teacher.controller]);
  useEffect(() => {
    if (!lessonComplete || completedAnnouncementRef.current === lessonsCompleted + 1) return;
    completedAnnouncementRef.current = lessonsCompleted + 1;
    const type = (lessonsCompleted + 1) % 2 === 0 ? "milestone" : "lesson_completed";
    void teacher.controller.handle({
      type,
      context: currentItem?.type,
      spokenText: celebrate() ?? undefined,
    });
  }, [currentItem?.type, lessonsCompleted, lessonComplete, teacher.controller, celebrate]);

  // Short effects that reinforce a moment. Only on a phase *transition*
  // (never on mount or re-render), so every sound follows something the
  // learner just did. Skipped silently when effects are off or unsupplied.
  const previousPhaseRef = useRef<LearnerPhase | null>(null);
  useEffect(() => {
    const effect = effectForPhase(previousPhaseRef.current, phase);
    previousPhaseRef.current = phase;
    if (effect) voice.playEffect(effect);
  }, [phase, voice]);

  const lessonProgress = queue ? queueProgress(queue) : { completed: 0, total: LESSON_MIN_ITEMS };
  const eduBehavior =
    teacher.snapshot.behavior === "idle" ? eduStateForPhase(phase) : teacher.snapshot.behavior;

  if (!restored || !currentItem) {
    return (
      <LearnerScene
        scene={scene}
        label="Reading practice"
        hud={<MinimalHUD progress={{ completed: 0, total: LESSON_MIN_ITEMS }} onBack={onExit} />}
        feedback={<FeedbackLayer message="Getting the reading room ready…" />}
        character={<EduCharacter eduState="idle" />}
      />
    );
  }

  if (activeDiscrimination) {
    return (
      <LearnerScene
        scene={scene}
        label="Reading practice"
        hud={<MinimalHUD progress={lessonProgress} onBack={onExit} />}
        feedback={<FeedbackLayer message={discriminationMessage ?? "Look closely!"} />}
        character={
          <EduCharacter
            eduState={
              teacher.snapshot.behavior === "idle"
                ? discriminationMessage
                  ? "celebrating"
                  : "pointing"
                : teacher.snapshot.behavior
            }
          />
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
  // In the review block the screen says so and Edu says so: earlier items are
  // never shown without telling the child.
  const inReviewBlock = queue ? isInReviewBlock(queue) : false;
  const isWordLike =
    currentItem.type === "word" || currentItem.type === "blend" || currentItem.type === "sentence";

  return (
    <ListenAndRepeatGame
      scene={scene}
      content={currentItem.label}
      expectedAnswer={currentItem.spokenText ?? currentItem.label}
      skillId={currentItem.skillId}
      audio={currentItem.id}
      illustration={isWordLike ? currentItem.label : undefined}
      mascotPrompt={
        inReviewBlock
          ? REVIEW_BLOCK_COPY.eduLine
          : isWordLike
            ? "Let's read this together!"
            : currentItem.prompt
      }
      reviewLabel={inReviewBlock ? REVIEW_BLOCK_COPY.label : null}
      phase={phase}
      feedbackText={practice ? practice.message : (banner?.text ?? coachText ?? null)}
      eduBehavior={eduBehavior}
      teacherDialogue={teacher.snapshot.currentDialogue}
      personal={personalization.personal}
      audioPlaying={promptPlaying}
      progress={lessonProgress}
      summary={{
        items: (queue?.succeeded ?? []).map((id) => items.find((i) => i.id === id)?.label ?? id),
        overall: `${summaryStageDone} of ${summaryStage.length} ${STAGE_NOUN[summaryStageType]} read so far`,
      }}
      micSupported={voice.supported}
      offerPractice={offerPractice}
      practiceChoices={practice?.choices}
      practiceDone={practice?.done}
      micBusy={micBusy}
      onListen={handleListen}
      onAttempt={handleYourTurn}
      onContinue={handleContinueNow}
      onComplete={handleLessonContinue}
      onPractice={handlePractice}
      onChoose={handlePracticeChoice}
      onSkip={handleSkip}
      onExit={onExit}
    />
  );
}
