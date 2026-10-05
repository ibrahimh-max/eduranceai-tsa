// What Edu says — the one place feedback text appears. A polite live region,
// so every phase change is announced to screen readers as real text (Edu's
// artwork itself is decorative and hidden from assistive tech).
//
// Reduced motion is handled by LearnerScene's MotionConfig: the pop-in's
// movement becomes instant and only the fade remains.

import { motion } from "framer-motion";

/** Past this many characters a message is a sentence, not a one-liner (the
 *  name greeting, a milestone line): it gets the compact bubble so it stays
 *  clear of the board and the mic. */
const LONG_MESSAGE_CHARS = 26;

export function FeedbackLayer({
  message,
  announcement = message,
}: {
  message: string | null;
  announcement?: string | null;
}) {
  return (
    // The live region itself must persist across messages (only its child is
    // re-keyed) or screen readers won't announce the change.
    // `ls-bubble-slot` lets the scene anchor the bubble to Edu (it sits above
    // him, flush to his side) instead of centring it in a column.
    <div aria-live="polite" aria-atomic="true" className="ls-bubble-slot">
      {message ? (
        <motion.p
          key={message}
          className={
            message.length > LONG_MESSAGE_CHARS ? "ls-bubble ls-bubble--long" : "ls-bubble"
          }
          initial={{ opacity: 0, y: 10, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{
            opacity: { duration: 0.2 },
            default: { type: "spring", stiffness: 420, damping: 26 },
          }}
        >
          {message}
        </motion.p>
      ) : null}
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
