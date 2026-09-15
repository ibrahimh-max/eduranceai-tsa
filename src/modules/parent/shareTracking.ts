// Last-teacher-share tracking — localStorage is the instant, always-
// available source of truth for "when was this last shared" (needed for
// an immediate "what's changed" computation with no network round-trip);
// shareTrackingService.ts mirrors it to Supabase best-effort, same
// cache-first convention as modules/pulse/scheduling.ts.

import { fetchTeacherShare, recordTeacherShare } from "./shareTrackingService";

const KEY = "edurance.parent.teacherShare.v1";

function readLocal(): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeLocal(at: number) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, String(at));
  } catch {
    // ignore quota / private mode failures
  }
}

/** Call whenever the parent generates/prints a teacher UPDATE (not the
 *  plain one-off "Share with Teacher" export, which stays a point-in-time
 *  snapshot and never touches this marker). */
export function recordTeacherShareNow(now = Date.now()): void {
  writeLocal(now);
  void recordTeacherShare(now);
}

/** Cache-first read, same pattern as loadPulseSchedule — returns the
 *  local value immediately if present; a newer remote value (e.g. from
 *  another device) arrives via `onRemote`. Null means no share has ever
 *  been recorded — the caller must not imply history that doesn't exist. */
export async function loadLastTeacherShareAt(options?: {
  onRemote?: (at: number | null) => void;
}): Promise<number | null> {
  const cached = readLocal();
  const remotePromise = fetchTeacherShare().then((remote) => {
    if (remote !== null) {
      writeLocal(remote);
      options?.onRemote?.(remote);
    }
    return remote;
  });
  if (cached !== null) return cached;
  return remotePromise;
}
