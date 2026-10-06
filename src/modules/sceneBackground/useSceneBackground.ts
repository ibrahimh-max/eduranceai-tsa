// Resolves this learner's background for a screen and folds it into the
// screen's SceneDefinition. Call it once, at the top of the screen component
// that stays mounted for the whole lesson, and pass the result to every
// LearnerScene that screen renders (loading state included) — so the
// background is decided once and every state of the lesson shares it.
//
// Stability, which is the whole point:
//  - selectBackground is a pure function of (screen, child, day).
//  - The day is pinned when the browser session first picks one, so a lesson
//    that runs past midnight never re-rolls mid-way; a new session on a new
//    day gets a fresh pick.
//  - The resolved child id is cached for the tab, so a remount (a different
//    LearnerScene instance, a route revisit) renders the same image on its
//    very first frame instead of flashing through "pending".
//  - Until the child id is known the background is "pending": nothing is
//    drawn but the scene's CSS gradient, so the learner never sees the old
//    default image swap for the chosen one.

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { SceneDefinition } from "@/modules/learnerScene/types";
import { BACKGROUND_POOLS, type SceneScreen } from "./pools";
import { dayKey, selectBackground, type BackgroundOption } from "./selectBackground";

// `edurance.`-prefixed so the auth module's user-switch purge clears it along
// with every other per-user cache in the tab.
const DAY_KEY = "edurance.scene-background-day";

let pinnedDay: string | null = null;
let resolvedChildId: string | null | undefined;

function sessionDay(): string {
  if (pinnedDay) return pinnedDay;
  try {
    pinnedDay = window.sessionStorage.getItem(DAY_KEY);
    if (!pinnedDay) {
      pinnedDay = dayKey();
      window.sessionStorage.setItem(DAY_KEY, pinnedDay);
    }
  } catch {
    // Storage unavailable (private mode etc.): the in-memory pin still holds
    // for this tab, which is all the stability a lesson needs.
    pinnedDay = dayKey();
  }
  return pinnedDay;
}

function pick(screen: SceneScreen, childId: string | null): BackgroundOption | null {
  if (!childId) return null;
  return selectBackground(screen, { childId, day: sessionDay() }, BACKGROUND_POOLS);
}

/** This learner's background for `screen`: `undefined` while the child id is
 *  still resolving, `null` when there is nothing to choose from (empty pool,
 *  no session) and the scene should keep its existing default. */
export function useSceneBackground(screen: SceneScreen): BackgroundOption | null | undefined {
  const [option, setOption] = useState<BackgroundOption | null | undefined>(() =>
    resolvedChildId === undefined ? undefined : pick(screen, resolvedChildId),
  );

  useEffect(() => {
    let alive = true;
    // The same source the lesson itself uses for the student id
    // (useLessonRestoration) — read from the local session, no network.
    supabase.auth
      .getSession()
      .then(({ data }) => {
        resolvedChildId = data.session?.user.id ?? null;
        if (!alive) return;
        const next = pick(screen, resolvedChildId);
        setOption((prev) => (prev && next && prev.src === next.src ? prev : next));
      })
      .catch(() => {
        if (alive) setOption((prev) => (prev === undefined ? null : prev));
      });
    return () => {
      alive = false;
    };
  }, [screen]);

  return option;
}

/** `base` with this learner's chosen image in its background slot. The
 *  scene's own fallback list (and finally its CSS gradient) still applies if
 *  the chosen image fails to load, so the page can never break. */
export function withBackground(
  base: SceneDefinition,
  option: BackgroundOption | null | undefined,
): SceneDefinition {
  if (option === null) return base;
  const background =
    option === undefined
      ? { ...base.layers.background, src: null, pending: true }
      : {
          ...base.layers.background,
          src: option.src,
          position: option.position ?? base.layers.background.position,
          portraitPosition: option.portraitPosition,
          sources: option.sources,
        };
  return { ...base, layers: { ...base.layers, background } };
}

/** The screen's scene with this learner's background — memoised so it is the
 *  same object across every re-render of the lesson. */
export function useSceneWithBackground(
  base: SceneDefinition,
  screen: SceneScreen,
): SceneDefinition {
  const option = useSceneBackground(screen);
  return useMemo(() => withBackground(base, option), [base, option]);
}
