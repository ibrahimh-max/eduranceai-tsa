import type {
  AssistanceLevel,
  LearningAttempt,
  LearningAttemptDraft,
  ReadingLearningAttemptDraft,
  ReadingSkillId,
  WritingLearningAttemptDraft,
  WritingSkillId,
} from "./types";

function createAttemptId(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `attempt-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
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
}

export function createReadingAttempt(input: ReadingAttemptInput): ReadingLearningAttemptDraft {
  const technical = Boolean(input.technicalFailureReason);
  const measuredMatch = input.matchType === "match" || input.matchType === "close";
  const manual = input.matchType === "unmeasured";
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
    activityType: "reading_pronunciation",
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
      transcript: input.transcript,
      matchType: input.matchType,
      provider: input.provider ?? "sarvam",
      confusedWithSkillId: input.confusedWithSkillId,
      technicalFailureReason: input.technicalFailureReason,
    },
  };
}

export interface WritingAttemptInput {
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
}

export function createWritingAttempt(input: WritingAttemptInput): WritingLearningAttemptDraft {
  const outcome = input.unmeasured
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

  const assistanceLevel: AssistanceLevel = input.unmeasured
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
    activityType: "writing_trace",
    startedAt: input.startedAt,
    completedAt: input.completedAt,
    responseTimeMs: input.responseTimeMs,
    success: input.unmeasured ? null : input.passed,
    attemptNumber: input.attemptNumber,
    assistanceLevel,
    outcome,
    metadata: {
      kind: "writing",
      containmentScore: input.containmentScore,
      coverageScore: input.coverageScore,
      strokeCount: input.strokeCount,
      usedDemonstration: input.usedDemonstration,
    },
  };
}
