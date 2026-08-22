// Reading Practice — letters, numbers, then simple words, for early
// learners. A new section alongside the existing diagnostic/report/
// roadmap product, not a replacement for any of it.
//
// Speech recognition (Sarvam STT) is an ENHANCEMENT, never a dependency —
// see src/lib/readingSpeech.functions.ts's header comment for the full
// contract. Every interaction path here ends in celebrate-and-advance;
// there is no failure state, no score, no timer.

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
import { matchTranscript } from "@/modules/reading/matching";
import { recordUnmatchedTranscript } from "@/modules/reading/transcriptLog";
import { useMicRecorder } from "@/modules/reading/useMicRecorder";
import { blobToBase64 } from "@/modules/reading/audioEncoding";
import { transcribeReadingAttempt } from "@/lib/readingSpeech.functions";
import { playClip } from "@/modules/audio/player";
import { ReadingCard, type ReadingCardBanner } from "@/modules/reading/components/ReadingCard";
import { StageProgress } from "@/modules/reading/components/StageProgress";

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

function ReadingPage() {
  const items = useMemo(() => getReadingItems(), []);
  const transcribe = useServerFn(transcribeReadingAttempt);
  const mic = useMicRecorder();

  const [currentId, setCurrentId] = useState<string | null>(null);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [attempts, setAttempts] = useState(0);
  const [banner, setBanner] = useState<ReadingCardBanner>(null);
  const [busy, setBusy] = useState(false);
  const [eduExpression, setEduExpression] = useState<EduExpression>("reading");
  const advanceTimerRef = useRef<number | null>(null);

  // Resume where the child left off. Local progress renders instantly;
  // remote progress (another device) reconciles in the background and
  // never blocks or flickers the first paint.
  useEffect(() => {
    const local = new Set(readingProgress.listCompletedIds());
    setCompletedIds(local);
    const resume = items.find((i) => !local.has(i.id)) ?? items[items.length - 1] ?? null;
    setCurrentId(resume?.id ?? null);

    fetchReadingProgress().then((records) => {
      readingProgress.hydrateFromRemote(records);
      setCompletedIds(new Set(readingProgress.listCompletedIds()));
    });
  }, [items]);

  useEffect(
    () => () => {
      if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    },
    [],
  );

  const currentItem = useMemo(
    () => (currentId ? (items.find((i) => i.id === currentId) ?? null) : null),
    [items, currentId],
  );

  const advance = useCallback(() => {
    if (!currentItem) return;
    readingProgress.markCompleted(currentItem.id, currentItem.type);
    setCompletedIds((prev) => {
      if (prev.has(currentItem.id)) return prev;
      const next = new Set(prev);
      next.add(currentItem.id);
      return next;
    });
    const nextItem = getNextReadingItem(currentItem.id);
    setAttempts(0);
    setBanner(null);
    setBusy(false);
    setEduExpression("reading");
    setCurrentId(nextItem?.id ?? currentItem.id); // stay put once the registry is exhausted
  }, [currentItem]);

  const celebrateAndAdvance = useCallback(() => {
    setBanner({
      kind: "celebrate",
      text: CELEBRATIONS[Math.floor(Math.random() * CELEBRATIONS.length)],
    });
    setBusy(true);
    setEduExpression("excited");
    advanceTimerRef.current = window.setTimeout(advance, 1600);
  }, [advance]);

  const sayItTogetherAndAdvance = useCallback(() => {
    if (!currentItem) return;
    setBanner({ kind: "together", text: "Let's say it together!" });
    setBusy(true);
    playItemAudio(currentItem);
    advanceTimerRef.current = window.setTimeout(advance, 2600);
  }, [currentItem, advance]);

  const handleListen = useCallback(() => {
    if (!currentItem || busy) return;
    // Pre-generated ElevenLabs clip when it exists; playClip() itself
    // falls back to speechSynthesis (via the manifest's `text`) when the
    // MP3 hasn't been generated yet — see modules/audio/player.ts.
    playClip(currentItem.id);
  }, [currentItem, busy]);

  const handleYourTurn = useCallback(async () => {
    if (!currentItem || busy || mic.recording) return;
    setBusy(true);
    const clip = await mic.record();
    if (!clip) {
      // Recording itself failed (permission revoked mid-session, no audio
      // captured) — never block: same graceful fallback as an unreachable
      // transcription API.
      sayItTogetherAndAdvance();
      return;
    }

    try {
      const audioBase64 = await blobToBase64(clip.blob);
      const { transcript } = await transcribe({ data: { audioBase64, mimeType: clip.mimeType } });
      const outcome = matchTranscript(currentItem, transcript);

      if (outcome !== "no_match") {
        celebrateAndAdvance();
        return;
      }

      // Only a REAL transcript that simply didn't match is worth logging —
      // a null transcript means the call itself failed/was unconfigured,
      // not a mis-transcription.
      if (transcript) {
        void recordUnmatchedTranscript({ itemId: currentItem.id, transcript });
        setEduExpression("confused"); // curious, not upset — never "sad"
      }

      const attemptNumber = attempts + 1;
      setAttempts(attemptNumber);

      // No transcript at all (key missing / call failed) skips straight to
      // the together-fallback rather than spending a second attempt
      // against an API that isn't working this session.
      if (!transcript || attemptNumber >= MAX_ATTEMPTS) {
        sayItTogetherAndAdvance();
      } else {
        setBusy(false);
        setBanner(null);
      }
    } catch {
      sayItTogetherAndAdvance();
    }
  }, [currentItem, busy, mic, attempts, transcribe, celebrateAndAdvance, sayItTogetherAndAdvance]);

  const handleISaidIt = useCallback(() => {
    if (!currentItem || busy) return;
    celebrateAndAdvance();
  }, [currentItem, busy, celebrateAndAdvance]);

  const handleNext = useCallback(() => {
    if (advanceTimerRef.current) window.clearTimeout(advanceTimerRef.current);
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    advance();
  }, [advance]);

  if (!currentItem) {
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

        <ReadingCard item={currentItem} banner={banner} />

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
              <Check className="h-8 w-8" />I Said It
            </button>
          )}

          <button
            type="button"
            onClick={handleNext}
            aria-label="Next"
            className="flex h-20 w-20 items-center justify-center rounded-full bg-white/70 text-foreground shadow-lg transition-transform hover:scale-105 sm:h-24 sm:w-24"
          >
            <ArrowRight className="h-9 w-9 sm:h-10 sm:w-10" />
          </button>
        </div>

        <div className="flex gap-6 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          <span>Listen</span>
          <span>{mic.supported ? "Your Turn" : "I Said It"}</span>
          <span>Next</span>
        </div>
      </div>
    </AppLayout>
  );
}
