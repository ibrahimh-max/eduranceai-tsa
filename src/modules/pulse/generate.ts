// Weekly Pulse Check generation — EDURANCE.md Section 4.9 `GET
// /pulse/generate/:userId`. Client-side, like the diagnostic's own
// question selection (buildOrder in engineV2.ts) — the question bank is
// already bundled client-side, and picking which questions to show isn't
// an adversarial-user concern the way the speed-run timing gate is (that
// one stays server-side, see diagnostic-validation.functions.ts).
//
//   8 questions from concepts worked on in the last 7 days
//   2 spaced-repetition questions from concepts touched ~14 days ago
//   Different questions than the diagnostic already served, where the
//     bank has an alternative
//   <8 concepts touched -> fill from the highest-priority untouched weak
//     concepts, noted in the response

import { getQuestionRepository } from "@/modules/diagnostic/repository";
import type { DiagnosticQuestion } from "@/modules/diagnostic/bank";
import type { LearningMRI } from "@/modules/diagnostic/mri";
import { roadmapProgress } from "@/modules/roadmap/progress";
import { servedQuestions } from "./servedQuestions";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
// Spaced-repetition window: centered on 14 days, wide enough that a
// student who checks in a little early/late from their weekly cadence
// still has candidates.
const SPACED_WINDOW_MIN_MS = 10 * 24 * 60 * 60 * 1000;
const SPACED_WINDOW_MAX_MS = 18 * 24 * 60 * 60 * 1000;

const RECENT_SLOT_COUNT = 8;
const SPACED_SLOT_COUNT = 2;

export type PulseConceptRole = "recent" | "spaced_repetition" | "fallback_weak";

export interface PulseConceptSlot {
  subject: string;
  concept: string;
  role: PulseConceptRole;
}

export interface PulseQuestionSlot extends PulseConceptSlot {
  question: DiagnosticQuestion;
  /** True when the bank had no unserved alternative for this concept, so
   *  the same question the student saw before had to be reused. */
  reused: boolean;
}

export interface PulseSet {
  slots: PulseQuestionSlot[];
  filledFromWeak: boolean;
  /** Plain-English note about any fallback that occurred — surfaced in
   *  the pulse UI and admin tooling rather than silently absorbed. */
  note?: string;
}

function keyOf(c: { subject: string; concept: string }): string {
  return `${c.subject}::${c.concept}`;
}

export interface PulseConceptSelection {
  recent: PulseConceptSlot[];
  spaced: PulseConceptSlot[];
  filledFromWeak: boolean;
}

/** Pure — selects which (subject, concept) pairs the pulse should test.
 *  Exported separately from question-picking so it's unit-testable and
 *  reusable without touching the question bank. */
export function selectPulseConcepts(mri: LearningMRI, now = Date.now()): PulseConceptSelection {
  const board = mri.student_summary.board;
  const completed = roadmapProgress
    .listCompleted()
    .filter((c) => (c.board || "").toLowerCase() === (board ?? "").toLowerCase());

  const completedRecent = completed.filter((c) => now - c.completedAt <= SEVEN_DAYS_MS);
  const completedSpaced = completed.filter((c) => {
    const age = now - c.completedAt;
    return age >= SPACED_WINDOW_MIN_MS && age <= SPACED_WINDOW_MAX_MS;
  });

  const completedKeys = new Set(completed.map(keyOf));
  // "In progress" — active on the roadmap (still below mastery) and not
  // yet marked complete. The roadmap's own priority order doubles as a
  // recency proxy: it's regenerated from the latest MRI every time.
  const inProgress: PulseConceptSlot[] = mri.priority_concepts
    .filter((p) => !completedKeys.has(`${p.subject}::${p.concept}`))
    .map((p) => ({ subject: p.subject, concept: p.concept, role: "recent" as const }));

  // ---- recent pool (8 slots) ----
  const recentSeen = new Set<string>();
  const recentPool: PulseConceptSlot[] = [];
  for (const c of [
    ...completedRecent.map((c) => ({ subject: c.subject, concept: c.concept, role: "recent" as const })),
    ...inProgress,
  ]) {
    const k = keyOf(c);
    if (recentSeen.has(k)) continue;
    recentSeen.add(k);
    recentPool.push(c);
  }

  const recent = recentPool.slice(0, RECENT_SLOT_COUNT);
  let filledFromWeak = false;
  if (recent.length < RECENT_SLOT_COUNT) {
    filledFromWeak = true;
    const used = new Set(recent.map(keyOf));
    for (const p of mri.priority_concepts) {
      if (recent.length >= RECENT_SLOT_COUNT) break;
      const k = `${p.subject}::${p.concept}`;
      if (used.has(k)) continue;
      used.add(k);
      recent.push({ subject: p.subject, concept: p.concept, role: "fallback_weak" });
    }
  }

  // ---- spaced-repetition pool (2 slots) ----
  const usedAll = new Set(recent.map(keyOf));
  const spaced: PulseConceptSlot[] = completedSpaced
    .map((c) => ({ subject: c.subject, concept: c.concept, role: "spaced_repetition" as const }))
    .filter((c) => !usedAll.has(keyOf(c)))
    .slice(0, SPACED_SLOT_COUNT);
  spaced.forEach((c) => usedAll.add(keyOf(c)));

  if (spaced.length < SPACED_SLOT_COUNT) {
    // No concept sits in the ~14-day window — fall back to the oldest
    // completed concept not already used, still "spaced repetition" in
    // spirit even if the gap isn't exactly 14 days.
    const olderCompleted = [...completed]
      .filter((c) => !usedAll.has(keyOf(c)))
      .sort((a, b) => a.completedAt - b.completedAt);
    for (const c of olderCompleted) {
      if (spaced.length >= SPACED_SLOT_COUNT) break;
      const k = keyOf(c);
      if (usedAll.has(k)) continue;
      usedAll.add(k);
      spaced.push({ subject: c.subject, concept: c.concept, role: "spaced_repetition" });
    }
  }
  if (spaced.length < SPACED_SLOT_COUNT) {
    for (const p of mri.priority_concepts) {
      if (spaced.length >= SPACED_SLOT_COUNT) break;
      const k = `${p.subject}::${p.concept}`;
      if (usedAll.has(k)) continue;
      usedAll.add(k);
      spaced.push({ subject: p.subject, concept: p.concept, role: "spaced_repetition" });
      filledFromWeak = true;
    }
  }

  return { recent, spaced, filledFromWeak };
}

/** Picks one question per selected concept from the live bank, preferring
 *  one the student hasn't already been served. Concepts with zero bank
 *  questions are dropped (can't test what doesn't exist); concepts where
 *  every question has already been served reuse one rather than skipping
 *  the concept entirely, flagged via `reused`. */
export async function generatePulseSet(mri: LearningMRI): Promise<PulseSet> {
  const board = mri.student_summary.board;
  const grade = mri.student_summary.grade;
  if (!board || !grade) {
    return { slots: [], filledFromWeak: false, note: "Missing board/grade — cannot generate a pulse." };
  }

  const { recent, spaced, filledFromWeak } = selectPulseConcepts(mri);
  const chosen = [...recent, ...spaced];

  const bank = await getQuestionRepository().load({ board, grade });
  const excluded = servedQuestions.getAll();

  const slots: PulseQuestionSlot[] = [];
  let anyReused = false;
  for (const slot of chosen) {
    const candidates = bank.questions.filter(
      (q) => q.subject === slot.subject && q.concept === slot.concept,
    );
    if (candidates.length === 0) continue;
    const fresh = candidates.filter((q) => !excluded.has(q.question_id));
    const reused = fresh.length === 0;
    if (reused) anyReused = true;
    const pool = reused ? candidates : fresh;
    const question = pool[Math.floor(Math.random() * pool.length)];
    slots.push({ ...slot, question, reused });
  }

  const notes: string[] = [];
  if (filledFromWeak) {
    notes.push(
      "Fewer than 8 concepts were touched in the last 7 days — filled remaining slots with the highest-priority untouched weak concepts.",
    );
  }
  if (anyReused) {
    notes.push(
      "Some concepts have only one authored question in the bank, so this pulse reuses it rather than skipping the concept.",
    );
  }

  return { slots, filledFromWeak, note: notes.length > 0 ? notes.join(" ") : undefined };
}
