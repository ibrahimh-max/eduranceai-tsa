// Edu, sitting in the scene — part of the normal page flow (not fixed),
// between the word card and the action buttons. Previous round pinned him
// fixed bottom-left, which is exactly what caused a real overlap bug with
// the button row at 375px width (see docs/READING_SCENE_REDESIGN.md). In
// flow, he can never collide with anything below him regardless of
// viewport — the column just stacks taller — and he naturally reads as
// "sitting low in the scene" because he's the element right above the
// controls at the bottom of the page.
//
// Reuses EduAvatar and modules/eduTutor/decideExpression.ts exactly as
// they are — this component only positions/sizes/animates them and adds
// the bubble; it invents no new expression or art.
//
// The shipped Edu artwork (public/edu/*.png.jpg) is a real JPEG with no
// alpha channel — there is no "transparent" version of these files, and
// there was never a CSS container drawing the visible light-grey square;
// it's baked into the image's own pixels, the same on every screen Edu
// already appears on. `mix-blend-mode: multiply` (the standard fix for a
// light/near-white flat backdrop) was tried here and verified in a real
// browser — including an isolated test ruling out React/Framer
// Motion/position:fixed interference — but produced no visible change on
// this <img> in this environment, so it was not kept rather than ship a
// no-op. Edu renders the same plain way every other screen already
// treats him.
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { EduAvatar, type EduExpression } from "@/components/EduAvatar";
import { speechBubbleMessage } from "@/modules/eduTutor";

const BUBBLE_VISIBLE_MS = 2400;

export function EduGuide({
  expression,
  /** Overrides decideExpression's default line for this pose — used for
   *  the states eduTutor has no way to know about itself (mic listening,
   *  waiting after Listen, checking the answer), since those are Voice
   *  Tutor/UI-flow signals, not expressions. Falls back to
   *  speechBubbleMessage(expression) when omitted. */
  message,
  celebrate = false,
}: {
  expression: EduExpression;
  message?: string;
  celebrate?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const text = message ?? speechBubbleMessage(expression);
  const [bubbleVisible, setBubbleVisible] = useState(true);
  const hideTimerRef = useRef<number | null>(null);

  // Bubble shows only on a state transition (a new `text`), not
  // permanently — it fades back out a couple seconds later instead of
  // sitting on screen as a persistent label.
  useEffect(() => {
    setBubbleVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => setBubbleVisible(false), BUBBLE_VISIBLE_MS);
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [text]);

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="h-10 sm:h-12">
        {bubbleVisible && (
          <motion.div
            key={text}
            initial={reduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 0.9, 0.3, 1] }}
            className="max-w-[16rem] rounded-2xl bg-white/95 px-4 py-2 text-center text-sm font-bold text-foreground shadow-lg sm:max-w-xs sm:text-base"
          >
            {text}
          </motion.div>
        )}
      </div>

      {/* Three nested wrappers on purpose — each owns exactly one
          transform-affecting concern so none of them fight over the same
          element's `transform`/`style` (the previous round's documented
          lesson: Framer Motion writes `transform` as an inline style,
          which silently wins over a Tailwind class, and a CSS @keyframes
          animation in turn overrides an inline style — mixing more than
          one of these on a single element drops one of them silently).
          Outer: responsive Tailwind scale (mobile vs desktop size).
          Middle: the plain-CSS breathing keyframe (idle animation).
          Inner: Framer Motion's own animated transform (celebrate bounce /
          entrance), the only one that needs useReducedMotion() explicitly
          — the breathing keyframe is already covered by the app-wide
          `prefers-reduced-motion` media query in styles.css. */}
      <div className="scale-[0.62] sm:scale-[0.83]">
        <div className="animate-breathe">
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
            <EduAvatar expression={expression} size="xl" />
          </motion.div>
        </div>
      </div>
    </div>
  );
}
