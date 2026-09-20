// Larger, more present Edu for Reading/Writing/Math — a character in the
// scene rather than a small square photo. Reuses EduAvatar and its
// existing expression system exactly as-is (modules/eduTutor/ still owns
// every expression decision); this component only adds a soft warm glow
// "stage" behind it and, on a celebration, the shared edu-celebrate pulse
// (styles.css) — no new art assets, no separate expression system.

import { EduAvatar, type EduExpression, type EduSize } from "@/components/EduAvatar";

export function PracticeEduStage({
  expression,
  size = "xl",
  celebrate = false,
}: {
  expression: EduExpression;
  size?: EduSize;
  /** True for one render pulse right after a correct/celebrate outcome —
   *  callers pass this from the same banner state that already drives
   *  the practice card's own celebration styling. */
  celebrate?: boolean;
}) {
  return (
    <div className="relative flex items-center justify-center">
      <div
        aria-hidden="true"
        className={`absolute inset-0 -z-10 rounded-full blur-2xl transition-opacity duration-500 ${
          celebrate ? "opacity-80" : "opacity-45"
        }`}
        style={{ background: "var(--gradient-warm)" }}
      />
      <EduAvatar
        expression={expression}
        size={size}
        className={celebrate ? "animate-celebrate" : undefined}
      />
    </div>
  );
}
