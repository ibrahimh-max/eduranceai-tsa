// The only chrome during a lesson: Back (top-left), compact lesson progress
// (top-center) and a sound-effects toggle (top-right). No Dashboard/
// Diagnostic/Roadmap/Parents nav — it returns when the learner exits.
//
// The toggle switches the short interaction effects only. It deliberately
// does not mute the word audio: the activity *is* listen-and-repeat, so
// silencing it would break the task rather than serve the learner.

import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Volume2, VolumeX } from "lucide-react";
import { useSfxEnabled } from "@/modules/audio/sfx";
import type { LessonProgress } from "./types";

export function MinimalHUD({
  progress,
  onBack,
  label,
  /** Show the current item's dot as filled (a measured success just landed). */
  currentDone = false,
}: {
  progress: LessonProgress;
  onBack: () => void;
  /** Optional short skill label shown without adding another panel. */
  label?: string;
  currentDone?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const [sfxEnabled, setSfxEnabled] = useSfxEnabled();
  const filled = Math.min(progress.total, progress.completed + (currentDone ? 1 : 0));
  const position = Math.min(progress.total, progress.completed + 1);

  return (
    <header className="ls-hud">
      <button type="button" className="ls-hud-button" aria-label="Back" onClick={onBack}>
        <ArrowLeft className="h-6 w-6" strokeWidth={2.6} aria-hidden="true" />
      </button>
      <div
        className="ls-progress"
        role="progressbar"
        aria-label="Lesson progress"
        aria-valuemin={0}
        aria-valuemax={progress.total}
        aria-valuenow={filled}
        aria-valuetext={`${position} of ${progress.total}`}
      >
        <span className="ls-progress__copy">
          {label && <small>{label}</small>}
          <span>
            {position} of {progress.total}
          </span>
        </span>
        {progress.total > 12 ? (
          <span className="ls-progress__track" aria-hidden="true">
            <motion.span
              className="ls-progress__track-fill"
              initial={false}
              animate={{ scaleX: progress.total > 0 ? filled / progress.total : 0 }}
              transition={
                reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 300, damping: 24 }
              }
            />
          </span>
        ) : (
          <span className="flex items-center gap-2" aria-hidden="true">
            {Array.from({ length: progress.total }, (_, i) => (
              <span key={i} className="ls-progress__dot">
                <motion.span
                  className="ls-progress__fill block"
                  initial={false}
                  animate={{ scaleX: i < filled ? 1 : 0 }}
                  transition={
                    reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 300, damping: 24 }
                  }
                />
              </span>
            ))}
          </span>
        )}
      </div>
      <button
        type="button"
        className="ls-hud-button"
        aria-label="Sound effects"
        aria-pressed={sfxEnabled}
        title={sfxEnabled ? "Sound effects on" : "Sound effects off"}
        onClick={() => setSfxEnabled(!sfxEnabled)}
      >
        {sfxEnabled ? (
          <Volume2 className="h-6 w-6" strokeWidth={2.4} aria-hidden="true" />
        ) : (
          <VolumeX className="h-6 w-6" strokeWidth={2.4} aria-hidden="true" />
        )}
      </button>
    </header>
  );
}
