// Weekly Pulse Check — before/after merge. EDURANCE.md Section 4.9
// `POST /pulse/submit`'s "Generate before/after comparison" + "Update:
// Report card / Roadmap" steps.
//
// Deliberately reuses deriveFromConceptAnalysis (mri.ts) rather than a
// parallel scorer — the same function that turns concept_analysis into
// priority_concepts/strengths/weaknesses/inferred_gaps/readiness during
// normal MRI generation runs again here on the patched concept set.
//
// subject_analysis / tier_analysis are intentionally left exactly as the
// baseline's: a 10-question pulse retests specific CONCEPTS, not whole
// subjects, so subject-wide percentages should keep reflecting the full
// diagnostic rather than being skewed by a spot check.

import type { DiagnosticEvaluation } from "@/modules/diagnostic/evaluation";
import {
  deriveFromConceptAnalysis,
  type ConceptAnalysisEntry,
  type LearningMRI,
  type PulseConceptResult,
  type PulseInfo,
} from "@/modules/diagnostic/mri";
import { getConceptInfo, cleanConceptNameForSentence } from "@/modules/diagnostic/conceptDictionary";
import { moderateOrFallback } from "@/modules/shared/moderateOrFallback";
import type { PulseQuestionSlot } from "./generate";

/** Proposed mastery threshold (EDURANCE.md Section 3.8/4.9 leaves this
 *  open — "propose one, I'd suggest 75%"). A concept crossing this on the
 *  pulse retest is marked complete and drops out of the active roadmap. */
export const PULSE_MASTERY_THRESHOLD = 75;

export interface PulseMergeResult {
  mri: LearningMRI;
  pulseInfo: PulseInfo;
}

function buildPulseSummarySentence(
  studentName: string,
  results: PulseConceptResult[],
  strongest: PulseConceptResult | null,
): string {
  if (results.length === 0) {
    return "No pulse results to summarize this week.";
  }

  if (!strongest) {
    // Nothing improved — be honest about it rather than manufacturing a win.
    const weakest = [...results].sort((a, b) => a.after - b.after)[0];
    const info = getConceptInfo(weakest.concept, weakest.subject);
    const name = cleanConceptNameForSentence(info.name);
    const raw = `${studentName} is still building confidence in ${name} this week (${weakest.after}%) — keep practising.`;
    const fallback = `${studentName} is still working on this week's concepts — keep practising.`;
    return moderateOrFallback(raw, info.name, weakest.concept, fallback, [weakest.after]);
  }

  const info = getConceptInfo(strongest.concept, strongest.subject);
  const name = cleanConceptNameForSentence(info.name);

  const stillWeak = results
    .filter((r) => r.concept !== strongest.concept && r.after < PULSE_MASTERY_THRESHOLD)
    .sort((a, b) => a.after - b.after)[0];

  let raw: string;
  const percentagesCited = [strongest.before, strongest.after];
  if (stillWeak) {
    const weakInfo = getConceptInfo(stillWeak.concept, stillWeak.subject);
    const weakName = cleanConceptNameForSentence(weakInfo.name);
    raw = `${studentName} improved most in ${name} this week, moving from ${strongest.before}% to ${strongest.after}%. ${weakName} still needs attention.`;
  } else {
    raw = `${studentName} improved most in ${name} this week, moving from ${strongest.before}% to ${strongest.after}%.`;
  }

  const fallback = `${studentName} made progress this week, especially in ${name}.`;
  return moderateOrFallback(raw, info.name, strongest.concept, fallback, percentagesCited);
}

/**
 * Patches `baseline` with the pulse's fresh per-concept results and
 * re-derives priority/strengths/weaknesses/inferred-gaps/readiness from
 * the patched set. Returns a brand-new LearningMRI ready to hand to
 * `saveMRI()` (which always INSERTs, preserving `baseline` as the
 * "before" row `fetchPreviousMRI()` will return).
 */
export function mergePulseIntoMRI(
  baseline: LearningMRI,
  pulseEvaluation: DiagnosticEvaluation,
  slots: PulseQuestionSlot[],
  studentName: string,
  filledFromWeak: boolean,
  now = Date.now(),
): PulseMergeResult {
  const board = baseline.student_summary.board;

  const reusedByKey = new Map<string, boolean>();
  for (const slot of slots) reusedByKey.set(`${slot.subject}::${slot.concept}`, slot.reused);

  const patchedConcepts: ConceptAnalysisEntry[] = baseline.concept_analysis.map((c) => ({ ...c }));
  const patchedByKey = new Map(patchedConcepts.map((c) => [`${c.subject}::${c.concept}`, c]));

  const conceptResults: PulseConceptResult[] = [];

  for (const pulseConcept of pulseEvaluation.concepts) {
    if (pulseConcept.attempted === 0) continue; // skipped in the pulse itself — no fresh signal
    const key = `${pulseConcept.subject}::${pulseConcept.concept}`;
    const existing = patchedByKey.get(key);
    const before = existing?.accuracy ?? 0;
    const after = pulseConcept.accuracy;

    const patched: ConceptAnalysisEntry = {
      concept: pulseConcept.concept,
      subject: pulseConcept.subject,
      attempted: pulseConcept.attempted,
      correct: pulseConcept.correct,
      incorrect: pulseConcept.incorrect,
      accuracy: pulseConcept.accuracy,
      difficulty: existing?.difficulty ?? null,
      bloom_level: existing?.bloom_level ?? null,
      tier: existing?.tier ?? null,
      topMisconception: pulseConcept.topMisconception,
    };
    if (existing) {
      Object.assign(existing, patched);
    } else {
      patchedConcepts.push(patched);
      patchedByKey.set(key, patched);
    }

    conceptResults.push({
      concept: pulseConcept.concept,
      subject: pulseConcept.subject,
      before,
      after,
      delta: after - before,
      crossedMastery: after >= PULSE_MASTERY_THRESHOLD,
      reusedQuestion: reusedByKey.get(key) ?? false,
    });
  }

  patchedConcepts.sort((a, b) => {
    if (a.accuracy !== b.accuracy) return a.accuracy - b.accuracy;
    if (b.incorrect !== a.incorrect) return b.incorrect - a.incorrect;
    return a.concept.localeCompare(b.concept);
  });

  const { priority_concepts, strengths, weaknesses, inferred_gaps, readiness } =
    deriveFromConceptAnalysis(
      patchedConcepts,
      baseline.subject_analysis,
      baseline.tier_analysis,
      board,
      baseline.metadata.config,
    );

  // Single largest positive delta only — never every improved concept.
  let strongest: PulseConceptResult | null = null;
  for (const r of conceptResults) {
    if (r.delta <= 0) continue;
    if (!strongest || r.delta > strongest.delta) strongest = r;
  }

  const summarySentence = buildPulseSummarySentence(studentName, conceptResults, strongest);

  const pulseInfo: PulseInfo = {
    attemptedAt: now,
    concepts: conceptResults,
    strongestImprovementConcept: strongest?.concept ?? null,
    strongestImprovementSubject: strongest?.subject ?? null,
    filledFromWeak,
    summarySentence,
  };

  const mri: LearningMRI = {
    ...baseline,
    concept_analysis: patchedConcepts,
    priority_concepts,
    strengths,
    weaknesses,
    inferred_gaps,
    readiness,
    metadata: { ...baseline.metadata, generatedAt: now },
    pulseInfo,
  };

  return { mri, pulseInfo };
}
