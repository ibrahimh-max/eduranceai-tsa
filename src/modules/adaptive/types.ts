export type LearningDomain = "reading" | "writing" | "math";

export type AssistanceLevel = "none" | "retry" | "hint" | "demonstration" | "full_support";

export type AttemptOutcome =
  | "independent_success"
  | "assisted_success"
  | "retry_success"
  | "incorrect"
  | "fallback_completed"
  | "unmeasured"
  | "technical_failure";

export type AttemptCategory =
  | "learning"
  | "review"
  | "remediation"
  | "prerequisite"
  | "assessment"
  | "manual_fallback"
  | "technical_failure"
  | "aborted";

export type AttemptEvidenceKind = "positive" | "assisted_positive" | "negative" | "neutral";

export interface AttemptEvidenceClassification {
  kind: AttemptEvidenceKind;
  /** Relative evidence quality used for confidence, not a mastery-score delta. */
  weight: number;
  independent: boolean;
  measurable: boolean;
  affectsMastery: boolean;
  affectsConfusion: boolean;
  affectsReview: boolean;
  valid: boolean;
  reason: string;
}

/**
 * Context common to every domain. It is stored inside the existing metadata
 * JSON so persisted V1 rows remain backwards-compatible.
 */
export interface AttemptTrackingMetadata {
  category?: AttemptCategory;
  conceptId?: string;
  activityId?: string;
  contentId?: string;
  sessionId?: string;
  technicalFailureReason?: string;
  /** Canonical learner-response skill for domain-agnostic confusion evidence. */
  confusedWithSkillId?: CanonicalSkillId;
  /** Optional authored context; it does not alter evidence classification. */
  confusionContext?: string;
  /** Skills exercised by a generic discrimination/recovery activity. */
  confusionTargetSkillIds?: readonly [CanonicalSkillId, CanonicalSkillId];
}

export type ReadingActivityType =
  | "reading_pronunciation"
  | "reading_discrimination"
  | "listen_and_repeat"
  | "speak_symbol"
  | "choose_symbol"
  | "choose_sound"
  | "blend_word"
  | "speak_word"
  | "word_choice"
  | "simple_sentence_reading";
export type WritingActivityType =
  | "writing_trace"
  | "writing_faded_guide"
  | "writing_guided_formation"
  | "writing_independent_formation"
  | "writing_word_copy";
export type MathActivityType = `math_${string}`;
export type AdaptiveActivityType = ReadingActivityType | WritingActivityType | MathActivityType;

export type ReadingSkillId =
  | `reading.letter.uppercase.${string}`
  | `reading.letter.lowercase.${string}`
  | `reading.number.${number}`
  | `reading.word.cvc.${string}`
  | `reading.sound.${string}`
  | `reading.blend.${string}`
  | `reading.word.${string}`
  | `reading.fluency.${string}`;

export type WritingSkillId =
  | `writing.letter.uppercase.${string}`
  | `writing.letter.lowercase.${string}`
  | `writing.number.${number}`
  | `writing.word.${string}`;

export type MathSkillId = `math.${string}`;
export type CanonicalSkillId = ReadingSkillId | WritingSkillId | MathSkillId;

export interface ReadingPronunciationAttemptMetadata extends AttemptTrackingMetadata {
  kind: "reading";
  expectedText: string;
  transcript: string | null;
  matchType: "match" | "close" | "no_match" | "unmeasured";
  /** "sarvam" is kept for historical rows recorded before the 2026-09-21
   *  Groq migration — never write it for a new attempt. */
  provider: "groq" | "sarvam" | "manual";
  confusedWithSkillId?: ReadingSkillId;
  technicalFailureReason?: "microphone" | "transcription" | "encoding" | "not_heard" | "unknown";
  activityId?: string;
  learningLevel?:
    | "symbol_recognition"
    | "letter_sound"
    | "simple_blending"
    | "word_recognition"
    | "early_fluency";
}

export interface ReadingDiscriminationAttemptMetadata extends AttemptTrackingMetadata {
  kind: "reading_discrimination";
  activityId: string;
  prompt: string;
  choices: readonly [string, string];
  selectedChoice: string;
  correctChoice: string;
  targetSkillIds: readonly [ReadingSkillId, ReadingSkillId];
}

export type ReadingAttemptMetadata =
  ReadingPronunciationAttemptMetadata | ReadingDiscriminationAttemptMetadata;

export interface WritingAttemptMetadata extends AttemptTrackingMetadata {
  kind: "writing";
  containmentScore: number | null;
  coverageScore: number | null;
  strokeCount: number | null;
  usedDemonstration: boolean;
  activityId?: string;
  supportLevel?: "trace" | "faded" | "guided" | "independent" | "word_copy";
  copiedText?: string;
}

export interface MathAttemptMetadata extends AttemptTrackingMetadata {
  kind: "math";
  /** Which of the two Number Recognition & Counting interaction modes
   *  produced this attempt. Optional (unlike Reading/Writing's discriminant
   *  fields) because MathAttemptMetadata is deliberately kept generic for
   *  any future Math sub-domain, not just Number Recognition & Counting —
   *  see mastery/model.test.ts's "replays Math attempt history using the
   *  existing generic scoring rules" and confusion.test.ts's "domain-agnostic
   *  integration" tests, both of which construct valid math attempts with
   *  no fields beyond `kind: "math"`. */
  responseMode?: "spoken" | "tap";
  /** The canonical correct answer as a plain numeral string, either mode. */
  expectedAnswer?: string;
  /** Tap mode: the numeral the child tapped. */
  selectedAnswer?: string;
  /** Spoken mode: same evidentiary shape as ReadingPronunciationAttemptMetadata. */
  transcript?: string | null;
  matchType?: "match" | "close" | "no_match" | "unmeasured";
  /** "sarvam" is kept for historical rows recorded before the 2026-09-21
   *  Groq migration — never write it for a new attempt. */
  provider?: "groq" | "sarvam" | "manual";
  technicalFailureReason?: "microphone" | "transcription" | "encoding" | "not_heard" | "unknown";
  activityId?: string;
  scaffoldLevel?: number;
  mistakeType?: string;
}

export interface LearningAttemptBase {
  id: string;
  studentId: string;
  skillId: CanonicalSkillId;
  domain: LearningDomain;
  activityType: AdaptiveActivityType;
  startedAt: string;
  completedAt: string;
  responseTimeMs: number | null;
  success: boolean | null;
  attemptNumber: number;
  assistanceLevel: AssistanceLevel;
  outcome: AttemptOutcome;
  createdAt: string;
}

export interface ReadingPronunciationLearningAttempt extends LearningAttemptBase {
  domain: "reading";
  activityType: Exclude<ReadingActivityType, "reading_discrimination">;
  skillId: ReadingSkillId;
  metadata: ReadingPronunciationAttemptMetadata;
}

export interface ReadingDiscriminationLearningAttempt extends LearningAttemptBase {
  domain: "reading";
  activityType: "reading_discrimination";
  skillId: ReadingSkillId;
  metadata: ReadingDiscriminationAttemptMetadata;
}

export interface WritingLearningAttempt extends LearningAttemptBase {
  domain: "writing";
  activityType: WritingActivityType;
  skillId: WritingSkillId;
  metadata: WritingAttemptMetadata;
}

export interface MathLearningAttempt extends LearningAttemptBase {
  domain: "math";
  activityType: MathActivityType;
  skillId: MathSkillId;
  metadata: MathAttemptMetadata;
}

export type ReadingLearningAttempt =
  ReadingPronunciationLearningAttempt | ReadingDiscriminationLearningAttempt;
export type LearningAttempt = ReadingLearningAttempt | WritingLearningAttempt | MathLearningAttempt;
export type ReadingPronunciationLearningAttemptDraft = Omit<
  ReadingPronunciationLearningAttempt,
  "id" | "studentId" | "createdAt"
>;
export type ReadingDiscriminationLearningAttemptDraft = Omit<
  ReadingDiscriminationLearningAttempt,
  "id" | "studentId" | "createdAt"
>;
export type ReadingLearningAttemptDraft =
  ReadingPronunciationLearningAttemptDraft | ReadingDiscriminationLearningAttemptDraft;
export type WritingLearningAttemptDraft = Omit<
  WritingLearningAttempt,
  "id" | "studentId" | "createdAt"
>;
export type MathLearningAttemptDraft = Omit<MathLearningAttempt, "id" | "studentId" | "createdAt">;
export type LearningAttemptDraft =
  ReadingLearningAttemptDraft | WritingLearningAttemptDraft | MathLearningAttemptDraft;

export type MasteryBand = "needs_support" | "developing" | "practising" | "strong" | "mastered";

export interface StudentSkillMastery {
  studentId: string;
  skillId: CanonicalSkillId;
  domain: LearningDomain;
  masteryScore: number;
  attemptCount: number;
  successfulAttemptCount: number;
  evidenceCount: number;
  confidence: number;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  updatedAt: string;
}

export interface MasteryGroupSummary {
  groupId: string;
  masteryScore: number | null;
  confidence: number;
  observedItems: number;
  totalItems: number;
  band: MasteryBand | "unknown";
}

export interface AdaptiveCandidate {
  activityId: string;
  skillId: CanonicalSkillId;
  domain: LearningDomain;
  activityType: AdaptiveActivityType;
  order: number;
  difficulty: number;
  conceptId?: string;
  contentType?: string;
  sequenceIndex?: number;
  prerequisiteIds?: CanonicalSkillId[];
  reviewEligible?: boolean;
  remediationEligible?: boolean;
  sessionCompatibility?: SelectionMode[];
  kind?: "practice" | "discrimination";
  targetSkillIds?: CanonicalSkillId[];
}

export interface DiscriminationActivity {
  id: string;
  type: "discrimination";
  targetSkillIds: readonly [ReadingSkillId, ReadingSkillId];
  prompt: string;
  choices: readonly [string, string];
  correctChoice: string;
  domain: "reading";
  order: number;
}

export interface SkillPrerequisite {
  skillId: CanonicalSkillId;
  prerequisiteSkillIds: CanonicalSkillId[];
}

export type ConfusionState = "isolated" | "emerging" | "confirmed" | "improving" | "resolved";
export type ConfusionSeverity = "low" | "moderate" | "high";

export interface ConfusionEvidenceReference {
  attemptId: string;
  occurredAt: string;
  kind: "incorrect" | "recovery";
}

export interface ConfusionSignal {
  sourceSkillId: CanonicalSkillId;
  confusedWithSkillId: CanonicalSkillId;
  domain: LearningDomain;
  conceptId?: string;
  context?: string;
  state: ConfusionState;
  severity: ConfusionSeverity;
  confidence: number;
  skillIds: readonly [CanonicalSkillId, CanonicalSkillId];
  evidenceCount: number;
  incorrectCount: number;
  recoveryCount: number;
  firstObservedAt: string;
  lastObservedAt: string;
  lastUpdatedAt: string;
  resolvedAt: string | null;
  active: boolean;
  resolved: boolean;
  recurring: boolean;
  recurrenceCount: number;
  recentlyResolved: boolean;
  recentEvidence: readonly ConfusionEvidenceReference[];
  remediation: {
    targetSkillIds: readonly [CanonicalSkillId, CanonicalSkillId];
    activityIds: readonly string[];
  };
  reason: string;
}

export type SelectionMode =
  "SEQUENTIAL" | "ADAPTIVE" | "REVIEW" | "REMEDIATION" | "PREREQUISITE" | "MIXED";

export type SelectionReason =
  | "sequential_next"
  | "active_remediation"
  | "prerequisite_gap"
  | "overdue_review"
  | "weak_mastery"
  | "low_confidence"
  | "new_learning_ready"
  | "recent_failure"
  | "fallback_static_order";

export type SelectionSignal =
  | "active_confusion"
  | "unmet_prerequisite"
  | "relearning_review"
  | "overdue_review"
  | "due_review"
  | "due_soon_review"
  | "weak_effective_mastery"
  | "low_confidence"
  | "declining_trend"
  | "improving_trend"
  | "repeated_recent_failure"
  | "assisted_success"
  | "slow_response"
  | "recent_success"
  | "session_progression"
  | "new_learning"
  | "recent_item_penalty"
  | "same_skill_cooldown"
  | "review_quota"
  | "remediation_quota";

export interface SelectionSessionPolicy {
  preserveSequence: boolean;
  allowReviewInterruptions: boolean;
  allowRemediationInterruptions: boolean;
  allowPrerequisiteInterruptions: boolean;
  maxReviewFrequency: number;
  maxRepeatFrequency: number;
  maxRemediationFrequency: number;
  historyWindow: number;
  sameSkillCooldown: number;
}

export interface SelectionHistoryEntry {
  activityId: string;
  skillId: CanonicalSkillId;
  mode: SelectionMode;
  reason: SelectionReason;
}

export interface AdaptiveSelection {
  candidate: AdaptiveCandidate;
  reason: SelectionReason;
  details: string;
  mode: SelectionMode;
  priorityScore: number;
  contributingSignals: SelectionSignal[];
  fallbackUsed: boolean;
  validationErrors?: string[];
}

export interface AdaptiveDecision {
  attempt: LearningAttempt;
  previousMastery: StudentSkillMastery | null;
  mastery: StudentSkillMastery;
  masteryChanges: Array<{
    previous: StudentSkillMastery | null;
    current: StudentSkillMastery;
  }>;
  confusion: ConfusionSignal | null;
  selection: AdaptiveSelection;
  persistence: "queued";
}
