// The full-screen lesson shell. Pure layout: it owns the scene layers and the
// stage grid, and places whatever it's given into named slots. It knows
// nothing about Reading — Writing's mini-game (or any future activity) can
// fill the same slots with different content.
//
//   LearnerScene
//   ├── SceneBackground         (layered asset slots, behind Edu)
//   ├── MinimalHUD              (`hud` slot)
//   ├── EduCharacter + Feedback (`character` / `feedback` slots)
//   ├── LearningObjectArea      (`object` slot, + RewardEffects)
//   ├── PrimaryInteractionArea  (`actions` slot)
//   └── SceneForeground         (above Edu, below UI)

import { MotionConfig } from "framer-motion";
import type { ReactNode } from "react";
import { SceneBackground, SceneForeground } from "./SceneBackground";
import type { SceneDefinition } from "./types";

export function LearnerScene({
  scene,
  label,
  activity,
  hud,
  character,
  feedback,
  object,
  actions,
}: {
  scene: SceneDefinition;
  /** Accessible name of the activity, e.g. "Reading practice". */
  label: string;
  /** Optional presentation variant. It only scopes layout styling; the
   *  scene remains unaware of domain logic. */
  activity?: "reading" | "writing" | "math";
  hud?: ReactNode;
  character?: ReactNode;
  feedback?: ReactNode;
  object?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    // reducedMotion="user": for learners with prefers-reduced-motion, every
    // transform animation inside the scene becomes instant while gentle
    // opacity fades remain. Doing this centrally (instead of branching each
    // component's `initial` on useReducedMotion) also keeps the server
    // render and the first client render identical — that hook is false on
    // the server and true on the client, which caused a hydration mismatch.
    <MotionConfig reducedMotion="user">
      <main
        id="main-content"
        className="learner-scene"
        aria-label={label}
        data-scene={scene.id}
        data-activity={activity}
      >
        <SceneBackground scene={scene} />
        {/* No z-index / transform / opacity on anything from here down to
            the Edu slot — see the stacking rule in styles.css. */}
        <div className="ls-content">
          {hud}
          <div className="ls-stage">
            <div className="ls-edu-cell">
              {feedback}
              {character}
            </div>
            <div className="ls-object-cell">{object}</div>
            <div className="ls-actions-cell">{actions}</div>
          </div>
        </div>
        <SceneForeground scene={scene} />
      </main>
    </MotionConfig>
  );
}
