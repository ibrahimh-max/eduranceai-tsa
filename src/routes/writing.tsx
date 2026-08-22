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
import { EduAvatar, type EduExpression } from "@/components/EduAvatar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Eraser, ArrowRight, Sparkles } from "lucide-react";
import { getNextWritingItem, getWritingItems, type WritingItem } from "@/modules/writing";
import { writingProgress } from "@/modules/writing/progress";
import { fetchWritingProgress } from "@/modules/writing/progressService";
import { recordWritingFailedAttempt } from "@/modules/writing/attemptLog";
import type { StrokeMatchResult } from "@/modules/writing/strokeMatching";
import {
  WritingCanvas,
  SHOW_ME_DURATION_MS,
  type WritingCanvasHandle,
} from "@/modules/writing/components/WritingCanvas";
import { WritingProgress } from "@/modules/writing/components/WritingProgress";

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

function WritingPage() {
  const items = useMemo(() => getWritingItems(), []);
  const canvasRef = useRef<WritingCanvasHandle>(null);

  const [currentId, setCurrentId] = useState<string | null>(null);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [attempts, setAttempts] = useState(0);
  const [banner, setBanner] = useState<WritingBanner>(null);
  const [busy, setBusy] = useState(false);
  const [eduExpression, setEduExpression] = useState<EduExpression>("focused");
  const advanceTimerRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);

  // Resume where the child left off. Local progress renders instantly;
  // remote progress (another device) reconciles in the background.
  useEffect(() => {
    const local = new Set(writingProgress.listCompletedIds());
    setCompletedIds(local);
    const resume = items.find((i) => !local.has(i.id)) ?? items[items.length - 1] ?? null;
    setCurrentId(resume?.id ?? null);

    fetchWritingProgress().then((records) => {
      writingProgress.hydrateFromRemote(records);
      setCompletedIds(new Set(writingProgress.listCompletedIds()));
    });
  }, [items]);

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
    const nextItem = getNextWritingItem(currentItem.id);
    setAttempts(0);
    setBanner(null);
    setBusy(false);
    setEduExpression("focused");
    setCurrentId(nextItem?.id ?? currentItem.id); // stay put once the registry is exhausted
  }, [currentItem]);

  const celebrateAndAdvance = useCallback(() => {
    setBanner({
      kind: "celebrate",
      text: CELEBRATIONS[Math.floor(Math.random() * CELEBRATIONS.length)],
    });
    setBusy(true);
    setEduExpression("greatjob");
    advanceTimerRef.current = window.setTimeout(advance, 1600);
  }, [advance]);

  const tryAgain = useCallback(() => {
    setBanner({ kind: "retry", text: "Let's try that one again!" });
    setBusy(true);
    canvasRef.current?.playShowMe();
    bannerTimerRef.current = window.setTimeout(() => {
      setBanner(null);
      setBusy(false);
    }, SHOW_ME_DURATION_MS + 300);
  }, []);

  const finalRetryThenAdvance = useCallback(() => {
    setBanner({ kind: "retry", text: "Nice try! Let's see it once more." });
    setBusy(true);
    canvasRef.current?.playShowMe();
    advanceTimerRef.current = window.setTimeout(advance, SHOW_ME_DURATION_MS + 300);
  }, [advance]);

  const handleAttempt = useCallback(
    (result: StrokeMatchResult) => {
      if (!currentItem) return;

      if (result.passed) {
        celebrateAndAdvance();
        return;
      }

      const attemptNumber = attempts + 1;
      setAttempts(attemptNumber);
      void recordWritingFailedAttempt({
        itemId: currentItem.id,
        containmentScore: result.containmentScore,
        coverageScore: result.coverageScore,
        attemptNumber,
      });

      if (attemptNumber >= MAX_ATTEMPTS) {
        finalRetryThenAdvance();
      } else {
        tryAgain();
      }
    },
    [currentItem, attempts, celebrateAndAdvance, tryAgain, finalRetryThenAdvance],
  );

  const handleClear = useCallback(() => {
    if (busy) return;
    canvasRef.current?.clear();
  }, [busy]);

  const handleShowMe = useCallback(() => {
    if (busy) return;
    canvasRef.current?.playShowMe();
  }, [busy]);

  const handleNext = useCallback(() => {
    if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    canvasRef.current?.clear();
    advance();
  }, [advance]);

  if (!currentItem) {
    return (
      <AppLayout>
        <div className="grid min-h-[50vh] place-items-center text-muted-foreground">
          Preparing writing practice…
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="flex animate-fade-in flex-col items-center gap-6 pb-10">
        <WritingProgress completed={completedIds.size} total={items.length} />

        <EduAvatar expression={eduExpression} size="lg" />

        {/* Solid reference glyph, shown above the canvas. */}
        <div className="glass flex h-24 w-24 items-center justify-center rounded-3xl">
          <span className="font-display text-6xl font-extrabold text-foreground">
            {currentItem.label}
          </span>
        </div>

        <div className="relative">
          <WritingCanvas
            key={currentItem.id}
            ref={canvasRef}
            item={currentItem}
            disabled={busy}
            onAttempt={handleAttempt}
          />
          {banner && (
            <div className="glass-deep absolute inset-0 grid animate-fade-in place-items-center rounded-[32px] px-6 text-center">
              <span className="font-display text-2xl font-extrabold text-white sm:text-3xl">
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
