import type {
  AssistanceLevel,
  LearningAttempt,
  LearningAttemptDraft,
  ReadingDiscriminationLearningAttemptDraft,
  ReadingPronunciationLearningAttemptDraft,
  ReadingDiscriminationAttemptMetadata,
  ReadingPronunciationAttemptMetadata,
  ReadingSkillId,
  WritingLearningAttemptDraft,
  WritingSkillId,
  ReadingActivityType,
  WritingActivityType,
} from "./types";

function createAttemptId(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `attempt-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export interface ReadingDiscriminationAttemptInput {
  activityId: string;
  targetSkillIds: readonly [ReadingSkillId, ReadingSkillId];
  prompt: string;
  choices: readonly [string, string];
  correctChoice: string;
  selectedChoice: string;
  attemptNumber: number;
  startedAt: string;
  completedAt: string;
  responseTimeMs: number;
}

export function createReadingDiscriminationAttempt(
  input: ReadingDiscriminationAttemptInput,
): ReadingDiscriminationLearningAttemptDraft {
  const success = input.selectedChoice === input.correctChoice;
  const metadata: ReadingDiscriminationAttemptMetadata = {
    kind: "reading_discrimination",
    activityId: input.activityId,
    prompt: input.prompt,
    choices: input.choices,
    selectedChoice: input.selectedChoice,
    correctChoice: input.correctChoice,
    targetSkillIds: input.targetSkillIds,
  };
  return {
    skillId: `reading.letter.lowercase.${input.correctChoice}`,
    domain: "reading",
    activityType: "reading_discrimination",
    startedAt: input.startedAt,
    completedAt: input.completedAt,
    responseTimeMs: input.responseTimeMs,
    success,
    attemptNumber: input.attemptNumber,
    assistanceLevel: "none",
    outcome: success ? "independent_success" : "incorrect",
    metadata,
  };
}

export function finalizeLearningAttempt(
  draft: LearningAttemptDraft,
  studentId: string,
  id = createAttemptId(),
): LearningAttempt {
  return {
    ...draft,
    id,
    studentId,
    createdAt: new Date().toISOString(),
  } as LearningAttempt;
}

export interface ReadingAttemptInput {
  skillId: ReadingSkillId;
  expectedText: string;
  transcript: string | null;
  matchType: "match" | "close" | "no_match" | "unmeasured";
  attemptNumber: number;
  startedAt: string;
  completedAt: string;
  responseTimeMs: number | null;
  provider?: "sarvam" | "manual";
  finalFallback?: boolean;
  technicalFailureReason?: "microphone" | "transcription" | "encoding" | "unknown";
  confusedWithSkillId?: ReadingSkillId;
  activityType?: Exclude<ReadingActivityType, "reading_discrimination">;
  activityId?: string;
  learningLevel?: ReadingPronunciationAttemptMetadata["learningLevel"];
}

export function createReadingAttempt(
  input: ReadingAttemptInput,
): ReadingPronunciationLearningAttemptDraft {
  const manual = input.matchType === "unmeasured" || input.provider === "manual";
  const usableTranscript =
    typeof input.transcript === "string" && /[\p{L}\p{N}]/u.test(input.transcript);
  const technical = Boolean(input.technicalFailureReason) || (!manual && !usableTranscript);
  const measuredMatch =
    !technical &&
    !manual &&
    usableTranscript &&
    (input.matchType === "match" || input.matchType === "close");
  const outcome = technical
    ? "technical_failure"
    : manual
      ? "unmeasured"
      : measuredMatch
        ? input.attemptNumber > 1
          ? "retry_success"
          : "independent_success"
        : input.finalFallback
          ? "fallback_completed"
          : "incorrect";

  const assistanceLevel: AssistanceLevel =
    outcome === "fallback_completed"
      ? "full_support"
      : outcome === "retry_success"
        ? "retry"
        : "none";

  return {
    skillId: input.skillId,
    domain: "reading",
    activityType: input.activityType ?? "reading_pronunciation",
    startedAt: input.startedAt,
    completedAt: input.completedAt,
    responseTimeMs: input.responseTimeMs,
    success: technical || manual ? null : measuredMatch,
    attemptNumber: input.attemptNumber,
    assistanceLevel,
    outcome,
    metadata: {
      kind: "reading",
      expectedText: input.expectedText,
      transcript: usableTranscript ? input.transcript : null,
      matchType: technical ? "no_match" : manual ? "unmeasured" : input.matchType,
      provider: input.provider ?? "sarvam",
      confusedWithSkillId: input.confusedWithSkillId,
      technicalFailureReason: technical
        ? (input.technicalFailureReason ?? "transcription")
        : undefined,
      activityId: input.activityId,
      learningLevel: input.learningLevel,
    },
  };
}

export interface WritingAttemptInput {
  technicalFailure?: boolean;
  skillId: WritingSkillId;
  passed: boolean;
  attemptNumber: number;
  startedAt: string;
  completedAt: string;
  responseTimeMs: number | null;
  containmentScore: number | null;
  coverageScore: number | null;
  strokeCount: number | null;
  usedDemonstration: boolean;
  finalFallback?: boolean;
  unmeasured?: boolean;
  activityType?: WritingActivityType;
  activityId?: string;
  supportLevel?: "trace" | "faded" | "guided" | "independent" | "word_copy";
  copiedText?: string;
}

export function createWritingAttempt(input: WritingAttemptInput): WritingLearningAttemptDraft {
  const outcome = input.technicalFailure
    ? "technical_failure"
    : input.unmeasured
      ? "unmeasured"
      : input.passed
        ? input.attemptNumber > 1
          ? "retry_success"
          : input.usedDemonstration
            ? "assisted_success"
            : "independent_success"
        : input.finalFallback
          ? "fallback_completed"
          : "incorrect";

  const assistanceLevel: AssistanceLevel =
    input.unmeasured || input.technicalFailure
      ? "none"
      : input.finalFallback
        ? "full_support"
        : input.usedDemonstration
          ? "demonstration"
          : input.attemptNumber > 1
            ? "retry"
            : "none";

  return {
    skillId: input.skillId,
    domain: "writing",
    activityType: input.activityType ?? "writing_trace",
    startedAt: input.startedAt,
    completedAt: input.completedAt,
    responseTimeMs: input.responseTimeMs,
    success: input.unmeasured || input.technicalFailure ? null : input.passed,
    attemptNumber: input.attemptNumber,
    assistanceLevel,
    outcome,
    metadata: {
      kind: "writing",
      containmentScore: input.containmentScore,
      coverageScore: input.coverageScore,
      strokeCount: input.strokeCount,
      usedDemonstration: input.usedDemonstration,
      activityId: input.activityId,
      supportLevel: input.supportLevel,
      copiedText: input.copiedText,
    },
  };
}
