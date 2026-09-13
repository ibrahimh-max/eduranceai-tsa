import type { AdaptiveActivityType, AssistanceLevel, AttemptOutcome } from "./types";

// V1 engineering hypotheses. They are centralized so real learner data and
// curriculum review can tune them without hunting through UI components.
export const MASTERY_BANDS = {
  needsSupportMax: 29,
  developingMax: 59,
  practisingMax: 79,
  strongMax: 89,
} as const;

export const INITIAL_MASTERY_SCORE = 40;
export const EVIDENCE_FOR_FULL_CONFIDENCE = 10;
export const MIN_EVIDENCE_TO_ADVANCE_BY_MASTERY = 3;
export const ADVANCEMENT_MASTERY_SCORE = 80;
export const WEAK_MASTERY_SCORE = 60;
export const PREREQUISITE_MASTERY_SCORE = 30;
export const MIN_PREREQUISITE_EVIDENCE = 1;
export const REPEATED_NO_PROGRESS_COUNT = 3;
export const CONFUSION_MIN_EVIDENCE = 2;
export const CONFUSION_RESOLUTION_SUCCESSES = 3;
export const CONFUSION_THRESHOLDS = Object.freeze({
  minimumEvidence: CONFUSION_MIN_EVIDENCE,
  confirmedEvidence: 3,
  confidenceEvidence: 3,
  recoveryConfidenceReduction: 0.25,
  resolutionSuccesses: CONFUSION_RESOLUTION_SUCCESSES,
  highSeverityEvidence: 5,
  recentResolutionWindowMs: 30 * 24 * 60 * 60 * 1000,
  recentEvidenceLimit: 8,
});
export const MAX_REMEDIATION_ATTEMPTS_PER_CONFUSION = 5;
export const DISCRIMINATION_SUCCESS_DELTA = 2;
export const DISCRIMINATION_INCORRECT_DELTA = -1;
export const MAX_LOCAL_HISTORY = 120;

export const OUTCOME_BASE_DELTA: Record<AttemptOutcome, number> = {
  independent_success: 8,
  assisted_success: 2,
  retry_success: 4,
  incorrect: -6,
  fallback_completed: 0,
  unmeasured: 0,
  technical_failure: 0,
};

export const ASSISTANCE_MULTIPLIER: Record<AssistanceLevel, number> = {
  none: 1,
  retry: 0.75,
  hint: 0.6,
  demonstration: 0.25,
  full_support: 0,
};

export interface SpeedExpectation {
  fastAtOrBelowMs: number;
  slowAboveMs: number;
  maximumAdjustment: number;
}

export const SPEED_EXPECTATIONS: Partial<Record<AdaptiveActivityType, SpeedExpectation>> = {
  reading_pronunciation: {
    fastAtOrBelowMs: 5_000,
    slowAboveMs: 8_000,
    maximumAdjustment: 1.5,
  },
  listen_and_repeat: { fastAtOrBelowMs: 5_000, slowAboveMs: 8_000, maximumAdjustment: 1.5 },
  speak_symbol: { fastAtOrBelowMs: 5_000, slowAboveMs: 8_000, maximumAdjustment: 1.5 },
  blend_word: { fastAtOrBelowMs: 7_000, slowAboveMs: 12_000, maximumAdjustment: 1.5 },
  speak_word: { fastAtOrBelowMs: 6_000, slowAboveMs: 10_000, maximumAdjustment: 1.5 },
  simple_sentence_reading: { fastAtOrBelowMs: 12_000, slowAboveMs: 20_000, maximumAdjustment: 1.5 },
  reading_discrimination: undefined,
  // Writing time varies strongly with glyph and motor development. It is
  // recorded in V1 but intentionally does not affect mastery yet.
  writing_trace: undefined,
};
