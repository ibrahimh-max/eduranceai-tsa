// Writing Practice — trace letters and numbers with a finger or mouse. A
// new section alongside /reading, same audience and philosophy: forgiving,
// never blocking, no scores, no timers, no "wrong."
//
// Stroke checking is layered the same way /reading's speech check is: an
// attempt either clearly passes (celebrate, advance) or doesn't (try
// again, then advance regardless after two tries) — there is no failure
// state that stops the child, only gentle retries.

import { createFileRoute } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { AppLayout } from "@/components/AppLayout";
import { type EduExpression } from "@/components/EduAvatar";
import { PracticeBackdrop } from "@/modules/practice/PracticeBackdrop";
import { PracticeEduStage } from "@/modules/practice/PracticeEduStage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Eraser, ArrowRight, Sparkles } from "lucide-react";
import { getWritingItems, type WritingItem } from "@/modules/writing";
import { writingProgress } from "@/modules/writing/progress";
import { fetchWritingProgress } from "@/modules/writing/progressService";
import { nextSequentialItem } from "@/modules/literacy/sequential";
import { useLiteracyLesson } from "@/modules/literacy";
import { expressionForOutcome } from "@/modules/eduTutor";
import { recordWritingFailedAttempt } from "@/modules/writing/attemptLog";
import {
  WritingCanvas,
  SHOW_ME_DURATION_MS,
  type WritingCanvasAttempt,
  type WritingCanvasHandle,
} from "@/modules/writing/components/WritingCanvas";
import { WritingProgress } from "@/modules/writing/components/WritingProgress";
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
  component: () => (
    <AuthGuard>
      <WritingPage />
    </AuthGuard>
  ),
});

const MAX_ATTEMPTS = 2;
const CELEBRATIONS = [
  "Great job! 🎉",
  "You wrote it! ⭐",
  "Wonderful! 🌟",
  "Nailed it! 🎈",
  "Nicely done! 🥳",
];

type WritingBanner = null | { kind: "celebrate" | "retry"; text: string };

function writingAttemptContext(item: WritingItem) {
  return {
    activityType: item.activityType ?? "writing_trace",
    activityId: item.id,
    supportLevel: item.supportLevel ?? "trace",
    copiedText: item.kind === "word" ? item.label : undefined,
  } as const;
}

export function WritingPage() {
  const items = useMemo(
    () => getWritingItems().filter((item) => item.supportLevel === "trace" && item.kind !== "word"),
    [],
  );
  const adaptiveCandidates = useMemo(() => writingCandidates(items), [items]);
  const canvasRef = useRef<WritingCanvasHandle>(null);

  const [currentId, setCurrentId] = useState<string | null>(null);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [attempts, setAttempts] = useState(0);
  const [banner, setBanner] = useState<WritingBanner>(null);
  const [busy, setBusy] = useState(false);
  const [eduExpression, setEduExpression] = useState<EduExpression>("focused");
  const advanceTimerRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const nextItemIdRef = useRef<string | null>(null);
  const usedDemonstrationRef = useRef(false);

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
    setBusy(false);
    setCurrentId(restored?.candidate.activityId ?? null);
    setCompletedIds(new Set(restored?.completedIds ?? []));
    setAttempts(0);
    setBanner(null);
    nextItemIdRef.current = null;
  }, [restored]);

  useEffect(
    () => () => {
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    },
    [],
  );

  const currentItem = useMemo(
    () => (currentId ? (items.find((i) => i.id === currentId) ?? null) : null),
    [items, currentId],
  );

  const advance = useCallback(() => {
    if (!currentItem) return;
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
    setEduExpression("focused");
    setCurrentId(nextId); // stay put once both adaptive and fallback registries are exhausted
  }, [currentItem, items]);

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
    async (attempt: LearningAttemptDraft) => {
      setBanner({
        kind: "celebrate",
        text: CELEBRATIONS[Math.floor(Math.random() * CELEBRATIONS.length)],
      });
      setBusy(true);
      setEduExpression(expressionForOutcome("celebrate"));
      await prepareAdaptiveNext(attempt);
      advanceTimerRef.current = window.setTimeout(advance, 1600);
    },
    [advance, prepareAdaptiveNext],
  );

  const tryAgain = useCallback(() => {
    setBanner({ kind: "retry", text: "Let's try that one again!" });
    setBusy(true);
    usedDemonstrationRef.current = true;
    canvasRef.current?.playShowMe();
    bannerTimerRef.current = window.setTimeout(() => {
      setBanner(null);
      setBusy(false);
    }, SHOW_ME_DURATION_MS + 300);
  }, []);

  const finalRetryThenAdvance = useCallback(
    async (attempt: LearningAttemptDraft) => {
      setBanner({ kind: "retry", text: "Nice try! Let's see it once more." });
      setBusy(true);
      usedDemonstrationRef.current = true;
      canvasRef.current?.playShowMe();
      await prepareAdaptiveNext(attempt);
      advanceTimerRef.current = window.setTimeout(advance, SHOW_ME_DURATION_MS + 300);
    },
    [advance, currentItem, prepareAdaptiveNext],
  );

  const handleAttempt = useCallback(
    async (result: WritingCanvasAttempt) => {
      if (!currentItem || busy) return;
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
        setBanner({ kind: "retry", text: "Let's try tracing again." });
        return;
      }

      const attemptNumber = attempts + 1;
      const usedDemonstration = usedDemonstrationRef.current;

      if (result.passed) {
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
        );
        return;
      }

      setAttempts(attemptNumber);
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
        tryAgain();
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
    ],
  );

  const handleClear = useCallback(() => {
    if (busy) return;
    canvasRef.current?.clear();
  }, [busy]);

  const handleShowMe = useCallback(() => {
    if (busy) return;
    usedDemonstrationRef.current = true;
    canvasRef.current?.playShowMe();
  }, [busy]);

  const handleNext = useCallback(async () => {
    if (!currentItem || busy) return;
    setBusy(true);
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
  }, [advance, attempts, busy, currentItem, items, prepareAdaptiveNext]);

  if (!restored || !currentItem) {
    return (
      <AppLayout>
        <PracticeBackdrop symbols={["A", "B", "3", "7", "S", "9"]} />
        <div className="grid min-h-[50vh] place-items-center text-muted-foreground">
          Preparing writing practice…
        </div>
      </AppLayout>
    );
  }

  const celebrating = banner?.kind === "celebrate";

  return (
    <AppLayout>
      <PracticeBackdrop symbols={["A", "B", "3", "7", "S", "9"]} />
      <div className="flex animate-fade-in flex-col items-center gap-6 pb-10">
        <WritingProgress completed={completedIds.size} total={items.length} />

        <PracticeEduStage expression={eduExpression} celebrate={celebrating} />

        {/* Solid reference glyph, shown above the canvas. */}
        <div className="practice-card overflow-hidden rounded-3xl p-1.5">
          <div className="practice-card-inner flex min-h-24 min-w-24 items-center justify-center rounded-[20px] px-5">
            <span className="font-display text-5xl font-extrabold text-foreground sm:text-6xl">
              {currentItem.label}
            </span>
          </div>
        </div>

        <p className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
          {(currentItem.supportLevel ?? "trace").replaceAll("_", " ")}
        </p>

        <div
          className={`practice-card relative rounded-[40px] p-2 ${celebrating ? "animate-celebrate" : ""}`}
        >
          <WritingCanvas
            key={currentItem.id}
            ref={canvasRef}
            item={currentItem}
            disabled={busy}
            onAttempt={handleAttempt}
          />
          {banner && (
            <div
              className={`absolute inset-0 grid animate-fade-in place-items-center rounded-[40px] px-6 text-center ${
                celebrating ? "" : "glass-deep"
              }`}
              style={celebrating ? { background: "var(--gradient-warm)" } : undefined}
            >
              {/* --heading, not white: white-on-warm-gradient measures ~1.8-2.8:1,
                  below WCAG AA even for large text — --heading clears 5-8:1. */}
              <span
                className={`font-display text-2xl font-extrabold sm:text-3xl ${
                  celebrating ? "" : "text-white"
                }`}
                style={celebrating ? { color: "var(--heading)" } : undefined}
              >
                {banner.text}
              </span>
            </div>
          )}
        </div>

        <div className="flex w-full max-w-xl flex-col items-center gap-5 sm:flex-row sm:justify-center sm:gap-6">
          <button
            type="button"
            onClick={handleClear}
            disabled={busy}
            aria-label="Clear"
            className="flex h-20 w-20 items-center justify-center rounded-full bg-white/70 text-foreground shadow-lg transition-transform hover:scale-105 disabled:opacity-50 disabled:hover:scale-100 sm:h-24 sm:w-24"
          >
            <Eraser className="h-9 w-9 sm:h-10 sm:w-10" />
          </button>

          <button
            type="button"
            onClick={handleShowMe}
            disabled={busy}
            aria-label="Show me"
            className="flex h-24 w-24 items-center justify-center rounded-full text-white shadow-xl transition-transform hover:scale-105 disabled:opacity-50 disabled:hover:scale-100 sm:h-28 sm:w-28"
            style={{ background: "var(--gradient-hero)" }}
          >
            <Sparkles className="h-11 w-11 sm:h-12 sm:w-12" />
          </button>

          <button
            type="button"
            onClick={handleNext}
            aria-label="Next"
            disabled={busy}
            className="flex h-20 w-20 items-center justify-center rounded-full text-white shadow-lg transition-transform hover:scale-105 sm:h-24 sm:w-24"
            style={{ background: "var(--gradient-button)" }}
          >
            <ArrowRight className="h-9 w-9 sm:h-10 sm:w-10" />
          </button>
        </div>

        <div className="flex gap-6 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          <span>Clear</span>
          <span>Show me</span>
          <span>Next</span>
        </div>
      </div>
    </AppLayout>
  );
}
