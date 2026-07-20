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

const KEY = "edurance.mri.v1";
const TABLE = "learning_mri_reports";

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

function writeCache(env: MRIEnvelope): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(env));
  } catch {
    /* ignore */
  }
}

function readCache(): MRIEnvelope | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MRIEnvelope;
    if (!parsed || !parsed.mri) return null;
    return parsed;
  } catch {
    return null;
  }
}

// Synchronous cache accessor — kept for fast first render.
export function loadMRI(): MRIEnvelope | null {
  return readCache();
}

export function clearMRI(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(KEY);
}

// ---------- Remote (Supabase) ----------

async function currentUserId(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getUser();
    return data.user?.id ?? null;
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
  writeCache(envelope);

  const uid = await currentUserId();
  if (!uid) return;
  try {
    const { error } = await supabase.from(TABLE).insert({
      user_id: uid,
      mri,
      subject_names: subjectNames,
      generated_at: new Date(envelope.savedAt).toISOString(),
    });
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
      .limit(1)
      .maybeSingle();
    if (error) {
      if (import.meta.env.DEV) console.warn("[mri] remote load failed", error.message);
      return null;
    }
    if (!data) return null;
    const row = data as Row;
    const envelope: MRIEnvelope = {
      mri: row.mri,
      subjectNames: row.subject_names ?? {},
      savedAt: new Date(row.generated_at).getTime(),
    };
    writeCache(envelope);
    return envelope;
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[mri] remote load error", err);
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
  const cached = readCache();
  const remotePromise = fetchLatestMRI().then((remote) => {
    if (remote && options?.onRemote) options.onRemote(remote);
    return remote;
  });
  if (cached) return cached;
  return remotePromise;
}
