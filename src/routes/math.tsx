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
// Falls through to browser speech exactly like Reading if a deployed file
// cannot be loaded. The current 0-20 number clips are already generated;
// this route never calls ElevenLabs at runtime.

import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getMathItems, getNextMathItem, type MathItem } from "@/modules/math";
import { mathProgress } from "@/modules/math/progress";
import { fetchMathProgress } from "@/modules/math/progressService";
import { useLiteracyLesson } from "@/modules/literacy";
import { evaluateMathSpeech } from "@/modules/math/speechEvidence";
import { matchMathTranscript, normalizeTranscript } from "@/modules/math/matching";
import { useVoiceTutor } from "@/modules/voiceTutor";
import { PERSIST_WAIT_MS, PLAYBACK_MAX_MS, settleWithin } from "@/modules/voiceTutor/settle";
import { transcribeReadingAttempt } from "@/lib/readingSpeech.functions";
import { MathLearnerScene } from "@/modules/math/components/MathLearnerScene";
import { isMathHandlerAllowed, type MathHandler } from "@/modules/math/actionTable";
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
  reduceItemFlow,
  requeueCurrent,
  buildLesson,
  dueReviews,
  nextLessonStart,
  type ItemFlowState,
  type LessonQueue,
} from "@/modules/lessonFlow";
import type { MathPresentationState } from "@/modules/math/presentation";
import {
  MathTeacherEventMapper,
  useTeacherDialogue,
  type TeacherEvent,
} from "@/modules/edu/dialogue";
import { useEduPersonalization } from "@/modules/edu/personalization";
import { reportVoiceAttempt } from "@/modules/reading/transcriptLog";
import { heardSignalsFrom } from "@/modules/voiceTutor/heardCheck";
import { scorerVerdict } from "@/modules/voiceTutor/voiceTelemetry";
import { sttHintFor } from "@/modules/voiceTutor/sttHint";
import { activeSttConfig, sttRequestFacts } from "@/modules/voiceTutor/sttConfig";
import {
  LISTEN_ISSUE_COPY,
  PRACTICE_COPY,
  listenIssueFor,
  listenIssueForTranscription,
  quietAware,
  practiceChoices,
  type ListenIssue,
} from "@/modules/voiceTutor/listenIssue";
import {
  EduCharacter,
  FeedbackLayer,
  LearnerScene,
  MATH_LAB,
  MinimalHUD,
} from "@/modules/learnerScene";
import { useSceneWithBackground } from "@/modules/sceneBackground";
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
  component: MathRoute,
});

function MathRoute() {
  const router = useRouter();
  const exit = useCallback(() => {
    if (router.history.canGoBack()) router.history.back();
    else void router.navigate({ to: "/dashboard" });
  }, [router]);
  return (
    <AuthGuard>
      <MathPage onExit={exit} />
    </AuthGuard>
  );
}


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


/** A3: the recorder's raw peak, only when the analyser measured it. */
function measuredPeak(clip: { signalPeakRms: number; signalAnalysis: string }): number | null {
  return clip.signalAnalysis === "detected" ? clip.signalPeakRms : null;
}

export function MathPage({ onExit = () => {} }: { onExit?: () => void }) {
  const items = useMemo(() => getMathItems(), []);
  const adaptiveCandidates = useMemo(() => mathCandidates(items), [items]);
  const transcribe = useServerFn(transcribeReadingAttempt);
  const voice = useVoiceTutor();
  const teacher = useTeacherDialogue();
  // Resolved once for the whole lesson; shared by the loading and lesson views.
  const scene = useSceneWithBackground(MATH_LAB, "math");

  const [currentId, setCurrentId] = useState<string | null>(null);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [presentationState, setPresentationState] = useState<MathPresentationState>("intro");
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  // Why the last spoken attempt could not be scored, how many times in a row,
  // and tap practice when it is open (see voiceTutor/listenIssue).
  const [listenIssue, setListenIssue] = useState<ListenIssue | null>(null);
  const [technicalFailures, setTechnicalFailures] = useState(0);
  const [practice, setPractice] = useState<{ choices: string[]; done: boolean } | null>(null);
  const advanceTimerRef = useRef<number | null>(null);
  // Today's queue and where the current item is on the try ladder (hint,
  // demonstration, "we'll come back to it later"); see lessonFlow.
  const [queue, setQueue] = useState<LessonQueue | null>(null);
  const [flow, setFlow] = useState<ItemFlowState>(INITIAL_ITEM_FLOW);
  // Changes whenever the item is left or Edu's demonstration is interrupted:
  // the demonstration stops, and a celebration's delayed advance never fires
  // for an item already left with Next.
  const itemSeqRef = useRef(0);
  const requestVersionRef = useRef(0);
  const nextCandidateRef = useRef<AdaptiveCandidate | null>(null);
  const teacherEventsRef = useRef(new MathTeacherEventMapper());
  const lessonGreetingSentRef = useRef(false);
  const seenActivityKindsRef = useRef(new Set<MathItem["kind"]>());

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
    setQueue(
      restored
        ? createLessonQueue(
            buildLesson({
              orderedIds: items.map((i) => i.id),
              startId: restored.candidate.activityId,
              completed: new Set(restored.completedIds),
              dueReviews: dueReviews("math"),
            }),
          )
        : null,
    );
    setFlow(INITIAL_ITEM_FLOW);
    setAttempts(0);
    setFeedback(null);
    setSelectedChoice(null);
    setListenIssue(null);
    setTechnicalFailures(0);
    setPractice(null);
    setPresentationState("intro");
    nextCandidateRef.current = null;
    teacherEventsRef.current = new MathTeacherEventMapper();
    lessonGreetingSentRef.current = false;
    seenActivityKindsRef.current = new Set();
    teacher.controller.cancel();
  }, [restored, teacher.controller, items]);

  useEffect(
    () => () => {
      requestVersionRef.current++;
      itemSeqRef.current++;
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
      teacher.controller.cancel();
    },
    [teacher.controller],
  );

  const currentItem = useMemo(
    () => (currentId ? (items.find((i) => i.id === currentId) ?? null) : null),
    [items, currentId],
  );

  const offerPractice = technicalFailures >= 2 || !voice.supported || listenIssue === "mic_blocked";
  // The action table (modules/math/actionTable) says which handler may run in
  // which state; MathLearnerScene draws its controls from the same table.
  const isAllowed = useCallback(
    (handler: MathHandler) =>
      currentItem
        ? isMathHandlerAllowed(
            presentationState,
            {
              busy,
              recording: voice.recording,
              voiceSupported: voice.supported,
              responseMode: currentItem.responseMode,
              offerPractice,
              practiceChoices: practice?.choices,
              practiceDone: practice?.done,
            },
            handler,
          )
        : false,
    [
      currentItem,
      presentationState,
      busy,
      voice.recording,
      voice.supported,
      offerPractice,
      practice,
    ],
  );

  // Edu's name moments. `greet` / `celebrate` return the personalized sentence
  // (or null); the same text feeds the bubble, and it is passed to the teacher
  // controller as `spokenText` so the learner hears their name too. A
  // session-level guard keeps each moment to once.
  const personalization = useEduPersonalization({
    progressReady: Boolean(restored),
    introActive: presentationState === "intro",
    completeActive: presentationState === "complete" || presentationState === "milestone",
  });
  const { settled: personalSettled, greet, celebrate } = personalization;

  useEffect(() => {
    if (!currentItem) return;
    if (!lessonGreetingSentRef.current) {
      if (!personalSettled) return;
      lessonGreetingSentRef.current = true;
      seenActivityKindsRef.current.add(currentItem.kind);
      void teacher.controller.handle({
        type: "lesson_started",
        context: "math",
        spokenText: greet("math") ?? undefined,
        ...(personalization.greetingVoice?.() ?? {}),
      });
      return;
    }
    if (!seenActivityKindsRef.current.has(currentItem.kind)) {
      seenActivityKindsRef.current.add(currentItem.kind);
      void teacher.controller.handle({ type: "activity_started", context: "math" });
    }
  }, [currentItem, personalSettled, greet, teacher.controller]);

  // Leaves the current item for the queue's next one: only after a success
  // (`advance`) or "Skip for now" (`handleSkip`). A finished queue starts the
  // next one from the item after the last.
  const moveOn = useCallback(
    (next: LessonQueue, fromId: string, completed: ReadonlySet<string>) => {
      itemSeqRef.current++;
      nextCandidateRef.current = null;
      setAttempts(0);
      setFlow(INITIAL_ITEM_FLOW);
      setFeedback(null);
      setSelectedChoice(null);
      setListenIssue(null);
      setTechnicalFailures(0);
      setPractice(null);
      setBusy(false);
      setPresentationState("question");
      if (isLessonDone(next)) {
        // A lesson of new numbers and spaced reviews (lessonFlow/buildLesson).
        const ids = items.map((i) => i.id);
        const fresh = createLessonQueue(
          buildLesson({
            orderedIds: ids,
            startId: nextLessonStart(ids, next.entries, completed),
            completed,
            dueReviews: dueReviews("math"),
          }),
        );
        setQueue(fresh);
        setCurrentId(currentEntry(fresh)?.itemId ?? fromId);
        return;
      }
      setQueue(next);
      setCurrentId(currentEntry(next)?.itemId ?? fromId);
    },
    [items],
  );

  // After a success only (spoken, tapped, or tap practice).
  const advance = useCallback(() => {
    if (!currentItem) return;
    teacher.controller.cancel();
    mathProgress.markCompleted(currentItem.id, currentItem.kind);
    clearReview("math", currentItem.id);
    setCompletedIds((prev) => {
      if (prev.has(currentItem.id)) return prev;
      const next = new Set(prev);
      next.add(currentItem.id);
      return next;
    });
    if (!queue) return;
    moveOn(advanceQueue(queue), currentItem.id, new Set([...completedIds, currentItem.id]));
  }, [currentItem, teacher.controller, queue, moveOn, completedIds]);

  // Records an attempt in the background. The screen never waits on it for
  // longer than PERSIST_WAIT_MS, so a slow network can't strand the child.
  const recordAttempt = useCallback(
    (attempt: LearningAttemptDraft): Promise<void> => {
      if (!currentItem) return Promise.resolve();
      return Promise.resolve(
        adaptiveService.recordAndSelect({
          attempt,
          selectionMode: "SEQUENTIAL",
          candidates: sessionCandidates,
          currentActivityId: currentItem.id,
        }),
      ).then(
        () => undefined,
        (error: unknown) => {
          if (import.meta.env.DEV) console.warn("[adaptive-math-failure]", error);
        },
      );
    },
    [currentItem, sessionCandidates],
  );

  const prepareAdaptiveNext = useCallback(
    async (attempt: LearningAttemptDraft) => {
      if (!currentItem) return;
      const fallback = getNextMathItem(currentItem.id);
      // Sequential either way; set before the bounded wait so a late save
      // can never overwrite it.
      nextCandidateRef.current =
        adaptiveCandidates.find(
          (candidate) => candidate.activityId === (fallback?.id ?? currentItem.id),
        ) ?? null;
      await settleWithin(recordAttempt(attempt), PERSIST_WAIT_MS);
    },
    [adaptiveCandidates, currentItem, recordAttempt],
  );

  // The one way back to "your turn": every result that leaves the item
  // unfinished (not heard, too quiet, wrong, a technical error, a provider
  // timeout) calls this, so the microphone is always re-armed the same way.
  const readyForNextTry = useCallback(
    ({ issue = null, feedback: line = null }: { issue?: ListenIssue | null; feedback?: string | null }) => {
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
      setFeedback(issue ? LISTEN_ISSUE_COPY[issue].bubble : line);
      setListenIssue(issue);
      setPresentationState(issue ? "recovery" : "retry");
      setBusy(false);
    },
    [],
  );

  const celebrateAndAdvance = useCallback(
    async (attempt: LearningAttemptDraft) => {
      const completedAfter = completedIds.has(currentItem?.id ?? "")
        ? completedIds.size
        : completedIds.size + 1;
      const remainingAfterThis = items.some(
        (item) => item.id !== currentItem?.id && !completedIds.has(item.id),
      );
      const mappedEvent = teacherEventsRef.current.success(completedAfter);
      const teacherEvent: TeacherEvent = remainingAfterThis
        ? mappedEvent
        : { type: "lesson_completed", context: "math" };
      setFeedback(CELEBRATIONS[Math.floor(Math.random() * CELEBRATIONS.length)]);
      setBusy(true);
      setPresentationState(
        remainingAfterThis
          ? mappedEvent.type === "milestone"
            ? "milestone"
            : "success"
          : "complete",
      );
      // The learner's name is used at the lesson's big moments only.
      const bigMoment = !remainingAfterThis || mappedEvent.type === "milestone";
      void teacher.controller.handle(
        bigMoment ? { ...teacherEvent, spokenText: celebrate() ?? undefined } : teacherEvent,
      );
      setFlow((f) => reduceItemFlow(f, { type: "result", result: "success" }).state);
      const token = itemSeqRef.current;
      await prepareAdaptiveNext(attempt);
      if (token !== itemSeqRef.current) return; // Next was already pressed
      advanceTimerRef.current = window.setTimeout(advance, 1600);
    },
    [
      advance,
      celebrate,
      completedIds,
      currentItem?.id,
      items,
      prepareAdaptiveNext,
      teacher.controller,
    ],
  );

  // Wrong try 2: Edu shows the answer, then the child says it. Bounded, and
  // stopped as soon as the learner moves on.
  const demonstrate = useCallback(async (teacherEvent: TeacherEvent) => {
    if (!currentItem) return;
    const token = ++itemSeqRef.current;
    const word = currentItem.spokenText ?? currentItem.label;
    setFeedback(LADDER_COPY.demonstrating);
    setPresentationState("help");
    setBusy(true);
    teacher.controller.cancel("helping");
    // "Listen to me first." (the second wrong try's line), then the number.
    await settleWithin(teacher.controller.handle(teacherEvent), PLAYBACK_MAX_MS);
    if (token !== itemSeqRef.current) return;
    await settleWithin(voice.speakClip(`math-number-${currentItem.label}`), PLAYBACK_MAX_MS);
    if (token !== itemSeqRef.current) return;
    readyForNextTry({ feedback: LADDER_COPY.repeat(word) });
  }, [currentItem, readyForNextTry, teacher.controller, voice]);

  // The try ladder after a wrong answer (lessonFlow/itemFlow): a hint, then a
  // demonstration, then "we'll come back to it later" with Skip for now. It
  // never moves on by itself.
  const afterWrongTry = useCallback(
    (attempt: LearningAttemptDraft) => {
      if (!currentItem) return;
      const { state: next } = reduceItemFlow(flow, { type: "result", result: "wrong" });
      setFlow(next);
      const errorEvent = teacherEventsRef.current.genuineError(next.wrongTries);
      if (next.step === "hint") {
        readyForNextTry({ feedback: LADDER_COPY.hint(currentItem.spokenText ?? currentItem.label) });
        void teacher.controller.handle(errorEvent);
      } else if (next.step === "demonstrate") {
        void demonstrate(errorEvent);
      } else {
        markForReview("math", currentItem.id);
        readyForNextTry({ feedback: LADDER_COPY.later });
        setPresentationState("later");
        void teacher.controller.handle({ type: "come_back_later", context: "math" });
      }
      void recordAttempt(attempt);
    },
    [currentItem, demonstrate, flow, readyForNextTry, recordAttempt, teacher.controller],
  );

  const reportTechnicalFailure = useCallback(
    async (attempt: LearningAttemptDraft, issue: ListenIssue) => {
      nextCandidateRef.current = null;
      // Its own short line and Edu line per problem; never the child's mistake.
      const copy = LISTEN_ISSUE_COPY[issue];
      readyForNextTry({ issue });
      setTechnicalFailures((n) => n + 1);
      void recordAttempt(attempt);
      void teacher.controller.handle({
        ...teacherEventsRef.current.technicalRetry(),
        spokenText: copy.spoken ?? undefined,
      });
    },
    [readyForNextTry, recordAttempt, teacher.controller],
  );

  const handleListen = useCallback(async () => {
    if (!currentItem || !isAllowed("onListen")) return;
    itemSeqRef.current++; // a replay ends any demonstration in progress
    teacher.controller.cancel("pointing");
    setPresentationState("instruction");
    setBusy(true);
    try {
      // Bounded: on some phones playback never reports its end, which used to
      // leave Listen and Your turn disabled for good.
      await settleWithin(voice.speakClip(`math-number-${currentItem.label}`), PLAYBACK_MAX_MS);
    } finally {
      setBusy(false);
      setPresentationState(flow.step === "come_back_later" ? "later" : "question");
    }
  }, [currentItem, isAllowed, teacher.controller, voice, flow.step]);

  const handleYourTurn = useCallback(async () => {
    if (!currentItem || !isAllowed("onYourTurn")) return;
    setListenIssue(null);
    const startedAtMs = Date.now();
    const requestVersion = requestVersionRef.current;
    setBusy(true);
    setFeedback(null);
    setPresentationState("listening");
    teacher.controller.setInputBehavior("listening");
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
        failedCapture?.failure ? listenIssueFor(failedCapture.failure) : "not_heard",
      );
      return;
    }

    try {
      setPresentationState("evaluating");
      teacher.controller.setInputBehavior("thinking");
      debugMathSpeech("capture-ready", { durationMs: clip.durationMs, blobSize: clip.blob.size });
      const transcribeStartedAtMs = Date.now();
      // Built from THIS attempt's item, sent with this request only.
      // The active configuration (voiceTutor/sttConfig) decides the model and
      // whether a hint is sent; by default it is not (Whisper echoed it back).
      const sttConfig = activeSttConfig();
      const hint = sttConfig.sendHint ? sttHintFor("math-number", currentItem.label) : undefined;
      const transcription = await voice.transcribe(clip, (input) =>
        transcribe({
          data: {
            ...input,
            hint,
            model: sttConfig.model,
            ...sttRequestFacts("number", clip.signalPeakRms),
          },
        }),
      );
      const { transcript } = transcription;
      debugMathSpeech("stt-response", {
        rawTranscript: transcript,
        normalizedTranscript: transcript ? normalizeTranscript(transcript) : null,
      });
      if (requestVersion !== requestVersionRef.current) return;
      const completedAtMs = Date.now();
      const capture = voice.lastCapture();
      const evaluated = evaluateMathSpeech(
        currentItem,
        transcript,
        heardSignalsFrom({
          clip,
          capture,
          diagnostics: transcription.diagnostics,
          speechMs: clip.speechMs,
        }),
        { hint, acceptYouForU: sttConfig.acceptYouForU, acceptRepeats: sttConfig.acceptRepeats },
      );
      reportVoiceAttempt({
        itemId: currentItem.id,
        expectedAnswer: currentItem.label,
        attemptNumber: attempts + 1,
        capture,
        transcription,
        roundTripMs: completedAtMs - transcribeStartedAtMs,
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
        scorer: scorerVerdict(evaluated, transcription.errorCategory),
      });
      if (evaluated.kind === "not_heard") {
        // An invented filler on a weak recording: "I didn't hear you", never a
        // wrong answer, and it does not use up one of the child's tries.
        await reportTechnicalFailure(
          createMathSpokenAttempt({
            skillId: currentItem.skillId,
            ...mathAttemptContext(currentItem),
            expectedAnswer: currentItem.label,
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
            technicalFailureReason:
              transcription.errorCategory === "no_speech_guard" ? "not_heard" : "transcription",
          }),
          transcription.errorCategory
            ? quietAware(listenIssueForTranscription(transcription.errorCategory), measuredPeak(clip))
            : quietAware("not_heard", measuredPeak(clip)),
        );
        return;
      }
      // A real transcript: the microphone and speech recognition work.
      setTechnicalFailures(0);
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

      if (!transcript) {
        // Nothing was heard after all: never a wrong try.
        await reportTechnicalFailure(
          createMathSpokenAttempt({
            skillId: currentItem.skillId,
            ...mathAttemptContext(currentItem),
            expectedAnswer: currentItem.label,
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
          finalFallback: flow.wrongTries + 1 >= SUPPORTED_TRIES,
          confusedWithSkillId,
        }),
      );
    } catch (error) {
      debugMathSpeech("stt-failed", {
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

  const handleTapChoice = useCallback(
    async (choice: string) => {
      if (!currentItem || !isAllowed("onChoose")) return;
      const startedAtMs = Date.now();
      teacher.controller.cancel("thinking");
      setBusy(true);
      setSelectedChoice(choice);
      setPresentationState("evaluating");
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

      setAttempts(attemptNumber);
      afterWrongTry(
        createMathTapAttempt({
          skillId: currentItem.skillId,
          ...mathAttemptContext(currentItem),
          selectedAnswer: choice,
          expectedAnswer: currentItem.label,
          attemptNumber,
          startedAt: new Date(startedAtMs).toISOString(),
          completedAt: new Date(completedAtMs).toISOString(),
          responseTimeMs: completedAtMs - startedAtMs,
          finalFallback: flow.wrongTries + 1 >= SUPPORTED_TRIES,
          confusedWithSkillId,
        }),
      );
    },
    [attempts, celebrateAndAdvance, currentItem, items, afterWrongTry, flow, teacher.controller],
  );

  // Tap practice for a spoken item: offered after repeated problems hearing
  // the child, at once when the microphone is blocked, or as the way through
  // with no microphone. Practice, never a spoken pass: recorded as unmeasured
  // (provider "manual"), as the old "continue without speech check" was.
  const handlePractice = useCallback(() => {
    if (!currentItem || !isAllowed("onPractice")) return;
    teacher.controller.cancel("pointing");
    const pool = [...new Set(items.map((i) => i.label))].sort((a, b) => Number(a) - Number(b));
    setFeedback(null);
    setPractice({ choices: practiceChoices(currentItem.label, pool), done: false });
    setPresentationState("practice");
  }, [currentItem, isAllowed, items, teacher.controller]);

  const handlePracticeChoose = useCallback(
    async (choice: string) => {
      if (!currentItem || !practice || !isAllowed("onPracticeChoose")) return;
      if (choice !== currentItem.label) {
        setFeedback(PRACTICE_COPY.wrongChoice);
        return;
      }
      setPractice({ ...practice, done: true });
      setFeedback(PRACTICE_COPY.done);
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
      advanceTimerRef.current = window.setTimeout(advance, 1500);
    },
    [currentItem, practice, isAllowed, prepareAdaptiveNext, advance],
  );

  // "Next" exists only after a success: it skips the celebration's wait,
  // never an unlearned item (see lessonFlow/itemFlow).
  const handleNext = useCallback(() => {
    if (!currentItem || !isAllowed("onNext")) return;
    if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = null;
    advance();
  }, [advance, currentItem, isAllowed]);

  // "Skip for now": only after the third supported try. The item goes back
  // near the end of this queue and is due for review tomorrow; it is never
  // marked as learned.
  const handleSkip = useCallback(() => {
    if (!currentItem || !queue || !isAllowed("onSkip")) return;
    if (reduceItemFlow(flow, { type: "skip" }).effect !== "requeue") return;
    teacher.controller.cancel();
    markForReview("math", currentItem.id);
    moveOn(requeueCurrent(queue), currentItem.id, completedIds);
  }, [currentItem, queue, isAllowed, flow, teacher.controller, moveOn, completedIds]);

  if (!restored || !currentItem) {
    return (
      <LearnerScene
        scene={scene}
        activity="math"
        label="Number practice"
        hud={<MinimalHUD progress={{ completed: 0, total: items.length }} onBack={onExit} />}
        feedback={<FeedbackLayer message="Preparing number practice…" />}
        character={<EduCharacter eduState="idle" />}
      />
    );
  }

  return (
    <MathLearnerScene
      scene={scene}
      item={currentItem}
      reviewLabel={queue && isInReviewBlock(queue) ? REVIEW_BLOCK_COPY.label : null}
      completed={completedIds.size}
      total={items.length}
      state={presentationState}
      feedback={feedback ?? (queue && isInReviewBlock(queue) ? REVIEW_BLOCK_COPY.eduLine : null)}
      selectedChoice={selectedChoice}
      busy={busy}
      recording={voice.recording}
      voiceSupported={voice.supported}
      eduBehavior={teacher.snapshot.behavior === "idle" ? undefined : teacher.snapshot.behavior}
      teacherDialogue={teacher.snapshot.currentDialogue}
      personal={personalization.personal}
      onListen={handleListen}
      onYourTurn={handleYourTurn}
      onPractice={handlePractice}
      onPracticeChoose={handlePracticeChoose}
      offerPractice={offerPractice}
      practiceChoices={practice?.choices}
      practiceDone={practice?.done}
      onChoose={handleTapChoice}
      onNext={handleNext}
      onSkip={handleSkip}
      onExit={onExit}
    />
  );
}
