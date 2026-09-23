// Edu, sitting in the scene (lower-left, per the supplied background's
// own composition — the bean-bag/cushion nook painted there) with a
// speech-bubble line beside him. Reuses EduAvatar and
// modules/eduTutor/decideExpression.ts exactly as they are — this
// component only positions them and adds the bubble; it invents no new
// expression or art.
//
// Responsive footprint, not just responsive font size: at "lg" Edu (160px)
// plus a side-by-side bubble can reach ~350px wide, which overlaps the
// centered Listen/Mic/Next column on a 375px-wide phone (that column is
// untouched, pre-existing layout — this component works around it rather
// than the other way around, since only the visual layer is in scope this
// round). Below `sm`, the bubble stacks above Edu instead of beside him
// and both are scaled down, keeping the whole thing inside the left ~30%
// of a narrow viewport; at `sm` and up it's the full side-by-side "lg"
// presentation.

import { motion, useReducedMotion } from "framer-motion";
import { EduAvatar, type EduExpression } from "@/components/EduAvatar";
import { speechBubbleMessage } from "@/modules/eduTutor";

export function EduWithBubble({
  expression,
  /** Overrides decideExpression's default line for this pose — used for
   *  the one state eduTutor has no way to know about itself (the mic is
   *  actively listening), since that's Voice Tutor's signal, not an
   *  expression. Falls back to speechBubbleMessage(expression) when
   *  omitted. */
  message,
  celebrate = false,
}: {
  expression: EduExpression;
  message?: string;
  celebrate?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const text = message ?? speechBubbleMessage(expression);

  return (
    <div className="fixed bottom-2 left-2 z-10 flex flex-col items-start gap-1.5 sm:bottom-8 sm:left-8 sm:flex-row sm:items-end sm:gap-3">
      <motion.div
        key={text}
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 0.9, 0.3, 1], delay: 0.1 }}
        className="order-1 max-w-[7.5rem] rounded-2xl bg-white/95 px-3 py-2 text-xs font-bold text-foreground shadow-lg sm:order-2 sm:mb-6 sm:max-w-[13rem] sm:px-4 sm:py-2.5 sm:text-base"
      >
        {text}
      </motion.div>

      {/* Two nested wrappers on purpose: this outer one carries the
          responsive size (a plain Tailwind `scale-*` class) so it never
          fights the inner motion.div's own animate-driven transform —
          framer-motion sets `transform` as an inline style, which would
          silently win over (and erase) a Tailwind transform class on the
          very same element. */}
      <div className="order-2 origin-bottom-left scale-[0.6] sm:order-1 sm:scale-100">
        <motion.div
          key={expression}
          initial={reduceMotion ? false : { opacity: 0, scale: 0.9 }}
          animate={
            celebrate && !reduceMotion
              ? { opacity: 1, scale: [1, 1.08, 1], rotate: [0, -3, 3, 0] }
              : { opacity: 1, scale: 1 }
          }
          transition={{ duration: celebrate ? 0.6 : 0.35, ease: [0.22, 0.9, 0.3, 1] }}
        >
          <EduAvatar expression={expression} size="lg" />
        </motion.div>
      </div>
    </div>
  );
}
