import type { AdaptiveCandidate, CanonicalSkillId, StudentSkillMastery } from "../adaptive/types";
import type { ChildMasteryModel } from "../mastery/types";

export type SessionIntent = "new" | "reinforce" | "remediate" | "review";
export interface LiteracySessionActivity {
  candidate: AdaptiveCandidate;
  intent: SessionIntent;
}
export interface LiteracySession {
  activities: LiteracySessionActivity[];
  reviewDueSkillIds: CanonicalSkillId[];
}
export interface ProgressionDecision {
  ready: boolean;
  reason:
    "sufficient_mastery" | "low_score" | "low_confidence" | "sparse_evidence" | "not_assessed";
}
export interface RestoredLiteracyLesson {
  studentId: string;
  candidate: AdaptiveCandidate;
  fallback: AdaptiveCandidate;
  completedIds: string[];
  masteryModel: ChildMasteryModel;
  session: LiteracySession;
  sessionCandidates: AdaptiveCandidate[];
  reviewDueSkillIds: StudentSkillMastery["skillId"][];
}
