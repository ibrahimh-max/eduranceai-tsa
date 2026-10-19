import { getSkill, type SkillGraph } from "./prerequisites";
import type {
  AssistanceLevel,
  AttemptCategory,
  AttemptEvidenceClassification,
  AttemptOutcome,
  LearningAttempt,
  LearningAttemptDraft,
  MathActivityType,
  MathLearningAttemptDraft,
  MathSkillId,
  ReadingActivityType,
  ReadingDiscriminationAttemptMetadata,
  ReadingDiscriminationLearningAttemptDraft,
  ReadingPronunciationAttemptMetadata,
  ReadingPronunciationLearningAttemptDraft,
  ReadingSkillId,
  WritingActivityType,
  WritingLearningAttemptDraft,
  WritingSkillId,
} from "./types";

const OUTCOMES = new Set<AttemptOutcome>([
  "independent_success",
  "assisted_success",
  "retry_success",
  "incorrect",
  "fallback_completed",
  "unmeasured",
  "technical_failure",
]);
const ASSISTANCE = new Set<AssistanceLevel>([
  "none",
  "retry",
  "hint",
  "demonstration",
  "full_support",
]);
const CATEGORIES = new Set<AttemptCategory>([
  "learning",
  "review",
  "remediation",
  "prerequisite",
  "assessment",
  "manual_fallback",
  "technical_failure",
  "aborted",
]);

export type AttemptValidationCode =
  | "missing_identifier"
  | "invalid_domain_reference"
  | "unknown_skill"
  | "unknown_activity"
  | "invalid_timestamp"
  | "future_timestamp"
  | "invalid_response_time"
  | "invalid_attempt_number"
  | "invalid_assistance"
  | "invalid_outcome"
  | "invalid_category"
  | "contradictory_evidence"
  | "invalid_measurement";

export interface AttemptValidationIssue {
  code: AttemptValidationCode;
  field: string;
  message: string;
}
export interface AttemptValidationResult {
  valid: boolean;
  issues: AttemptValidationIssue[];
}
export interface AttemptValidationOptions {
  graph?: SkillGraph;
  asOf?: string;
  maximumFutureMs?: number;
  requireKnownActivity?: boolean;
}

export class LearningAttemptValidationError extends Error {
  readonly issues: readonly AttemptValidationIssue[];
  constructor(issues: readonly AttemptValidationIssue[]) {
    super(`Invalid learning attempt: ${issues.map((issue) => issue.message).join("; ")}`);
    this.name = "LearningAttemptValidationError";
    this.issues = issues;
  }
}

function createAttemptId(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `attempt-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}
function nonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}
function validInstant(value: unknown): value is string {
  return nonEmpty(value) && Number.isFinite(Date.parse(value));
}
function activityIdOf(attempt: LearningAttempt): string | undefined {
  return nonEmpty(attempt.metadata?.activityId) ? attempt.metadata.activityId : undefined;
}

export function getAttemptCategory(attempt: LearningAttempt): AttemptCategory {
  if (attempt.outcome === "technical_failure") return "technical_failure";
  if (
    attempt.outcome === "unmeasured" &&
    attempt.domain === "reading" &&
    attempt.metadata.kind === "reading" &&
    attempt.metadata.provider === "manual"
  )
    return "manual_fallback";
  if (attempt.outcome === "unmeasured")
    return attempt.metadata?.category === "manual_fallback" ? "manual_fallback" : "aborted";
  const authored = attempt.metadata?.category;
  if (authored && CATEGORIES.has(authored)) return authored;
  if (attempt.outcome === "fallback_completed" || attempt.activityType === "reading_discrimination")
    return "remediation";
  return "learning";
}

function evidenceIssue(attempt: LearningAttempt): string | null {
  if (!OUTCOMES.has(attempt.outcome)) return "Attempt outcome is not recognized";
  if (!ASSISTANCE.has(attempt.assistanceLevel)) return "Assistance level is not recognized";
  const category = getAttemptCategory(attempt);
  if (!CATEGORIES.has(category)) return "Attempt category is not recognized";
  if (attempt.outcome === "technical_failure") {
    if (attempt.success !== null || category !== "technical_failure")
      return "Technical failure cannot contain measurable correctness";
    return null;
  }
  if (attempt.outcome === "unmeasured") {
    if (attempt.success !== null || !["manual_fallback", "aborted"].includes(category))
      return "Unmeasured attempt cannot contain measurable correctness";
    return null;
  }
  if (attempt.outcome === "fallback_completed") {
    if (attempt.success !== false || attempt.assistanceLevel !== "full_support")
      return "Fallback completion must be unsuccessful full support";
    return null;
  }
  if (attempt.outcome === "incorrect") {
    if (attempt.success !== false) return "Incorrect attempt must have success=false";
    return null;
  }
  if (attempt.success !== true) return "Successful outcome must have success=true";
  if (attempt.outcome === "independent_success" && attempt.assistanceLevel !== "none")
    return "Independent success cannot contain assistance";
  if (
    attempt.outcome === "assisted_success" &&
    !["hint", "demonstration"].includes(attempt.assistanceLevel)
  )
    return "Assisted success requires hint or demonstration assistance";
  if (
    attempt.outcome === "retry_success" &&
    !["retry", "hint", "demonstration"].includes(attempt.assistanceLevel)
  )
    return "Retry success requires retry or instructional assistance";
  if (["technical_failure", "manual_fallback", "aborted"].includes(category))
    return "Neutral attempt category cannot contain measurable success";
  return null;
}

function measurementIssue(attempt: LearningAttempt): string | null {
  if (attempt.domain === "reading") {
    if (attempt.activityType === "reading_discrimination") {
      const metadata = attempt.metadata;
      if (
        metadata.kind !== "reading_discrimination" ||
        !nonEmpty(metadata.activityId) ||
        !Array.isArray(metadata.targetSkillIds) ||
        metadata.targetSkillIds.length !== 2 ||
        !metadata.targetSkillIds.includes(attempt.skillId) ||
        !metadata.choices.includes(metadata.correctChoice) ||
        !metadata.choices.includes(metadata.selectedChoice)
      )
        return "Reading discrimination evidence is malformed";
      return null;
    }
    if (attempt.metadata.kind !== "reading") return "Reading evidence metadata is malformed";
    const neutral = ["technical_failure", "unmeasured"].includes(attempt.outcome);
    if (!neutral) {
      if (attempt.metadata.provider === "manual" || attempt.metadata.matchType === "unmeasured")
        return "Manual or unmeasured speech cannot be learning evidence";
      if (!nonEmpty(attempt.metadata.transcript)) return "Measured speech requires a transcript";
      const successfulMatch = ["match", "close"].includes(attempt.metadata.matchType);
      if (successfulMatch !== (attempt.success === true))
        return "Speech match and correctness disagree";
    }
  }
  if (attempt.domain === "writing") {
    if (attempt.metadata.kind !== "writing") return "Writing evidence metadata is malformed";
    const neutral = ["technical_failure", "unmeasured"].includes(attempt.outcome);
    if (!neutral) {
      const { containmentScore, coverageScore, strokeCount } = attempt.metadata;
      if (
        !Number.isFinite(containmentScore) ||
        !Number.isFinite(coverageScore) ||
        containmentScore! < 0 ||
        containmentScore! > 100 ||
        coverageScore! < 0 ||
        coverageScore! > 100 ||
        !Number.isInteger(strokeCount) ||
        strokeCount! < 0
      )
        return "Measured writing requires finite bounded scores and a non-negative stroke count";
    }
  }
  if (attempt.domain === "math") {
    if (attempt.metadata.kind !== "math") return "Math evidence metadata is malformed";
    // Deliberately as permissive as the pre-existing generic contract:
    // MathAttemptMetadata covers any future Math sub-domain, not just
    // Number Recognition & Counting, so only responseMode-tagged attempts
    // (this feature's own createMathSpokenAttempt/createMathTapAttempt)
    // get the stricter, mode-specific checks below.
    const { responseMode, selectedAnswer, expectedAnswer, transcript } = attempt.metadata;
    const neutral = ["technical_failure", "unmeasured"].includes(attempt.outcome);
    if (!neutral && responseMode === "tap") {
      if (!nonEmpty(selectedAnswer) || !nonEmpty(expectedAnswer))
        return "Measured tap response requires a selected and expected answer";
      if ((selectedAnswer === expectedAnswer) !== (attempt.success === true))
        return "Tap selection and correctness disagree";
    } else if (!neutral && responseMode === "spoken") {
      if (!nonEmpty(transcript)) return "Measured spoken response requires a transcript";
    }
  }
  return null;
}

function coreEvidenceIssue(attempt: LearningAttempt): string | null {
  if (
    !nonEmpty(attempt.id) ||
    !nonEmpty(attempt.studentId) ||
    !nonEmpty(attempt.skillId) ||
    !nonEmpty(attempt.activityType) ||
    !["reading", "writing", "math"].includes(attempt.domain) ||
    !attempt.skillId.startsWith(`${attempt.domain}.`)
  )
    return "Attempt identity or domain reference is malformed";
  if (
    !validInstant(attempt.startedAt) ||
    !validInstant(attempt.completedAt) ||
    !validInstant(attempt.createdAt) ||
    Date.parse(attempt.completedAt) < Date.parse(attempt.startedAt)
  )
    return "Attempt time range is malformed";
  if (!Number.isInteger(attempt.attemptNumber) || attempt.attemptNumber < 1)
    return "Attempt number is malformed";
  if (
    attempt.responseTimeMs !== null &&
    (!Number.isFinite(attempt.responseTimeMs) || attempt.responseTimeMs < 0)
  )
    return "Attempt response time is malformed";
  return null;
}

/** One canonical, pure evidence adapter used by every downstream subsystem. */
export function classifyAttemptEvidence(attempt: LearningAttempt): AttemptEvidenceClassification {
  const contradiction =
    coreEvidenceIssue(attempt) ?? evidenceIssue(attempt) ?? measurementIssue(attempt);
  if (contradiction)
    return {
      kind: "neutral",
      weight: 0,
      independent: false,
      measurable: false,
      affectsMastery: false,
      affectsConfusion: false,
      affectsReview: false,
      valid: false,
      reason: contradiction,
    };
  if (attempt.outcome === "fallback_completed") {
    return {
      kind: "neutral",
      weight: 0.25,
      independent: false,
      measurable: true,
      affectsMastery: true,
      affectsConfusion: false,
      affectsReview: false,
      valid: true,
      reason: "Measured struggle completed with full support; mastery score remains neutral",
    };
  }
  if (["technical_failure", "unmeasured"].includes(attempt.outcome)) {
    return {
      kind: "neutral",
      weight: 0,
      independent: false,
      measurable: false,
      affectsMastery: false,
      affectsConfusion: false,
      affectsReview: false,
      valid: true,
      reason:
        attempt.outcome === "technical_failure"
          ? "Technical failure is diagnostic only"
          : "Manual or incomplete attempt is unmeasured",
    };
  }
  if (attempt.outcome === "incorrect")
    return {
      kind: "negative",
      weight: 1,
      independent: attempt.assistanceLevel === "none",
      measurable: true,
      affectsMastery: true,
      affectsConfusion: true,
      affectsReview: true,
      valid: true,
      reason: "Measured incorrect response",
    };
  const assisted = attempt.outcome !== "independent_success";
  return {
    kind: assisted ? "assisted_positive" : "positive",
    weight:
      attempt.outcome === "retry_success" ? 0.75 : attempt.outcome === "assisted_success" ? 0.5 : 1,
    independent: !assisted,
    measurable: true,
    affectsMastery: true,
    affectsConfusion: false,
    affectsReview: true,
    valid: true,
    reason: assisted ? "Measured success with assistance" : "Measured independent success",
  };
}

export const isMeasuredAttempt = (attempt: LearningAttempt): boolean =>
  classifyAttemptEvidence(attempt).measurable;
export const isTechnicalFailure = (attempt: LearningAttempt): boolean =>
  attempt.outcome === "technical_failure" || getAttemptCategory(attempt) === "technical_failure";

export function validateAttempt(
  attempt: LearningAttempt,
  options: AttemptValidationOptions = {},
): AttemptValidationResult {
  const issues: AttemptValidationIssue[] = [];
  const add = (code: AttemptValidationCode, field: string, message: string) =>
    issues.push({ code, field, message });
  for (const [field, value] of [
    ["id", attempt?.id],
    ["studentId", attempt?.studentId],
    ["skillId", attempt?.skillId],
    ["activityType", attempt?.activityType],
  ] as const)
    if (!nonEmpty(value)) add("missing_identifier", field, `${field} is required`);
  if (!attempt || !["reading", "writing", "math"].includes(attempt.domain))
    add("invalid_domain_reference", "domain", "Domain is not recognized");
  else if (!nonEmpty(attempt.skillId) || !attempt.skillId.startsWith(`${attempt.domain}.`))
    add("invalid_domain_reference", "skillId", "Skill ID does not belong to attempt domain");
  if (!Number.isInteger(attempt?.attemptNumber) || attempt.attemptNumber < 1)
    add("invalid_attempt_number", "attemptNumber", "Attempt number must be a positive integer");
  if (
    attempt?.responseTimeMs !== null &&
    (!Number.isFinite(attempt.responseTimeMs) || attempt.responseTimeMs < 0)
  )
    add(
      "invalid_response_time",
      "responseTimeMs",
      "Response time must be null or a finite non-negative number",
    );
  if (!ASSISTANCE.has(attempt?.assistanceLevel))
    add("invalid_assistance", "assistanceLevel", "Assistance level is not recognized");
  if (!OUTCOMES.has(attempt?.outcome))
    add("invalid_outcome", "outcome", "Outcome is not recognized");
  if (attempt?.metadata?.category !== undefined && !CATEGORIES.has(attempt.metadata.category))
    add("invalid_category", "metadata.category", "Attempt category is not recognized");
  for (const field of ["startedAt", "completedAt", "createdAt"] as const)
    if (!validInstant(attempt?.[field]))
      add("invalid_timestamp", field, `${field} must be a valid timestamp`);
  if (
    validInstant(attempt?.startedAt) &&
    validInstant(attempt?.completedAt) &&
    Date.parse(attempt.completedAt) < Date.parse(attempt.startedAt)
  )
    add("invalid_timestamp", "completedAt", "Completion cannot precede attempt start");
  if (options.asOf !== undefined) {
    if (!validInstant(options.asOf))
      add("invalid_timestamp", "asOf", "Validation clock must be a valid timestamp");
    else if (
      validInstant(attempt?.completedAt) &&
      Date.parse(attempt.completedAt) >
        Date.parse(options.asOf) + (options.maximumFutureMs ?? 300_000)
    )
      add("future_timestamp", "completedAt", "Attempt completion is implausibly in the future");
  }
  const contradiction = attempt ? evidenceIssue(attempt) : "Attempt is missing";
  if (contradiction) add("contradictory_evidence", "outcome", contradiction);
  const measurement = attempt ? measurementIssue(attempt) : "Attempt is missing";
  if (measurement) add("invalid_measurement", "metadata", measurement);
  if (options.graph && nonEmpty(attempt?.skillId)) {
    const definition = getSkill(options.graph, attempt.skillId);
    if (!definition) add("unknown_skill", "skillId", `Unknown canonical skill ${attempt.skillId}`);
    else {
      const activityId = activityIdOf(attempt);
      if (options.requireKnownActivity !== false && !activityId)
        add("unknown_activity", "metadata.activityId", "A canonical activity ID is required");
      else if (
        activityId &&
        !definition.activities?.some((activity) => activity.activityId === activityId)
      )
        add(
          "unknown_activity",
          "metadata.activityId",
          `Activity ${activityId} does not belong to ${attempt.skillId}`,
        );
    }
  }
  return { valid: issues.length === 0, issues };
}

function trackingMetadata(attempt: LearningAttempt, graph?: SkillGraph) {
  const definition = graph ? getSkill(graph, attempt.skillId) : null;
  return {
    ...attempt.metadata,
    category: getAttemptCategory(attempt),
    conceptId: attempt.metadata.conceptId ?? definition?.conceptId,
    contentId: attempt.metadata.contentId ?? activityIdOf(attempt),
  };
}
export function normalizeAttempt(
  attempt: LearningAttempt,
  options: AttemptValidationOptions = {},
): LearningAttempt {
  const validation = validateAttempt(attempt, options);
  if (!validation.valid) throw new LearningAttemptValidationError(validation.issues);
  return { ...attempt, metadata: trackingMetadata(attempt, options.graph) } as LearningAttempt;
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.entries(value as Record<string, unknown>)
      .filter(([, child]) => child !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, child]) => `${JSON.stringify(key)}:${stableJson(child)}`)
      .join(",")}}`;
  return JSON.stringify(value);
}
export function dedupeAttempts(attempts: readonly LearningAttempt[]): LearningAttempt[] {
  const unique = new Map<string, LearningAttempt>();
  for (const attempt of attempts) {
    if (!nonEmpty(attempt.id))
      throw new LearningAttemptValidationError([
        {
          code: "missing_identifier",
          field: "id",
          message: "Attempt ID is required for deduplication",
        },
      ]);
    const canonical = { ...attempt, metadata: trackingMetadata(attempt) } as LearningAttempt;
    const previous = unique.get(attempt.id);
    if (previous && stableJson(previous) !== stableJson(canonical))
      throw new Error(`Conflicting duplicate attempt evidence for ${attempt.id}`);
    unique.set(attempt.id, previous ?? canonical);
  }
  return [...unique.values()];
}
export function sortAttempts(attempts: readonly LearningAttempt[]): LearningAttempt[] {
  for (const attempt of attempts)
    if (!validInstant(attempt.completedAt)) throw new Error("Invalid evidence timestamp");
  return [...attempts].sort(
    (a, b) =>
      Date.parse(a.completedAt) - Date.parse(b.completedAt) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}
export function orderedUniqueAttempts(attempts: readonly LearningAttempt[]): LearningAttempt[] {
  if (new Set(attempts.map((attempt) => attempt.studentId)).size > 1)
    throw new Error("Attempt history requires evidence for one student");
  return sortAttempts(dedupeAttempts(attempts));
}

export function finalizeLearningAttempt(
  draft: LearningAttemptDraft,
  studentId: string,
  id = createAttemptId(),
  createdAt = new Date().toISOString(),
): LearningAttempt {
  const attempt = { ...draft, id, studentId, createdAt } as LearningAttempt;
  return { ...attempt, metadata: trackingMetadata(attempt) } as LearningAttempt;
}
/** Generic alias for future-domain adapters; domain helpers remain the preferred UI boundary. */
export const createAttempt = finalizeLearningAttempt;

interface AttemptContextInput {
  category?: AttemptCategory;
  conceptId?: string;
  contentId?: string;
  sessionId?: string;
  aborted?: boolean;
}
export interface ReadingDiscriminationAttemptInput extends AttemptContextInput {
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
    category: input.category ?? "remediation",
    conceptId: input.conceptId,
    contentId: input.contentId ?? input.activityId,
    sessionId: input.sessionId,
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

export interface ReadingAttemptInput extends AttemptContextInput {
  skillId: ReadingSkillId;
  expectedText: string;
  transcript: string | null;
  matchType: "match" | "close" | "no_match" | "unmeasured";
  attemptNumber: number;
  startedAt: string;
  completedAt: string;
  responseTimeMs: number | null;
  provider?: "groq" | "sarvam" | "manual";
  finalFallback?: boolean;
  technicalFailureReason?: "microphone" | "transcription" | "encoding" | "not_heard" | "unknown";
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
  const technical =
    !input.aborted && (Boolean(input.technicalFailureReason) || (!manual && !usableTranscript));
  const measuredMatch =
    !technical &&
    !manual &&
    !input.aborted &&
    usableTranscript &&
    (input.matchType === "match" || input.matchType === "close");
  const outcome: AttemptOutcome = technical
    ? "technical_failure"
    : manual || input.aborted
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
  const category: AttemptCategory = technical
    ? "technical_failure"
    : manual
      ? "manual_fallback"
      : input.aborted
        ? "aborted"
        : (input.category ?? (outcome === "fallback_completed" ? "remediation" : "learning"));
  return {
    skillId: input.skillId,
    domain: "reading",
    activityType: input.activityType ?? "reading_pronunciation",
    startedAt: input.startedAt,
    completedAt: input.completedAt,
    responseTimeMs: input.responseTimeMs,
    success: technical || manual || input.aborted ? null : measuredMatch,
    attemptNumber: input.attemptNumber,
    assistanceLevel,
    outcome,
    metadata: {
      kind: "reading",
      expectedText: input.expectedText,
      transcript: usableTranscript ? input.transcript : null,
      matchType: technical ? "no_match" : manual || input.aborted ? "unmeasured" : input.matchType,
      provider: input.provider ?? "groq",
      confusedWithSkillId: input.confusedWithSkillId,
      technicalFailureReason: technical
        ? (input.technicalFailureReason ?? "transcription")
        : undefined,
      activityId: input.activityId,
      learningLevel: input.learningLevel,
      category,
      conceptId: input.conceptId,
      contentId: input.contentId ?? input.activityId,
      sessionId: input.sessionId,
    },
  };
}

export interface WritingAttemptInput extends AttemptContextInput {
  technicalFailure?: boolean;
  technicalFailureReason?: string;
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
  confusedWithSkillId?: WritingSkillId;
  confusionContext?: string;
}
export function createWritingAttempt(input: WritingAttemptInput): WritingLearningAttemptDraft {
  const neutral = input.unmeasured || input.aborted;
  const outcome: AttemptOutcome = input.technicalFailure
    ? "technical_failure"
    : neutral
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
    neutral || input.technicalFailure
      ? "none"
      : input.finalFallback
        ? "full_support"
        : input.usedDemonstration
          ? "demonstration"
          : input.attemptNumber > 1
            ? "retry"
            : "none";
  const category: AttemptCategory = input.technicalFailure
    ? "technical_failure"
    : input.unmeasured
      ? "manual_fallback"
      : input.aborted
        ? "aborted"
        : (input.category ?? (input.finalFallback ? "remediation" : "learning"));
  return {
    skillId: input.skillId,
    domain: "writing",
    activityType: input.activityType ?? "writing_trace",
    startedAt: input.startedAt,
    completedAt: input.completedAt,
    responseTimeMs: input.responseTimeMs,
    success: neutral || input.technicalFailure ? null : input.passed,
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
      confusedWithSkillId: input.confusedWithSkillId,
      confusionContext: input.confusionContext,
      category,
      conceptId: input.conceptId,
      contentId: input.contentId ?? input.activityId,
      sessionId: input.sessionId,
      technicalFailureReason: input.technicalFailure
        ? (input.technicalFailureReason ?? "unknown")
        : undefined,
    },
  };
}

export interface MathSpokenAttemptInput extends AttemptContextInput {
  skillId: MathSkillId;
  expectedAnswer: string;
  transcript: string | null;
  matchType: "match" | "close" | "no_match" | "unmeasured";
  attemptNumber: number;
  startedAt: string;
  completedAt: string;
  responseTimeMs: number | null;
  provider?: "groq" | "sarvam" | "manual";
  finalFallback?: boolean;
  technicalFailureReason?: "microphone" | "transcription" | "encoding" | "not_heard" | "unknown";
  confusedWithSkillId?: MathSkillId;
  activityType?: MathActivityType;
  activityId?: string;
}
/** "What number is this?" / "How many are there?" answered aloud — same
 *  technical/manual/measured branching as createReadingAttempt, since both
 *  reuse the identical Groq transcription pipeline via useVoiceTutor(). */
export function createMathSpokenAttempt(input: MathSpokenAttemptInput): MathLearningAttemptDraft {
  const manual = input.matchType === "unmeasured" || input.provider === "manual";
  const usableTranscript =
    typeof input.transcript === "string" && /[\p{L}\p{N}]/u.test(input.transcript);
  const technical =
    !input.aborted && (Boolean(input.technicalFailureReason) || (!manual && !usableTranscript));
  const measuredMatch =
    !technical &&
    !manual &&
    !input.aborted &&
    usableTranscript &&
    (input.matchType === "match" || input.matchType === "close");
  const outcome: AttemptOutcome = technical
    ? "technical_failure"
    : manual || input.aborted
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
  const category: AttemptCategory = technical
    ? "technical_failure"
    : manual
      ? "manual_fallback"
      : input.aborted
        ? "aborted"
        : (input.category ?? (outcome === "fallback_completed" ? "remediation" : "learning"));
  return {
    skillId: input.skillId,
    domain: "math",
    activityType: input.activityType ?? "math_speak_number",
    startedAt: input.startedAt,
    completedAt: input.completedAt,
    responseTimeMs: input.responseTimeMs,
    success: technical || manual || input.aborted ? null : measuredMatch,
    attemptNumber: input.attemptNumber,
    assistanceLevel,
    outcome,
    metadata: {
      kind: "math",
      responseMode: "spoken",
      expectedAnswer: input.expectedAnswer,
      transcript: usableTranscript ? input.transcript : null,
      matchType: technical ? "no_match" : manual || input.aborted ? "unmeasured" : input.matchType,
      provider: input.provider ?? "groq",
      confusedWithSkillId: input.confusedWithSkillId,
      technicalFailureReason: technical
        ? (input.technicalFailureReason ?? "transcription")
        : undefined,
      activityId: input.activityId,
      category,
      conceptId: input.conceptId,
      contentId: input.contentId ?? input.activityId,
      sessionId: input.sessionId,
    },
  };
}

export interface MathTapAttemptInput extends AttemptContextInput {
  skillId: MathSkillId;
  selectedAnswer: string;
  expectedAnswer: string;
  attemptNumber: number;
  startedAt: string;
  completedAt: string;
  responseTimeMs: number | null;
  finalFallback?: boolean;
  /** Set when the tapped (wrong) numeral is itself a registered Math
   *  skill — the same domain-agnostic confusion-evidence field Reading
   *  and Writing already use (AttemptTrackingMetadata.confusedWithSkillId). */
  confusedWithSkillId?: MathSkillId;
  activityType?: MathActivityType;
  activityId?: string;
}
/** Counting-to-quantity tap response — the one genuinely new interaction
 *  primitive. A mis-tap is never a technical failure; it's always a
 *  measured, gentle "incorrect" (or a fallback-completed after the limit),
 *  same neutral-failure philosophy as everywhere else. */
export function createMathTapAttempt(input: MathTapAttemptInput): MathLearningAttemptDraft {
  const success = input.selectedAnswer === input.expectedAnswer;
  const outcome: AttemptOutcome = success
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
  const category: AttemptCategory =
    input.category ?? (outcome === "fallback_completed" ? "remediation" : "learning");
  return {
    skillId: input.skillId,
    domain: "math",
    activityType: input.activityType ?? "math_count_quantity",
    startedAt: input.startedAt,
    completedAt: input.completedAt,
    responseTimeMs: input.responseTimeMs,
    success,
    attemptNumber: input.attemptNumber,
    assistanceLevel,
    outcome,
    metadata: {
      kind: "math",
      responseMode: "tap",
      expectedAnswer: input.expectedAnswer,
      selectedAnswer: input.selectedAnswer,
      confusedWithSkillId: input.confusedWithSkillId,
      activityId: input.activityId,
      category,
      conceptId: input.conceptId,
      contentId: input.contentId ?? input.activityId,
      sessionId: input.sessionId,
    },
  };
}
