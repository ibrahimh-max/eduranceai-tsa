// Edu inside the learner scene. Callers pass one thing — `eduState` (what
// Edu is doing: talking, listening, celebrating…) — and never know how he is
// drawn. Drawing is delegated to an EduRenderer (eduRenderers.ts):
//
//   • imageEduRenderer (fallback): one pose image per state. Transparent
//     cut-outs when supplied (currently none), otherwise the existing
//     flat-backdrop JPEG poses composited with `mix-blend-mode: multiply`
//     after a small brightness lift, which makes their baked-in light grey
//     backdrop disappear into the scene.
//   • riveEduRenderer (default): maps the same state to the authored Rive
//     machine. Reading, Writing and Math remain unaware of Rive internals.
//
// Compositing constraint: the blend is applied on this component's
// outermost blended element, so no ancestor between it and the scene
// background may create a stacking context (see the stacking rule in
// styles.css). Edu is decorative — the image is alt="" and aria-hidden; what
// Edu "says" lives in the FeedbackLayer as real, announced text.

import { motion } from "framer-motion";
import type { EduState } from "@/modules/eduTutor";
import { DEFAULT_EDU_RENDERER, type EduRenderer } from "./eduRenderers";

const CELEBRATE_KEYFRAMES = { y: [0, -22, 0, -9, 0], rotate: [0, -2.5, 2.5, -1, 0] };

export function EduCharacter({
  eduState,
  renderer = DEFAULT_EDU_RENDERER,
}: {
  eduState: EduState;
  renderer?: EduRenderer;
}) {
  const Renderer = renderer.Component;
  const celebrating = eduState === "celebrating";
  const artwork = <Renderer state={eduState} />;

  return (
    // .ls-edu-slot must stay stacking-context free: the light pool and
    // shadow are painted into the scene *before* Edu, so the multiply blend
    // composites him onto them (true colours on the light, a grounded
    // shadow under his feet).
    <div className="ls-edu-slot" data-edu-renderer={renderer.id} data-edu-state={eduState}>
      <div className="ls-edu-light" aria-hidden="true" />
      <div className="ls-edu-shadow" aria-hidden="true" />
      <motion.div
        className="edu-character"
        aria-hidden="true"
        // Rive Edu is simply present: its canvas already fades in (120 ms)
        // once the machine is ready, and the static pose covers the wait. A
        // wrapper fade on top replayed on every remount (loading → lesson)
        // and, wherever rAF is throttled, froze part-way and left him
        // translucent. The legacy image renderer keeps its entrance.
        initial={renderer.motion === "authored" ? false : { opacity: 0, x: -24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 0.9, 0.3, 1] }}
      >
        {renderer.motion === "authored" ? (
          <div className="absolute inset-0">{artwork}</div>
        ) : (
          /* The legacy image renderer keeps its established presentation
             motion. Rive is never keyed/remounted or transformed here. */
          <motion.div
            className="absolute inset-0"
            key={celebrating ? "celebrate" : "rest"}
            animate={celebrating ? CELEBRATE_KEYFRAMES : { y: 0, rotate: 0 }}
            transition={{ duration: 0.9, ease: "easeOut" }}
          >
            <div
              className="absolute inset-0 animate-breathe"
              style={{ transformOrigin: "50% 100%" }}
            >
              {artwork}
            </div>
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}
