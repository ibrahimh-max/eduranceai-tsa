// Edu inside the learner scene. Callers pass one thing — `eduState` (what
// Edu is doing: talking, listening, celebrating…) — and never know how he is
// drawn. Drawing is delegated to an EduRenderer (eduRenderers.ts):
//
//   • imageEduRenderer (today): one pose image per state. Transparent
//     cut-outs when supplied (currently none), otherwise the existing
//     flat-backdrop JPEG poses composited with `mix-blend-mode: multiply`
//     after a small brightness lift, which makes their baked-in light grey
//     backdrop disappear into the scene.
//   • a Rive renderer (later): same `state` input. Swapping it in is a
//     one-line change to DEFAULT_EDU_RENDERER; no caller changes.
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
  const blend = renderer.blendFor(eduState);
  const Renderer = renderer.Component;
  const celebrating = eduState === "celebrating";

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
        data-treatment={blend === "multiply" ? "flat-backdrop" : "cutout"}
        style={{ mixBlendMode: blend }}
        initial={{ opacity: 0, x: -24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 0.9, 0.3, 1] }}
      >
        {/* The celebration hop is transform-only, so reduced motion (via
            LearnerScene's MotionConfig) skips it entirely. */}
        <motion.div
          className="absolute inset-0"
          key={celebrating ? "celebrate" : "rest"}
          animate={celebrating ? CELEBRATE_KEYFRAMES : { y: 0, rotate: 0 }}
          transition={{ duration: 0.9, ease: "easeOut" }}
        >
          {/* Idle breathing is a plain CSS keyframe (covered by the app-wide
              prefers-reduced-motion rule), on its own element so it never
              fights Framer Motion's inline transform. */}
          <div className="absolute inset-0 animate-breathe" style={{ transformOrigin: "50% 100%" }}>
            <Renderer state={eduState} />
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
