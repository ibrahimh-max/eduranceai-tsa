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

const MAX_ATTEMPTS = 2;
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
    setAttempts(0);
    setBanner(null);
    setPresentationState("intro");
    nextItemIdRef.current = null;
    teacherEventsRef.current = new WritingTeacherEventMapper();
    lessonGreetingSentRef.current = false;
    previousWritingKindRef.current = null;
    teacher.controller.cancel();
  }, [restored, teacher.controller]);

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
      });
      return;
    }
    if (previousWritingKindRef.current !== currentItem.kind) {
      void teacher.controller.handle({ type: "activity_started", context: "writing" });
    }
    previousWritingKindRef.current = currentItem.kind;
  }, [currentItem, personalSettled, greet, teacher.controller]);

  const advance = useCallback(() => {
    if (!currentItem) return;
    teacher.controller.cancel();
    writingProgress.markCompleted(currentItem.id, currentItem.kind);
    setCompletedIds((prev) => {
      if (prev.has(currentItem.id)) return prev;
      const next = new Set(prev);
      next.add(currentItem.id);
      return next;
    });
    const fallbackItem = nextSequentialItem(items, currentItem.id);
    const nextId = nextItemIdRef.current ?? fallbackItem?.id ?? currentItem.id;
    nextItemIdRef.current = null;
    usedDemonstrationRef.current = false;
    setAttempts(0);
    setBanner(null);
    setBusy(false);
    setPresentationState("intro");
    setCurrentId(nextId); // stay put once both adaptive and fallback registries are exhausted
  }, [currentItem, items, teacher.controller]);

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
      await prepareAdaptiveNext(attempt);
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

  const tryAgain = useCallback(
    (teacherEvent: TeacherEvent) => {
      setBanner({ kind: "retry", text: "Let's try that one again!" });
      setPresentationState("retry");
      setBusy(true);
      usedDemonstrationRef.current = true;
      teacher.controller.cancel("encouraging");
      void teacher.controller.handle(teacherEvent);
      canvasRef.current?.playShowMe();
      bannerTimerRef.current = window.setTimeout(() => {
        setBanner(null);
        setBusy(false);
        setPresentationState("ready_to_trace");
      }, SHOW_ME_DURATION_MS + 300);
    },
    [teacher.controller],
  );

  const finalRetryThenAdvance = useCallback(
    async (attempt: LearningAttemptDraft, teacherEvent: TeacherEvent) => {
      setBanner({ kind: "help", text: "Nice try! Let's see it once more." });
      setPresentationState("help");
      setBusy(true);
      usedDemonstrationRef.current = true;
      teacher.controller.cancel("helping");
      void teacher.controller.handle(teacherEvent);
      canvasRef.current?.playShowMe();
      await prepareAdaptiveNext(attempt);
      advanceTimerRef.current = window.setTimeout(advance, SHOW_ME_DURATION_MS + 300);
    },
    [advance, prepareAdaptiveNext, teacher.controller],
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

      if (attemptNumber >= MAX_ATTEMPTS) {
        await finalRetryThenAdvance(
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
            finalFallback: true,
          }),
          teacherEvent,
        );
      } else {
        await adaptiveService.recordAndSelect({
          attempt: createWritingAttempt({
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
          }),
          selectionMode: "SEQUENTIAL",
          candidates: sessionCandidates,
          currentActivityId: currentItem.id,
        });
        tryAgain(teacherEvent);
      }
    },
    [
      currentItem,
      busy,
      prepareAdaptiveNext,
      attempts,
      celebrateAndAdvance,
      tryAgain,
      finalRetryThenAdvance,
      sessionCandidates,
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

  const handleNext = useCallback(async () => {
    if (!currentItem || busy) return;
    teacher.controller.cancel("thinking");
    setBusy(true);
    setPresentationState("evaluating");
    if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    canvasRef.current?.clear();
    const now = new Date().toISOString();
    await prepareAdaptiveNext(
      createWritingAttempt({
        skillId: currentItem.skillId,
        ...writingAttemptContext(currentItem),
        passed: false,
        attemptNumber: Math.max(1, attempts + 1),
        startedAt: now,
        completedAt: now,
        responseTimeMs: null,
        containmentScore: null,
        coverageScore: null,
        strokeCount: null,
        usedDemonstration: usedDemonstrationRef.current,
        unmeasured: true,
      }),
    );
    nextItemIdRef.current = nextSequentialItem(items, currentItem.id)?.id ?? currentItem.id;
    advance();
  }, [advance, attempts, busy, currentItem, items, prepareAdaptiveNext, teacher.controller]);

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
      onExit={onExit}
    />
  );
}
