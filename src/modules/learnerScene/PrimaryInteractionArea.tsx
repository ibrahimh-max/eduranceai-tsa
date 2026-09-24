// One primary action per phase — never every control at once. The mic is a
// single persistent element across the phases where it is the focus
// (ready → listening → processing → incorrect / technical-failure), so its
// rings and wave animate in place rather than remounting.
//
// Continue appears only after a measured success, the "say it together"
// remediation, or lesson completion. The manual "continue without speech
// check" fallback is always visually secondary and only offered when the
// caller says so (after repeated technical failures, or no mic at all).
//
// Keyboard: every action is a real <button>; the primary action takes focus
// on each phase change so Enter/Space always does "the next thing".
// Disabled mic states use aria-disabled (not `disabled`) so focus is never
// lost mid-lesson.

import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, Mic, RotateCcw, Volume2 } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import type { LearnerPhase } from "./types";

export interface PrimaryInteractionAreaProps {
  phase: LearnerPhase;
  micSupported: boolean;
  showManualFallback: boolean;
  onListen: () => unknown;
  onAttempt: () => unknown;
  onContinue: () => unknown;
  onManualContinue: () => unknown;
  continueLabel?: string;
}

type Group = "listen" | "playing" | "mic" | "continue" | "no-mic";

function groupFor(phase: LearnerPhase, micSupported: boolean): Group {
  switch (phase) {
    case "intro":
      return "listen";
    case "listen":
      return "playing";
    case "correct":
    case "remediation":
    case "complete":
      return "continue";
    default:
      return micSupported ? "mic" : "no-mic";
  }
}

function SoundBars({ label }: { label: string }) {
  return (
    <span className="ls-bars" aria-hidden="true" data-label={label}>
      <span />
      <span />
      <span />
      <span />
    </span>
  );
}

function Caption({ children }: { children: ReactNode }) {
  return (
    <span className="ls-caption" aria-hidden="true">
      {children}
    </span>
  );
}

function MicControl({
  phase,
  onAttempt,
  primaryRef,
}: {
  phase: LearnerPhase;
  onAttempt: () => unknown;
  primaryRef: React.RefObject<HTMLButtonElement | null>;
}) {
  const reduceMotion = useReducedMotion();
  const busy = phase === "listening" || phase === "processing";
  const label =
    phase === "listening"
      ? "Listening"
      : phase === "processing"
        ? "Checking your answer"
        : phase === "ready"
          ? "Your turn"
          : "Try again";
  const caption =
    phase === "listening"
      ? "I'm listening…"
      : phase === "processing"
        ? "Checking…"
        : phase === "ready"
          ? "Tap and speak"
          : "Try again";

  return (
    <div className="flex flex-col items-center">
      <button
        ref={primaryRef}
        type="button"
        className="ls-mic"
        aria-label={label}
        aria-disabled={busy || undefined}
        onClick={busy ? undefined : onAttempt}
      >
        {phase === "listening" &&
          !reduceMotion &&
          [0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="ls-mic__ring"
              initial={{ scale: 1, opacity: 0.7 }}
              animate={{ scale: 1.9, opacity: 0 }}
              transition={{ duration: 1.8, repeat: Infinity, delay: i * 0.6, ease: "easeOut" }}
            />
          ))}
        {phase === "listening" && reduceMotion && (
          <span className="ls-mic__ring" style={{ transform: "scale(1.15)" }} />
        )}
        {phase === "processing" ? (
          <SoundBars label="processing" />
        ) : (
          <Mic className="h-[42%] w-[42%]" strokeWidth={2.4} aria-hidden="true" />
        )}
      </button>
      <Caption>{caption}</Caption>
    </div>
  );
}

export function PrimaryInteractionArea({
  phase,
  micSupported,
  showManualFallback,
  onListen,
  onAttempt,
  onContinue,
  onManualContinue,
  continueLabel = "Continue",
}: PrimaryInteractionAreaProps) {
  const primaryRef = useRef<HTMLButtonElement | null>(null);
  const group = groupFor(phase, micSupported);

  useEffect(() => {
    // Programmatic focus only draws a ring for keyboard users (:focus-visible),
    // so this never adds visual noise for touch/mouse.
    primaryRef.current?.focus?.({ preventScroll: true });
  }, [phase]);

  const secondary =
    phase === "ready" || phase === "remediation" ? (
      <button type="button" className="ls-secondary" aria-label="Hear it again" onClick={onListen}>
        <RotateCcw className="h-5 w-5" aria-hidden="true" />
        Hear it again
      </button>
    ) : phase === "incorrect" ? (
      <button type="button" className="ls-secondary" aria-label="Listen again" onClick={onListen}>
        <Volume2 className="h-5 w-5" aria-hidden="true" />
        Listen again
      </button>
    ) : phase === "technical-failure" && showManualFallback ? (
      <button
        type="button"
        className="ls-fallback"
        aria-label="Continue without speech check"
        onClick={onManualContinue}
      >
        <Check className="h-4 w-4" aria-hidden="true" />
        Continue without speech check
      </button>
    ) : null;

  return (
    <div className="ls-actions">
      {/* Enter-only, keyed by control group: the next action appears the
          instant it's needed (no waiting on an exit animation), and an old
          control can never linger in the tree alongside its replacement. */}
      <motion.div
        key={group}
        className="ls-actions__primary flex flex-col items-center"
        initial={{ opacity: 0, y: 14, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.24, ease: [0.22, 0.9, 0.3, 1] }}
      >
        {group === "listen" && (
          <div className="flex flex-col items-center">
            <button
              ref={primaryRef}
              type="button"
              className="ls-mic"
              aria-label="Listen"
              onClick={onListen}
            >
              <Volume2 className="h-[42%] w-[42%]" strokeWidth={2.4} aria-hidden="true" />
            </button>
            <Caption>Listen</Caption>
          </div>
        )}
        {group === "playing" && (
          <div className="flex flex-col items-center" role="status" aria-label="Playing the word">
            <span className="ls-mic" aria-hidden="true" style={{ cursor: "default" }}>
              <SoundBars label="playing" />
            </span>
            <Caption>Listen…</Caption>
          </div>
        )}
        {group === "mic" && (
          <MicControl phase={phase} onAttempt={onAttempt} primaryRef={primaryRef} />
        )}
        {group === "no-mic" && (
          <button
            ref={primaryRef}
            type="button"
            className="ls-primary"
            aria-label="Continue without speech check"
            onClick={onManualContinue}
          >
            <Check className="h-6 w-6" aria-hidden="true" />I said it!
          </button>
        )}
        {group === "continue" && (
          <button
            ref={primaryRef}
            type="button"
            className="ls-primary"
            aria-label={continueLabel}
            onClick={onContinue}
          >
            {continueLabel}
            <ArrowRight className="h-6 w-6" aria-hidden="true" />
          </button>
        )}
      </motion.div>
      {/* Always rendered (even empty) so swapping secondaries never reflows
          the stage. Beside the primary in landscape, below it in portrait. */}
      <div className="ls-actions__secondary">{secondary}</div>
    </div>
  );
}
