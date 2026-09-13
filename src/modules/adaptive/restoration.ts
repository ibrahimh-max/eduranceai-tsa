import { adaptiveService } from "./service";
import { adaptiveStorage } from "./storage";
import { selectNextActivity } from "./selector";
import { restoreSequentialCandidate } from "../literacy/sequential";
import type { AdaptiveCandidate, LearningDomain, SkillPrerequisite } from "./types";

// No attempt/default mastery is written by initial selection.
export async function restoreAdaptiveLesson(input: {
  studentId: string;
  domain: LearningDomain;
  candidates: AdaptiveCandidate[];
  prerequisites?: SkillPrerequisite[];
  loadCompleted: () => Promise<string[]>;
  isCurrent: () => boolean;
  asOf?: string;
  progression?: "adaptive" | "sequential";
}) {
  const hydration = await adaptiveService.hydrate(input.domain);

  if (!input.isCurrent() || hydration.studentId !== input.studentId) {
    return null;
  }

  const completedIds = await input.loadCompleted().catch(() => [] as string[]);

  if (!input.isCurrent()) {
    return null;
  }

  const standard = input.candidates.filter((candidate) => candidate.kind !== "discrimination");

  const fallback =
    standard.find((candidate) => !completedIds.includes(candidate.activityId)) ?? standard.at(-1);

  if (!fallback) return null;

  const history = adaptiveStorage.readHistory(input.studentId, input.domain);

  const masteries = adaptiveStorage
    .readMasteries(input.studentId)
    .filter((mastery) => mastery.domain === input.domain);

  const latest = history.at(-1);
  const latestActivityId =
    latest?.metadata && "activityId" in latest.metadata ? latest.metadata.activityId : undefined;

  const anchor =
    latest?.skillId ??
    [...masteries].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]?.skillId;

  const candidate =
    input.progression !== "adaptive"
      ? (restoreSequentialCandidate(input.candidates, completedIds, history) ?? fallback)
      : anchor
        ? selectNextActivity({
            mode: "ADAPTIVE",
            currentSkillId: anchor,
            currentActivityId: latestActivityId,
            candidates: input.candidates,
            masteries,
            recentHistory: history,
            prerequisites: input.prerequisites,
            asOf: input.asOf ?? new Date().toISOString(),
          }).candidate
        : fallback;

  return {
    studentId: input.studentId,
    candidate,
    fallback,
    completedIds,
  };
}
