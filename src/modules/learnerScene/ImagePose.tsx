// The image renderer's drawing: one pose image per Edu state, crossfaded
// with a small settle on change. Uses a transparent cut-out when one has been
// supplied (eduCutouts.ts — currently empty), otherwise the existing
// flat-backdrop JPEG pose from the shared registry.

import { AnimatePresence, motion } from "framer-motion";
import { eduArtworkSrc } from "@/components/eduArtwork";
import { EDU_CUTOUTS } from "./eduCutouts";
import type { EduRendererProps } from "./eduRenderers";

export function ImagePose({ state }: EduRendererProps) {
  const src = EDU_CUTOUTS[state] ?? eduArtworkSrc(state);
  return (
    <div className="edu-character__art">
      {/* Reduced motion (via LearnerScene's MotionConfig) keeps only the
          crossfade. */}
      <AnimatePresence initial={false}>
        <motion.img
          key={src}
          src={src}
          alt=""
          draggable={false}
          decoding="async"
          initial={{ opacity: 0, y: 10, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.38, ease: [0.22, 0.9, 0.3, 1] }}
        />
      </AnimatePresence>
    </div>
  );
}
