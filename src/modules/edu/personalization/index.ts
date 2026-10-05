export { learnerFirstName } from "./learnerName";
export { milestoneLine, newLearnerGreeting, returningGreeting } from "./copy";
export { claimGreeting, claimMilestone, isReturningLearner } from "./decide";
export { personalMoments } from "./sessionGuard";
export { useEduPersonalization, type EduPersonalMessages } from "./useEduPersonalization";

import type { EduPersonalMessages } from "./useEduPersonalization";

/** The bubble text a Writing/Math screen should show instead of its default,
 *  or null to keep the default. Feedback always wins: a name never replaces
 *  something the learner needs to read about their attempt. */
export function personalBubble(
  moment: "intro" | "complete" | null,
  personal: EduPersonalMessages | undefined,
  feedback?: string | null,
): string | null {
  if (feedback || !personal) return null;
  if (moment === "intro") return personal.greeting;
  if (moment === "complete") return personal.milestone;
  return null;
}
