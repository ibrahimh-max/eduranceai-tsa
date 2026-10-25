// Edu's relationship moments for one learner screen: a greeting at lesson
// start and one line at lesson completion. A screen calls `greet` / `celebrate`
// at those two points and gets back the sentence — or null — to hand to the
// teacher controller as `spokenText`, so the learner HEARS their name, not only
// reads it. The same sentence is shown in the bubble, so text and speech can
// never disagree. The session guard keeps each moment to once per session.
//
// Spoken names go through the speech synthesiser (a prerecorded clip cannot
// contain an arbitrary name); with no usable name the caller keeps the existing
// recorded line and the existing generic bubble.

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "@/modules/auth/session";
import { mathProgress } from "@/modules/math/progress";
import { readingProgress } from "@/modules/reading/progress";
import { writingProgress } from "@/modules/writing/progress";
import type { PersonalizationContext } from "./copy";
import { claimGreeting, claimMilestone, isReturningLearner } from "./decide";
import { learnerFirstName } from "./learnerName";

export interface EduPersonalMessages {
  /** Shown in the bubble while the screen is in its intro state. */
  greeting: string | null;
  /** Shown in the bubble while the screen is in its completion state. */
  milestone: string | null;
}

/** How long lesson-start speech will wait for the learner's profile before
 *  going ahead with the generic recorded line. Generous: in practice the
 *  profile is already loaded behind the route's auth guard. */
export const PERSONALIZATION_WAIT_MS = 1500;

export function useEduPersonalization({
  introActive,
  completeActive,
  progressReady,
}: {
  /** True while the screen is showing its intro state. */
  introActive: boolean;
  /** True while the screen is showing its lesson-complete state. */
  completeActive: boolean;
  /** True once this screen's completed-item evidence has been loaded (its
   *  local cache merged with the remote record). Until then "returning"
   *  cannot be told from "new", so the one greeting must not be spent. */
  progressReady: boolean;
}) {
  const session = useSession();
  // The ACTIVE LEARNER's profile: `onboarding.profile` is the student profile
  // saved for the signed-in account. The parent's name lives elsewhere
  // (`session.user.parentName`) and is never read here.
  const profile = session.onboarding.profile;
  const [greeting, setGreeting] = useState<string | null>(null);
  const [milestone, setMilestone] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  // Frozen at the first greeting: later in the session the learner's own
  // completions would otherwise flip "new" into "returning" mid-greeting.
  const returningRef = useRef<boolean | null>(null);
  // The name Edu says aloud with the greeting just claimed (G4).
  const voiceRef = useRef<{ spokenName: string; returningLearner: boolean } | null>(null);

  // A name can only be used once the profile has actually arrived. Before the
  // auth session resolves the store reports `hydrating: false` with no user
  // and no profile, and a failed profile fetch ends the same way — so "not
  // hydrating" alone is not enough. The same goes for the returning/new
  // evidence (`progressReady`).
  const ready = Boolean(session.user) && !session.hydrating && Boolean(profile) && progressReady;

  // If readiness never comes (no profile, offline), stop waiting and let the
  // lesson proceed with its generic recorded line.
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setTimedOut(true), PERSONALIZATION_WAIT_MS);
    return () => clearTimeout(timer);
  }, [ready]);

  /** True once lesson-start speech may proceed: either the name is resolvable
   *  now, or waiting for it has run out. */
  const settled = ready || timedOut;

  const greet = useCallback(
    (context?: PersonalizationContext): string | null => {
      if (!ready) return null;
      returningRef.current ??= isReturningLearner([
        readingProgress.listCompletedIds().length,
        writingProgress.listCompletedIds().length,
        mathProgress.listCompletedIds().length,
      ]);
      const text = claimGreeting({
        profileName: profile?.name,
        stage: profile?.learningStage ?? null,
        returning: returningRef.current,
        context,
      });
      if (text) setGreeting(text);
      const first = learnerFirstName(profile?.name);
      voiceRef.current =
        text && first ? { spokenName: first, returningLearner: returningRef.current } : null;
      return text;
    },
    [ready, profile],
  );

  /** For the lesson_started event: the name to say aloud with the greeting
   *  just claimed by `greet` ("Welcome back," + name), or nothing. */
  const greetingVoice = useCallback(
    (): { spokenName?: string; returningLearner?: boolean } => voiceRef.current ?? {},
    [],
  );

  const celebrate = useCallback((): string | null => {
    if (!ready) return null;
    const text = claimMilestone({
      profileName: profile?.name,
      stage: profile?.learningStage ?? null,
    });
    if (text) setMilestone(text);
    return text;
  }, [ready, profile]);

  // A greeting belongs to the intro it was made for: once the screen moves on
  // it is gone for good.
  useEffect(() => {
    if (!introActive) setGreeting(null);
  }, [introActive]);
  useEffect(() => {
    if (!completeActive) setMilestone(null);
  }, [completeActive]);

  const personal: EduPersonalMessages = {
    greeting: introActive ? greeting : null,
    milestone: completeActive ? milestone : null,
  };
  return { personal, settled, greet, celebrate, greetingVoice };
}
