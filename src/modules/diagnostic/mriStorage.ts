// Learning MRI storage — persists a generated LearningMRI so the
// Report screen can render it after diagnostic submission. UI-only
// concern: no scoring, no evaluation, no AI.

import type { DiagnosticSubject } from "./bank";
import type { LearningMRI } from "./mri";

const KEY = "edurance.mri.v1";

export interface MRIEnvelope {
  mri: LearningMRI;
  subjectNames: Record<string, string>;
  savedAt: number;
}

export function saveMRI(mri: LearningMRI, subjects: DiagnosticSubject[]): void {
  if (typeof window === "undefined") return;
  const subjectNames: Record<string, string> = {};
  for (const s of subjects) subjectNames[s.id] = s.name;
  const envelope: MRIEnvelope = { mri, subjectNames, savedAt: Date.now() };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(envelope));
  } catch {
    /* ignore */
  }
}

export function loadMRI(): MRIEnvelope | null {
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

export function clearMRI(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(KEY);
}
