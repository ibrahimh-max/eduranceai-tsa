// The decisions, as pure functions over plain values so they can be tested
// without React, storage or a session.

import type { LearningStage } from "@/types";
import {
  milestoneLine,
  newLearnerGreeting,
  returningGreeting,
  type PersonalizationContext,
} from "./copy";
import { learnerFirstName } from "./learnerName";
import { personalMoments } from "./sessionGuard";

/** The new-vs-returning rule. There is no "first login" flag in the data, so
 *  the evidence is the learner's own recorded work: any completed Reading,
 *  Writing or Math item (local cache, merged with Supabase progress where the
 *  screen has hydrated it) means returning; none means new. Never inferred
 *  from the profile's age or created_at. */
export function isReturningLearner(completedItemCounts: readonly number[]): boolean {
  return completedItemCounts.some((count) => count > 0);
}

export interface PersonalizationInput {
  profileName: unknown;
  stage: LearningStage | null;
  returning: boolean;
  context?: PersonalizationContext;
}

/** The greeting, or null if Edu has already greeted in this session. Claims
 *  the moment, so call it once per decision. */
export function claimGreeting(input: PersonalizationInput): string | null {
  if (!personalMoments.claim("greeting")) return null;
  const name = learnerFirstName(input.profileName);
  return input.returning
    ? returningGreeting(name, input.stage, input.context)
    : newLearnerGreeting(name, input.stage);
}

/** The one named milestone line of a session, or null once it's been used. */
export function claimMilestone(
  input: Omit<PersonalizationInput, "returning" | "context">,
): string | null {
  if (!personalMoments.claim("milestone")) return null;
  return milestoneLine(learnerFirstName(input.profileName), input.stage);
}
