// Learning MRI storage.
//
// Source of truth: Supabase table `public.learning_mri_reports` (per user).
// localStorage is kept ONLY as a per-tab cache so the Report screen renders
// instantly on refresh without waiting for the network round-trip.
//
// SQL for the Supabase table lives in `docs/phase-3d-mri-persistence.md`.
// If the table does not yet exist, remote save/load fail silently and the
// app falls back to the local cache — the diagnostic flow keeps working.

import { supabase } from "@/integrations/supabase/client";
import type { DiagnosticSubject } from "./bank";
import type { LearningMRI } from "./mri";

const TABLE = "learning_mri_reports";

function getCacheKey(userId: string) {
  return `edurance.mri.${userId}`;
}

export interface MRIEnvelope {
  mri: LearningMRI;
  subjectNames: Record<string, string>;
  savedAt: number;
}

interface Row {
  id: string;
  user_id: string;
  mri: LearningMRI;
  subject_names: Record<string, string>;
  generated_at: string;
}

// ---------- Local cache ----------

function writeCache(env: MRIEnvelope, userId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(getCacheKey(userId), JSON.stringify(env));
  } catch {
    /* ignore */
  }
}

function readCache(userId: string): MRIEnvelope | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(getCacheKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MRIEnvelope;
    if (!parsed || !parsed.mri) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getSyncUserId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem("edurance.auth");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.user?.id) return parsed.user.id;
    }
  } catch {
    // ignore
  }
  return window.localStorage.getItem("edurance.last_uid");
}

// Synchronous cache accessor — kept for fast first render.
export function loadMRI(): MRIEnvelope | null {
  const uid = getSyncUserId();
  if (!uid) return null;
  return readCache(uid);
}

export function clearMRI(): void {
  if (typeof window === "undefined") return;
  const uid = getSyncUserId();
  if (uid) {
    window.localStorage.removeItem(getCacheKey(uid));
  }
}

// ---------- Remote (Supabase) ----------

async function currentUserId(): Promise<string | null> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return user?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * Persist the MRI to Supabase (source of truth) and refresh the local cache.
 * Falls back to cache-only if the user isn't signed in or the table is
 * missing — never throws to callers.
 */
export async function saveMRI(
  mri: LearningMRI,
  subjects: DiagnosticSubject[],
): Promise<void> {
  const subjectNames: Record<string, string> = {};
  for (const s of subjects) subjectNames[s.id] = s.name;
  const envelope: MRIEnvelope = { mri, subjectNames, savedAt: Date.now() };

  const uid = await currentUserId();
  if (!uid) return;
  
  writeCache(envelope, uid);

  try {
    const payload = {
      user_id: uid,
      mri,
      subject_names: subjectNames,
      generated_at: new Date(envelope.savedAt).toISOString(),
    };

    // ALWAYS INSERT to preserve history!
    const { error } = await supabase.from(TABLE).insert(payload);
    if (error && import.meta.env.DEV) {
      console.warn("[mri] remote save failed", error.message);
    }
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[mri] remote save error", err);
  }
}

/**
 * Fetch the latest MRI for the signed-in user from Supabase. Updates the
 * local cache on success. Returns null if none exists or the request fails.
 */
export async function fetchLatestMRI(): Promise<MRIEnvelope | null> {
  const uid = await currentUserId();
  if (!uid) return null;
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select("*")
      .eq("user_id", uid)
      .order("generated_at", { ascending: false })
      .limit(1);
    if (error) {
      if (import.meta.env.DEV) console.warn("[mri] remote load failed", error.message);
      return null;
    }
    if (!data || data.length === 0) return null;
    const row = data[0] as Row;
    const envelope: MRIEnvelope = {
      mri: row.mri,
      subjectNames: row.subject_names ?? {},
      savedAt: new Date(row.generated_at).getTime(),
    };
    writeCache(envelope, uid);
    return envelope;
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[mri] remote load error", err);
    return null;
  }
}

/**
 * Fetch the second-most-recent MRI for the signed-in user from Supabase to construct the trajectory.
 */
export async function fetchPreviousMRI(): Promise<MRIEnvelope | null> {
  const uid = await currentUserId();
  if (!uid) return null;
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select("*")
      .eq("user_id", uid)
      .order("generated_at", { ascending: false })
      .limit(2);
    if (error) {
      if (import.meta.env.DEV) console.warn("[mri] remote history load failed", error.message);
      return null;
    }
    if (!data || data.length < 2) return null;
    // index 1 is the second most recent row
    const row = data[1] as Row;
    return {
      mri: row.mri,
      subjectNames: row.subject_names ?? {},
      savedAt: new Date(row.generated_at).getTime(),
    };
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[mri] remote history load error", err);
    return null;
  }
}

/**
 * Cache-first, remote-refresh loader. Returns the cached envelope
 * immediately when available and then reconciles with Supabase in the
 * background. Callers pass `onRemote` to receive the reconciled value.
 */
export async function loadLatestMRI(options?: {
  onRemote?: (env: MRIEnvelope | null) => void;
}): Promise<MRIEnvelope | null> {
  const uid = getSyncUserId();
  const cached = uid ? readCache(uid) : null;
  const remotePromise = fetchLatestMRI().then((remote) => {
    if (remote && options?.onRemote) options.onRemote(remote);
    return remote;
  });
  if (cached) return cached;
  return remotePromise;
}
