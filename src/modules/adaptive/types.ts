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

export interface ReadingPronunciationAttemptMetadata {
  kind: "reading";
  expectedText: string;
  transcript: string | null;
  matchType: "match" | "close" | "no_match" | "unmeasured";
  provider: "sarvam" | "manual";
  confusedWithSkillId?: ReadingSkillId;
  technicalFailureReason?: "microphone" | "transcription" | "encoding" | "unknown";
  activityId?: string;
  learningLevel?:
    | "symbol_recognition"
    | "letter_sound"
    | "simple_blending"
    | "word_recognition"
    | "early_fluency";
}

export interface ReadingDiscriminationAttemptMetadata {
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

export interface WritingAttemptMetadata {
  kind: "writing";
  containmentScore: number | null;
  coverageScore: number | null;
  strokeCount: number | null;
  usedDemonstration: boolean;
  activityId?: string;
  supportLevel?: "trace" | "faded" | "guided" | "independent" | "word_copy";
  copiedText?: string;
}

export interface MathAttemptMetadata {
  kind: "math";
  selectedAnswer?: string;
  scaffoldLevel?: number;
  mistakeType?: string;
}

interface LearningAttemptBase {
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

export interface ConfusionSignal {
  skillIds: readonly [CanonicalSkillId, CanonicalSkillId];
  evidenceCount: number;
  lastObservedAt: string;
  resolved: boolean;
}

export type SelectionReason =
  | "confusion_activity_prioritized"
  | "confusion_detected_no_activity_available"
  | "weak_current_skill_revisited"
  | "prerequisite_reinforcement"
  | "review_due"
  | "mastery_threshold_reached"
  | "fast_independent_success"
  | "independent_success_progression"
  | "slow_success_reinforcement"
  | "assisted_success_reinforcement"
  | "fallback_completed_safe_progression"
  | "technical_failure_safe_progression"
  | "unmeasured_safe_progression"
  | "no_progress_prerequisite_fallback"
  | "no_progress_safe_progression"
  | "remediation_attempt_limit_safe_progression"
  | "adaptive_state_unavailable_static_fallback"
  | "static_sequence_fallback";

export interface AdaptiveSelection {
  candidate: AdaptiveCandidate;
  reason: SelectionReason;
  details: string;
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
