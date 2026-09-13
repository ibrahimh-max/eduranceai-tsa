import type {
  AssistanceLevel,
  AttemptOutcome,
  CanonicalSkillId,
  ConfusionSignal,
  LearningAttempt,
  LearningDomain,
  StudentSkillMastery,
} from "../adaptive/types";
import type { AdaptiveSkillReview } from "../review/adaptive";
import type { DetectConfusionsOptions } from "../adaptive/confusion";

export type MasteryStatus = "not_assessed" | "emerging" | "developing" | "strong" | "mastered";
export type MasteryTrend = "improving" | "stable" | "declining" | "insufficient_evidence";
export type MasteryChange = "improved" | "stable" | "regressed";
export type ResponseTimePattern = "fast" | "typical" | "slow" | "insufficient_evidence";

export interface ConceptDefinition {
  conceptId: string;
  domain: LearningDomain;
  skillIds: readonly CanonicalSkillId[];
}

export interface MasteryRegistry {
  concepts: readonly ConceptDefinition[];
}

export interface MasteryHistoryEvent {
  attemptId: string;
  skillId: CanonicalSkillId;
  domain: LearningDomain;
  occurredAt: string;
  previousScore: number;
  masteryScore: number;
  delta: number;
  change: MasteryChange;
  outcome: AttemptOutcome;
  assistanceLevel: AssistanceLevel;
  evidenceIncluded: boolean;
  reason: string;
}

export interface SkillMasteryView {
  skillId: CanonicalSkillId;
  domain: LearningDomain;
  masteryScore: number | null;
  evidenceCount: number;
  confidence: number;
  status: MasteryStatus;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  trend: MasteryTrend;
  recentAttemptCount: number;
  assistanceDependence: number;
  sufficientEvidence: boolean;
  responseTimePattern: ResponseTimePattern;
}

export interface ConceptMasteryView {
  conceptId: string;
  domain: LearningDomain;
  masteryScore: number | null;
  confidence: number;
  evidenceCount: number;
  status: MasteryStatus;
  strongestSkills: CanonicalSkillId[];
  weakestSkills: CanonicalSkillId[];
  trend: MasteryTrend;
  assessedSkillCount: number;
  totalKnownSkillCount: number;
}

export interface DomainMasteryView {
  domain: LearningDomain;
  masteryScore: number | null;
  confidence: number;
  assessedSkillCount: number;
  totalKnownSkillCount: number;
  status: MasteryStatus;
  strengths: CanonicalSkillId[];
  weaknesses: CanonicalSkillId[];
  unresolvedConfusions: ConfusionSignal[];
  trend: MasteryTrend;
}

export interface DependenceSignal {
  skillId: CanonicalSkillId;
  ratio: number;
  attemptCount: number;
}

export interface RepeatedIncorrectSignal {
  skillId: CanonicalSkillId;
  count: number;
  lastObservedAt: string;
}

export interface ResponseTimeSignal {
  skillId: CanonicalSkillId;
  pattern: ResponseTimePattern;
  measuredAttemptCount: number;
  averageResponseTimeMs: number | null;
}

export interface LearningSignals {
  unresolvedConfusions: ConfusionSignal[];
  activeConfusions: ConfusionSignal[];
  recentlyResolvedConfusions: ConfusionSignal[];
  recurringConfusions: ConfusionSignal[];
  repeatedIncorrect: RepeatedIncorrectSignal[];
  retryDependence: DependenceSignal[];
  assistedSuccessDependence: DependenceSignal[];
  technicalFailureCount: number;
  unmeasuredAttemptCount: number;
  recentImprovement: CanonicalSkillId[];
  recentRegression: CanonicalSkillId[];
  responseTimePatterns: ResponseTimeSignal[];
  lowEvidenceSkills: CanonicalSkillId[];
  staleSkills: CanonicalSkillId[];
  dueReviews: CanonicalSkillId[];
  overdueReviews: CanonicalSkillId[];
  retentionRisk: CanonicalSkillId[];
  recentlyStrengthened: CanonicalSkillId[];
  relearning: CanonicalSkillId[];
}

export interface ChildMasteryModel {
  studentId: string;
  generatedAt: string;
  skills: SkillMasteryView[];
  concepts: ConceptMasteryView[];
  domains: DomainMasteryView[];
  signals: LearningSignals;
  history: MasteryHistoryEvent[];
  reviews: AdaptiveSkillReview[];
}

export interface ChildMasteryInput {
  studentId: string;
  masteries: readonly StudentSkillMastery[];
  attempts: readonly LearningAttempt[];
  registry: MasteryRegistry;
  /** Explicit clock input keeps pure calculations reproducible. */
  asOf: string;
  /** Optional domain registry; confusion remains derived from canonical attempts. */
  confusionOptions?: Omit<DetectConfusionsOptions, "asOf">;
}
