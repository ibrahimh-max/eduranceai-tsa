// Edu's relationship moments for one learner screen. A screen asks at the two
// natural points (lesson start, lesson complete); this resolves whether Edu
// should speak the learner's name there, using the session guard so nothing
// repeats. The result is bubble text only — see copy.ts for the audio rule.

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "@/modules/auth/session";
import { mathProgress } from "@/modules/math/progress";
import { readingProgress } from "@/modules/reading/progress";
import { writingProgress } from "@/modules/writing/progress";
import type { PersonalizationContext } from "./copy";
import { claimGreeting, claimMilestone, isReturningLearner } from "./decide";

export interface EduPersonalMessages {
  /** Shown in the bubble while the screen is in its intro state. */
  greeting: string | null;
  /** Shown in the bubble while the screen is in its completion state. */
  milestone: string | null;
}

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
  const profile = session.onboarding.profile;
  const [greeting, setGreeting] = useState<string | null>(null);
  const [milestone, setMilestone] = useState<string | null>(null);
  const [wantGreeting, setWantGreeting] = useState<{ context?: PersonalizationContext } | null>(
    null,
  );
  const [wantMilestone, setWantMilestone] = useState(false);
  // Frozen at the first request: later in the session the learner's own
  // completions would otherwise flip "new" into "returning" mid-greeting.
  const returningRef = useRef<boolean | null>(null);

  // Wait until the profile has actually arrived, rather than spend the one
  // greeting on generic copy. Before the auth session resolves the store
  // reports `hydrating: false` with no user and no profile, and a failed
  // profile fetch ends the same way — so "not hydrating" alone is not enough.
  // With no profile there is no learner to greet: say nothing and let the
  // lesson's own prompt stand; the moment stays unclaimed for when it arrives.
  // The same holds for the returning/new evidence (`progressReady`): a request
  // made before it is ready just waits, it is never answered as "new".
  const ready = Boolean(session.user) && !session.hydrating && Boolean(profile) && progressReady;

  useEffect(() => {
    if (!wantGreeting || !ready) return;
    returningRef.current ??= isReturningLearner([
      readingProgress.listCompletedIds().length,
      writingProgress.listCompletedIds().length,
      mathProgress.listCompletedIds().length,
    ]);
    const text = claimGreeting({
      profileName: profile?.name,
      stage: profile?.learningStage ?? null,
      returning: returningRef.current,
      context: wantGreeting.context,
    });
    setWantGreeting(null);
    if (text) setGreeting(text);
  }, [wantGreeting, ready, profile]);

  useEffect(() => {
    if (!wantMilestone || !ready) return;
    const text = claimMilestone({
      profileName: profile?.name,
      stage: profile?.learningStage ?? null,
    });
    setWantMilestone(false);
    if (text) setMilestone(text);
  }, [wantMilestone, ready, profile]);

  // A greeting belongs to the intro it was made for: once the screen moves on
  // it is gone for good (and a request still waiting on the profile lapses).
  useEffect(() => {
    if (introActive) return;
    setGreeting(null);
    setWantGreeting(null);
  }, [introActive]);
  useEffect(() => {
    if (completeActive) return;
    setMilestone(null);
    setWantMilestone(false);
  }, [completeActive]);

  const requestGreeting = useCallback(
    (context?: PersonalizationContext) => setWantGreeting({ context }),
    [],
  );
  const requestMilestone = useCallback(() => setWantMilestone(true), []);

  const personal: EduPersonalMessages = {
    greeting: introActive ? greeting : null,
    milestone: completeActive ? milestone : null,
  };
  return { personal, requestGreeting, requestMilestone };
}
