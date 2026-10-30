// Writing Practice — trace letters and numbers with a finger or mouse. A
// new section alongside /reading, same audience and philosophy: forgiving,
// never blocking, no scores, no timers, no "wrong."
//
// Stroke checking is layered the same way /reading's speech check is: an
// attempt either clearly passes (celebrate, advance) or doesn't (try
// again, then advance regardless after two tries) — there is no failure
// state that stops the child, only gentle retries.

import { createFileRoute, useRouter } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import {
  EduCharacter,
  FeedbackLayer,
  LearnerScene,
  MinimalHUD,
  WRITING_STUDIO,
} from "@/modules/learnerScene";
import { useSceneWithBackground } from "@/modules/sceneBackground";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getWritingItems, type WritingItem } from "@/modules/writing";
import { writingProgress } from "@/modules/writing/progress";
import { fetchWritingProgress } from "@/modules/writing/progressService";
import { nextSequentialItem } from "@/modules/literacy/sequential";
import { useLiteracyLesson } from "@/modules/literacy";
import { recordWritingFailedAttempt } from "@/modules/writing/attemptLog";
import {
  SHOW_ME_DURATION_MS,
  type WritingCanvasAttempt,
  type WritingCanvasHandle,
} from "@/modules/writing/components/WritingCanvas";
import { WritingLearnerScene } from "@/modules/writing/components/WritingLearnerScene";
import type { WritingPresentationState } from "@/modules/writing/presentation";
import {
  useTeacherDialogue,
  WritingTeacherEventMapper,
  type TeacherEvent,
} from "@/modules/edu/dialogue";
import { useEduPersonalization } from "@/modules/edu/personalization";
import {
  adaptiveService,
  createWritingAttempt,
  writingCandidates,
  type LearningAttemptDraft,
} from "@/modules/adaptive";
import {
  INITIAL_ITEM_FLOW,
  SUPPORTED_TRIES,
  advanceQueue,
  canGoNext,
  canSkip,
  clearReview,
  createLessonQueue,
  currentEntry,
  isLessonDone,
  markForReview,
  reduceItemFlow,
  requeueCurrent,
  isInReviewBlock,
  REVIEW_BLOCK_COPY,
  sequentialLesson,
  type ItemFlowState,
  type LessonQueue,
} from "@/modules/lessonFlow";
import { PERSIST_WAIT_MS, settleWithin } from "@/modules/voiceTutor/settle";

/** After the first poor trace (lessonFlow: wrong try 1). */
const WRITING_HINT = "Here's a hint: start at the big dot and follow the line.";

export const Route = createFileRoute("/writing")({
  head: () => ({
    meta: [
      { title: "Writing Practice — Edurance" },
      {
        name: "description",
        content:
          "Trace letters and numbers with a finger or mouse — simple writing practice for early learners.",
      },
    ],
  }),
  component: WritingRoute,
});

function WritingRoute() {
  const router = useRouter();
  const exit = useCallback(() => {
    if (router.history.canGoBack()) router.history.back();
    else void router.navigate({ to: "/dashboard" });
  }, [router]);
  return (
    <AuthGuard>
      <WritingPage onExit={exit} />
    </AuthGuard>
  );
}

/** Items per queue: "Skip for now" puts an item back near the end of it. */
const WRITING_LESSON_LENGTH = 4;
const CELEBRATIONS = [
  "Great job! 🎉",
  "You wrote it! ⭐",
  "Wonderful! 🌟",
  "Nailed it! 🎈",
  "Nicely done! 🥳",
];

type WritingBanner = null | {
  kind: "celebrate" | "retry" | "help" | "recovery";
  text: string;
};

function writingAttemptContext(item: WritingItem) {
  return {
    activityType: item.activityType ?? "writing_trace",
    activityId: item.id,
    supportLevel: item.supportLevel ?? "trace",
    copiedText: item.kind === "word" ? item.label : undefined,
  } as const;
}

export function WritingPage({ onExit = () => {} }: { onExit?: () => void }) {
  const items = useMemo(
    () => getWritingItems().filter((item) => item.supportLevel === "trace" && item.kind !== "word"),
    [],
  );
  const adaptiveCandidates = useMemo(() => writingCandidates(items), [items]);
  const canvasRef = useRef<WritingCanvasHandle>(null);
  const teacher = useTeacherDialogue();
  // Resolved once for the whole lesson; shared by the loading and lesson views.
  const scene = useSceneWithBackground(WRITING_STUDIO, "writing");

  const [currentId, setCurrentId] = useState<string | null>(null);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [attempts, setAttempts] = useState(0);
  const [banner, setBanner] = useState<WritingBanner>(null);
  const [busy, setBusy] = useState(false);
  const [presentationState, setPresentationState] = useState<WritingPresentationState>("intro");
  const advanceTimerRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const demoTimerRef = useRef<number | null>(null);
  const nextItemIdRef = useRef<string | null>(null);
  const usedDemonstrationRef = useRef(false);
  // Today's queue and where the current item is on the try ladder (hint,
  // demonstration, "we'll come back to it later"); see lessonFlow.
  const [queue, setQueue] = useState<LessonQueue | null>(null);
  const [flow, setFlow] = useState<ItemFlowState>(INITIAL_ITEM_FLOW);
  // Changes whenever the item is left, so a celebration's delayed advance
  // never fires for an item already left with Next.
  const itemSeqRef = useRef(0);
  const teacherEventsRef = useRef(new WritingTeacherEventMapper());
  const lessonGreetingSentRef = useRef(false);
  const previousWritingKindRef = useRef<WritingItem["kind"] | null>(null);

  const loadCompleted = useCallback(async (isCurrent: () => boolean) => {
    const records = await fetchWritingProgress();
    if (!isCurrent()) return [];
    writingProgress.hydrateFromRemote(records);
    return writingProgress.listCompletedIds();
  }, []);
  const restored = useLiteracyLesson({
    domain: "writing",
    progression: "sequential",
    candidates: adaptiveCandidates,
    loadCompleted,
  });
  const sessionCandidates = adaptiveCandidates;
  useEffect(() => {
    if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    if (demoTimerRef.current) window.clearTimeout(demoTimerRef.current);
    setBusy(false);
    setCurrentId(restored?.candidate.activityId ?? null);
    setCompletedIds(new Set(restored?.completedIds ?? []));
    setQueue(
      restored
        ? createLessonQueue(
            sequentialLesson(
              items.map((i) => i.id),
              restored.candidate.activityId,
              WRITING_LESSON_LENGTH,
              new Set(restored.completedIds),
            ),
          )
        : null,
    );
    setFlow(INITIAL_ITEM_FLOW);
    setAttempts(0);
    setBanner(null);
    setPresentationState("intro");
    nextItemIdRef.current = null;
    teacherEventsRef.current = new WritingTeacherEventMapper();
    lessonGreetingSentRef.current = false;
    previousWritingKindRef.current = null;
    teacher.controller.cancel();
  }, [restored, teacher.controller, items]);

  useEffect(
    () => () => {
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      if (demoTimerRef.current) window.clearTimeout(demoTimerRef.current);
    },
    [],
  );

  const currentItem = useMemo(
    () => (currentId ? (items.find((i) => i.id === currentId) ?? null) : null),
    [items, currentId],
  );

  // Edu's name moments. `greet` / `celebrate` return the personalized sentence
  // (or null); the same text feeds the bubble, and it is passed to the teacher
  // controller as `spokenText` so the learner hears their name too. A
  // session-level guard keeps each moment to once.
  const personalization = useEduPersonalization({
    progressReady: Boolean(restored),
    introActive: presentationState === "intro",
    completeActive: presentationState === "complete",
  });
  const { settled: personalSettled, greet, celebrate } = personalization;

  useEffect(() => {
    if (!currentItem) return;
    if (!lessonGreetingSentRef.current) {
      if (!personalSettled) return;
      lessonGreetingSentRef.current = true;
      previousWritingKindRef.current = currentItem.kind;
      void teacher.controller.handle({
        type: "lesson_started",
        context: "writing",
        spokenText: greet("writing") ?? undefined,
        ...(personalization.greetingVoice?.() ?? {}),
      });
      return;
    }
    if (previousWritingKindRef.current !== currentItem.kind) {
      void teacher.controller.handle({ type: "activity_started", context: "writing" });
    }
    previousWritingKindRef.current = currentItem.kind;
  }, [currentItem, personalSettled, greet, teacher.controller]);

  // Leaves the current item for the queue's next one: only after a success
  // (`advance`) or "Skip for now" (`handleSkip`). A finished queue starts the
  // next one from the item after the last.
  const moveOn = useCallback(
    (next: LessonQueue, fromId: string) => {
      itemSeqRef.current++;
      nextItemIdRef.current = null;
      usedDemonstrationRef.current = false;
      setAttempts(0);
      setFlow(INITIAL_ITEM_FLOW);
      setBanner(null);
      setBusy(false);
      setPresentationState("intro");
      if (isLessonDone(next)) {
        const after = nextSequentialItem(items, next.entries.at(-1)?.itemId ?? fromId)?.id ?? fromId;
        const fresh = createLessonQueue(
          sequentialLesson(
            items.map((i) => i.id),
            after,
            WRITING_LESSON_LENGTH,
          ),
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

  // After a success only.
  const advance = useCallback(() => {
    if (!currentItem) return;
    teacher.controller.cancel();
    writingProgress.markCompleted(currentItem.id, currentItem.kind);
    clearReview("writing", currentItem.id);
    setCompletedIds((prev) => {
      if (prev.has(currentItem.id)) return prev;
      const next = new Set(prev);
      next.add(currentItem.id);
      return next;
    });
    if (!queue) return;
    moveOn(advanceQueue(queue), currentItem.id);
  }, [currentItem, teacher.controller, queue, moveOn]);

  const prepareAdaptiveNext = useCallback(
    async (attempt: LearningAttemptDraft) => {
      if (!currentItem) return;
      const fallback = nextSequentialItem(items, currentItem.id);
      try {
        await adaptiveService.recordAndSelect({
          attempt,
          selectionMode: "SEQUENTIAL",
          candidates: sessionCandidates,
          currentActivityId: currentItem.id,
        });
        nextItemIdRef.current = fallback?.id ?? currentItem.id;
      } catch (error) {
        if (import.meta.env.DEV) console.warn("[adaptive-writing-failure]", error);
        nextItemIdRef.current = fallback?.id ?? currentItem.id;
      }
    },
    [currentItem, items, sessionCandidates],
  );

  const celebrateAndAdvance = useCallback(
    async (attempt: LearningAttemptDraft, teacherEvent: TeacherEvent) => {
      setBanner({
        kind: "celebrate",
        text: CELEBRATIONS[Math.floor(Math.random() * CELEBRATIONS.length)],
      });
      setBusy(true);
      const remainingAfterThis = items.some(
        (item) => item.id !== currentItem?.id && !completedIds.has(item.id),
      );
      setPresentationState(remainingAfterThis ? "success" : "complete");
      void teacher.controller.handle(
        remainingAfterThis
          ? teacherEvent
          : {
              type: "lesson_completed",
              context: "writing",
              spokenText: celebrate() ?? undefined,
            },
      );
      setFlow((f) => reduceItemFlow(f, { type: "result", result: "success" }).state);
      const token = itemSeqRef.current;
      await settleWithin(prepareAdaptiveNext(attempt), PERSIST_WAIT_MS);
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

  // The try ladder after a poor trace (lessonFlow/itemFlow): a hint, then
  // Edu traces it ("Watch me"), then "we'll come back to it later" with Skip
  // for now. It never moves on by itself.
  const afterWrongTry = useCallback(
    (attempt: LearningAttemptDraft, teacherEvent: TeacherEvent) => {
      if (!currentItem) return;
      const { state: next } = reduceItemFlow(flow, { type: "result", result: "wrong" });
      setFlow(next);
      void Promise.resolve(
        adaptiveService.recordAndSelect({
          attempt,
          selectionMode: "SEQUENTIAL",
          candidates: sessionCandidates,
          currentActivityId: currentItem.id,
        }),
      ).catch(() => {});
      if (next.step === "hint") {
        setBanner({ kind: "retry", text: WRITING_HINT });
        setPresentationState("retry");
        setBusy(false);
        teacher.controller.cancel("encouraging");
        void teacher.controller.handle(teacherEvent);
        return;
      }
      if (next.step === "demonstrate") {
        setBanner({ kind: "help", text: "Watch me first, then you trace it." });
        setPresentationState("help");
        setBusy(true);
        usedDemonstrationRef.current = true;
        teacher.controller.cancel("helping");
        void teacher.controller.handle(teacherEvent);
        canvasRef.current?.playShowMe();
        const token = itemSeqRef.current;
        bannerTimerRef.current = window.setTimeout(() => {
          if (token !== itemSeqRef.current) return;
          setBanner({ kind: "retry", text: "Now you trace it!" });
          setBusy(false);
          setPresentationState("ready_to_trace");
        }, SHOW_ME_DURATION_MS + 300);
        return;
      }
      markForReview("writing", currentItem.id);
      setBanner(null);
      setPresentationState("later");
      setBusy(false);
      teacher.controller.cancel("encouraging");
      void teacher.controller.handle({ type: "come_back_later", context: "writing" });
    },
    [currentItem, flow, sessionCandidates, teacher.controller],
  );

  const handleAttempt = useCallback(
    async (result: WritingCanvasAttempt) => {
      if (!currentItem || busy) return;
      setPresentationState("evaluating");
      teacher.controller.setInputBehavior("thinking");
      if (
        ![result.containmentScore, result.coverageScore, result.strokeCount].every(Number.isFinite)
      ) {
        await prepareAdaptiveNext(
          createWritingAttempt({
            skillId: currentItem.skillId,
            ...writingAttemptContext(currentItem),
            passed: false,
            attemptNumber: attempts + 1,
            startedAt: result.startedAt,
            completedAt: result.completedAt,
            responseTimeMs: null,
            containmentScore: null,
            coverageScore: null,
            strokeCount: null,
            usedDemonstration: false,
            technicalFailure: true,
          }),
        );
        setBanner({ kind: "recovery", text: "Let's try tracing again." });
        setPresentationState("recovery");
        void teacher.controller.handle(teacherEventsRef.current.technicalRetry());
        return;
      }

      const attemptNumber = attempts + 1;
      const usedDemonstration = usedDemonstrationRef.current;

      if (result.passed) {
        const teacherEvent = teacherEventsRef.current.success(usedDemonstration);
        await celebrateAndAdvance(
          createWritingAttempt({
            skillId: currentItem.skillId,
            ...writingAttemptContext(currentItem),
            passed: true,
            attemptNumber,
            startedAt: result.startedAt,
            completedAt: result.completedAt,
            responseTimeMs: result.responseTimeMs,
            containmentScore: result.containmentScore,
            coverageScore: result.coverageScore,
            strokeCount: result.strokeCount,
            usedDemonstration,
          }),
          teacherEvent,
        );
        return;
      }

      setAttempts(attemptNumber);
      const teacherEvent = teacherEventsRef.current.genuineError(attemptNumber);
      void recordWritingFailedAttempt({
        itemId: currentItem.id,
        containmentScore: result.containmentScore,
        coverageScore: result.coverageScore,
        attemptNumber,
      });

      afterWrongTry(
        createWritingAttempt({
          skillId: currentItem.skillId,
          ...writingAttemptContext(currentItem),
          passed: false,
          attemptNumber,
          startedAt: result.startedAt,
          completedAt: result.completedAt,
          responseTimeMs: result.responseTimeMs,
          containmentScore: result.containmentScore,
          coverageScore: result.coverageScore,
          strokeCount: result.strokeCount,
          usedDemonstration,
          // The third supported try: recorded as the old final fallback was.
          finalFallback: flow.wrongTries + 1 >= SUPPORTED_TRIES,
        }),
        teacherEvent,
      );
    },
    [
      currentItem,
      busy,
      prepareAdaptiveNext,
      attempts,
      celebrateAndAdvance,
      afterWrongTry,
      flow,
      teacher.controller,
    ],
  );

  const handleClear = useCallback(() => {
    if (busy) return;
    canvasRef.current?.clear();
    teacher.controller.cancel();
    setBanner(null);
    setPresentationState("ready_to_trace");
  }, [busy, teacher.controller]);

  const handleShowMe = useCallback(() => {
    if (busy) return;
    usedDemonstrationRef.current = true;
    setBanner(null);
    setPresentationState("demonstration");
    teacher.controller.cancel("pointing");
    void teacher.controller.handle(teacherEventsRef.current.demonstration());
    canvasRef.current?.playShowMe();
    if (demoTimerRef.current) window.clearTimeout(demoTimerRef.current);
    demoTimerRef.current = window.setTimeout(() => {
      demoTimerRef.current = null;
      setPresentationState("ready_to_trace");
    }, SHOW_ME_DURATION_MS);
  }, [busy, teacher.controller]);

  const handleTraceStart = useCallback(() => {
    if (busy) return;
    teacher.controller.cancel();
    setBanner(null);
    setPresentationState("tracing");
  }, [busy, teacher.controller]);

  // "Next" exists only after a success: it skips the celebration's wait,
  // never an unlearned item.
  const handleNext = useCallback(() => {
    if (!currentItem || !flow.succeeded) return;
    if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = null;
    advance();
  }, [advance, currentItem, flow.succeeded]);

  // "Skip for now": only after the third supported try. The item goes back
  // near the end of this queue and is due for review tomorrow.
  const handleSkip = useCallback(() => {
    if (!currentItem || !queue || busy) return;
    if (reduceItemFlow(flow, { type: "skip" }).effect !== "requeue") return;
    teacher.controller.cancel();
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    canvasRef.current?.clear();
    markForReview("writing", currentItem.id);
    moveOn(requeueCurrent(queue), currentItem.id);
  }, [currentItem, queue, busy, flow, teacher.controller, moveOn]);

  if (!restored || !currentItem) {
    return (
      <LearnerScene
        scene={scene}
        activity="writing"
        label="Writing practice"
        hud={<MinimalHUD progress={{ completed: 0, total: items.length }} onBack={onExit} />}
        feedback={<FeedbackLayer message="Getting the writing board ready…" />}
        character={<EduCharacter eduState="idle" />}
      />
    );
  }

  return (
    <WritingLearnerScene
      reviewLabel={queue && isInReviewBlock(queue) ? REVIEW_BLOCK_COPY.label : null}
      scene={scene}
      item={currentItem}
      completed={completedIds.size}
      total={items.length}
      state={presentationState}
      feedback={banner?.text}
      eduBehavior={teacher.snapshot.behavior === "idle" ? undefined : teacher.snapshot.behavior}
      teacherDialogue={teacher.snapshot.currentDialogue}
      personal={personalization.personal}
      busy={busy}
      canvasRef={canvasRef}
      onAttempt={handleAttempt}
      onTraceStart={handleTraceStart}
      onClear={handleClear}
      onShowMe={handleShowMe}
      onNext={handleNext}
      onSkip={handleSkip}
      canNext={canGoNext(flow)}
      canSkip={canSkip(flow) && presentationState === "later"}
      onExit={onExit}
    />
  );
}
