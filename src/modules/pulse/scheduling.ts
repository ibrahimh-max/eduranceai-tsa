// Weekly Pulse Check scheduling — EDURANCE.md Section 4.9.
//
//   After diagnostic: schedule first pulse for +7 days
//   After each pulse: schedule next for +7 days
//   After 3 concepts marked complete: trigger early pulse (override schedule)
//
// localStorage is the instant, always-available source of truth for "is a
// pulse due right now" (needed for e.g. a dashboard banner with no network
// round-trip); recordPulseSchedule/fetchPulseSchedule (schedulingService.ts)
// mirror it to Supabase best-effort, same convention as every other
// feature in this pass.

import { roadmapProgress } from "@/modules/roadmap/progress";
import { recordPulseSchedule, fetchPulseSchedule } from "./schedulingService";

const KEY = "edurance.pulse.schedule.v1";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
// Lowered from 5 to 3 (2026-08-01): with content this sparse on some
// board/grade combinations (e.g. CBSE Grade 10 has only 3 authored
// teaching concepts today), waiting for 5 completions meant most
// students could never reach the early trigger at all — 3 keeps the
// mechanism reachable without requiring every board/grade to have deep
// content coverage first.
const EARLY_TRIGGER_CONCEPT_COUNT = 3;

interface LocalSchedule {
  nextPulseDue: number;
  lastAttemptAt: number;
  lastAttemptType: "diagnostic" | "pulse";
}

function readLocal(): LocalSchedule | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalSchedule;
    if (!parsed || typeof parsed.nextPulseDue !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeLocal(schedule: LocalSchedule) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(schedule));
  } catch {
    // ignore quota / private mode failures
  }
}

/** Call after every graded diagnostic OR pulse attempt. Schedules the next
 *  pulse for +7 days from now, regardless of which type just completed. */
export function scheduleNextPulse(
  attemptType: "diagnostic" | "pulse",
  now = Date.now(),
): void {
  const schedule: LocalSchedule = {
    nextPulseDue: now + SEVEN_DAYS_MS,
    lastAttemptAt: now,
    lastAttemptType: attemptType,
  };
  writeLocal(schedule);
  void recordPulseSchedule(schedule);
}

/** Reconciles the local cache with Supabase, same cache-first pattern as
 *  mriStorage.loadLatestMRI. Returns the cached value immediately if one
 *  exists; the remote value (if different/newer) arrives via `onRemote`. */
export async function loadPulseSchedule(options?: {
  onRemote?: (schedule: LocalSchedule | null) => void;
}): Promise<LocalSchedule | null> {
  const cached = readLocal();
  const remotePromise = fetchPulseSchedule().then((remote) => {
    if (remote) {
      writeLocal(remote);
      options?.onRemote?.(remote);
    }
    return remote;
  });
  if (cached) return cached;
  return remotePromise;
}

export interface PulseDueStatus {
  due: boolean;
  reason: "scheduled" | "early_mastery" | null;
  /** Concepts marked "Understood" since the schedule's last attempt —
   *  the early-trigger signal, independent of the 7-day clock. */
  conceptsCompletedSinceLastAttempt: number;
  nextPulseDue: number | null;
}

/** Pure decision function — given a (possibly null) schedule, is a pulse
 *  due right now? Early mastery trigger (3 concepts completed) always
 *  overrides the 7-day clock, per spec ("whichever comes first"). */
export function computePulseDueStatus(
  schedule: LocalSchedule | null,
  now = Date.now(),
): PulseDueStatus {
  const since = schedule?.lastAttemptAt ?? 0;
  const conceptsCompletedSinceLastAttempt = roadmapProgress
    .listCompleted()
    .filter((c) => c.completedAt > since).length;

  if (conceptsCompletedSinceLastAttempt >= EARLY_TRIGGER_CONCEPT_COUNT) {
    return {
      due: true,
      reason: "early_mastery",
      conceptsCompletedSinceLastAttempt,
      nextPulseDue: schedule?.nextPulseDue ?? null,
    };
  }

  if (!schedule) {
    // No diagnostic/pulse has ever been scheduled — nothing due yet; the
    // first diagnostic submission calls scheduleNextPulse() to start the clock.
    return { due: false, reason: null, conceptsCompletedSinceLastAttempt, nextPulseDue: null };
  }

  if (now >= schedule.nextPulseDue) {
    return {
      due: true,
      reason: "scheduled",
      conceptsCompletedSinceLastAttempt,
      nextPulseDue: schedule.nextPulseDue,
    };
  }

  return {
    due: false,
    reason: null,
    conceptsCompletedSinceLastAttempt,
    nextPulseDue: schedule.nextPulseDue,
  };
}
