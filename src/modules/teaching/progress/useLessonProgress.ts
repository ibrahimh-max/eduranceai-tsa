// Lesson Progress Engine — placeholder / mock local state only.
// Tracks live progress for a single lesson. No backend, no DB.
// Easy to swap for a real persistence layer later.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export interface LessonProgressConfig {
  lessonId: string;
  totalActivities: number;
  /** XP awarded per completed interaction. */
  xpPerActivity?: number;
  /** Coins awarded per completed interaction. */
  coinsPerActivity?: number;
  /** Starting streak value (placeholder). */
  initialStreak?: number;
}

export interface LessonProgressState {
  lessonId: string;
  startedAt: number | null;
  totalActivities: number;
  completedIndexes: number[];
  timeSpentSec: number;
  xp: number;
  coins: number;
  streak: number;
}

export interface LessonProgressAPI extends LessonProgressState {
  completedCount: number;
  remainingCount: number;
  completionPct: number; // 0..100
  isStarted: boolean;
  isFinished: boolean;
  markStarted: () => void;
  markActivityComplete: (index: number) => void;
  reset: () => void;
}

function formatSec(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}
export { formatSec as formatLessonTime };

export function useLessonProgress({
  lessonId,
  totalActivities,
  xpPerActivity = 10,
  coinsPerActivity = 2,
  initialStreak = 7,
}: LessonProgressConfig): LessonProgressAPI {
  const [state, setState] = useState<LessonProgressState>(() => ({
    lessonId,
    startedAt: null,
    totalActivities,
    completedIndexes: [],
    timeSpentSec: 0,
    xp: 0,
    coins: 0,
    streak: initialStreak,
  }));

  // Reset when lesson changes.
  useEffect(() => {
    setState({
      lessonId,
      startedAt: null,
      totalActivities,
      completedIndexes: [],
      timeSpentSec: 0,
      xp: 0,
      coins: 0,
      streak: initialStreak,
    });
  }, [lessonId, totalActivities, initialStreak]);

  // Timer ticks once per second after the lesson is started.
  const startedRef = useRef<number | null>(null);
  useEffect(() => {
    startedRef.current = state.startedAt;
  }, [state.startedAt]);

  useEffect(() => {
    const t = setInterval(() => {
      if (!startedRef.current) return;
      setState((s) =>
        s.completedIndexes.length >= s.totalActivities
          ? s
          : { ...s, timeSpentSec: s.timeSpentSec + 1 },
      );
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const markStarted = useCallback(() => {
    setState((s) => (s.startedAt ? s : { ...s, startedAt: Date.now() }));
  }, []);

  const markActivityComplete = useCallback(
    (index: number) => {
      setState((s) => {
        if (s.completedIndexes.includes(index)) return s;
        const completedIndexes = [...s.completedIndexes, index];
        const bumpStreak =
          completedIndexes.length === s.totalActivities ? s.streak + 1 : s.streak;
        return {
          ...s,
          startedAt: s.startedAt ?? Date.now(),
          completedIndexes,
          xp: s.xp + xpPerActivity,
          coins: s.coins + coinsPerActivity,
          streak: bumpStreak,
        };
      });
    },
    [xpPerActivity, coinsPerActivity],
  );

  const reset = useCallback(() => {
    setState({
      lessonId,
      startedAt: null,
      totalActivities,
      completedIndexes: [],
      timeSpentSec: 0,
      xp: 0,
      coins: 0,
      streak: initialStreak,
    });
  }, [lessonId, totalActivities, initialStreak]);

  return useMemo<LessonProgressAPI>(() => {
    const completedCount = state.completedIndexes.length;
    const remainingCount = Math.max(0, state.totalActivities - completedCount);
    const completionPct =
      state.totalActivities === 0
        ? 0
        : Math.round((completedCount / state.totalActivities) * 100);
    return {
      ...state,
      completedCount,
      remainingCount,
      completionPct,
      isStarted: state.startedAt !== null,
      isFinished:
        state.totalActivities > 0 && completedCount >= state.totalActivities,
      markStarted,
      markActivityComplete,
      reset,
    };
  }, [state, markStarted, markActivityComplete, reset]);
}
