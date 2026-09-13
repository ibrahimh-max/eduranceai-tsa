import { useMemo } from "react";
import { useLessonRestoration } from "../adaptive/useLessonRestoration";
import { adaptiveStorage } from "../adaptive/storage";
import type { AdaptiveCandidate, LearningDomain, SkillPrerequisite } from "../adaptive/types";
import { DEFAULT_MASTERY_REGISTRY, getChildMasteryModel } from "../mastery";
import type { ChildMasteryModel } from "../mastery/types";
import { buildLiteracySession } from "./progression";
import type { RestoredLiteracyLesson } from "./types";

export function useLiteracyLesson(input: {
  domain: LearningDomain;
  candidates: AdaptiveCandidate[];
  prerequisites?: SkillPrerequisite[];
  progression?: "adaptive" | "sequential";
  loadCompleted: (isCurrent: () => boolean) => Promise<string[]>;
}): RestoredLiteracyLesson | null {
  const restored = useLessonRestoration(input);
  return useMemo(() => {
    if (!restored) return null;
    const asOf = new Date().toISOString();
    let masteryModel: ChildMasteryModel;
    try {
      masteryModel = getChildMasteryModel({
        studentId: restored.studentId,
        masteries: adaptiveStorage.readMasteries(restored.studentId),
        attempts: adaptiveStorage.readHistory(restored.studentId),
        registry: DEFAULT_MASTERY_REGISTRY,
        asOf,
      });
    } catch (error) {
      if (import.meta.env.DEV) console.warn("[literacy-mastery-derivation-failure]", error);
      // Corrupt/unexpected cached evidence must not block the child or write
      // invented defaults back to the durable Adaptive Engine state.
      masteryModel = getChildMasteryModel({
        studentId: restored.studentId,
        masteries: [],
        attempts: [],
        registry: DEFAULT_MASTERY_REGISTRY,
        asOf,
      });
    }
    const session = buildLiteracySession({
      candidates: input.candidates,
      model: masteryModel,
      anchorActivityId: restored.candidate.activityId,
    });
    return {
      ...restored,
      masteryModel,
      session,
      sessionCandidates: session.activities.map((entry) => entry.candidate),
      reviewDueSkillIds: session.reviewDueSkillIds,
    };
  }, [input.candidates, restored]);
}
