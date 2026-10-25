// One primary action per phase — never every control at once. The mic is a
// single persistent element across the phases where it is the focus
// (ready → listening → processing → incorrect / technical-failure), so its
// rings and wave animate in place rather than remounting.
//
// Continue appears only after a measured success, the "say it together"
// remediation, or lesson completion. "Practice by tapping" is always
// visually secondary and only offered when the caller says so (after
// repeated problems hearing the child, at once if the microphone is blocked,
// or as the main action with no microphone at all). Tapping is practice,
// never a spoken pass.
//
// Keyboard: every action is a real <button>; the primary action takes focus
// on each phase change so Enter/Space always does "the next thing".
// Disabled mic states use aria-disabled (not `disabled`) so focus is never
// lost mid-lesson.

import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Hand, Mic, RotateCcw, SkipForward, Volume2 } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { actionsFor, type Control, type ControlHandler } from "./actionTable";
import type { LearnerPhase } from "./types";

export interface PrimaryInteractionAreaProps {
  phase: LearnerPhase;
  micSupported: boolean;
  /** Offer "Practice by tapping" (see the action table). */
  offerPractice: boolean;
  onListen: () => unknown;
  onAttempt: () => unknown;
  onContinue: () => unknown;
  /** Start tap practice. */
  onPractice: () => unknown;
  /** A tap-practice choice was tapped. */
  onChoose: (choice: string) => unknown;
  /** "Skip for now" after the third supported try (re-queues the item). */
  onSkip?: () => unknown;
  continueLabel?: string;
  /** The mic is recording or transcribing — replay is inert while true. */
  micBusy?: boolean;
  practiceChoices?: readonly string[];
  practiceDone?: boolean;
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
  control,
  onAttempt,
  primaryRef,
}: {
  phase: LearnerPhase;
  control: Control;
  onAttempt: () => unknown;
  primaryRef: React.RefObject<HTMLButtonElement | null>;
}) {
  const reduceMotion = useReducedMotion();
  const busy = !control.enabled;
  const label = control.label;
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
  offerPractice,
  onListen,
  onAttempt,
  onContinue,
  onPractice,
  onChoose,
  onSkip = () => {},
  continueLabel = "Continue",
  micBusy = false,
  practiceChoices,
  practiceDone,
}: PrimaryInteractionAreaProps) {
  const primaryRef = useRef<HTMLButtonElement | null>(null);
  // Which controls exist, their labels and whether they are live all come from
  // the action table; the route's handlers read the same table.
  const {
    group,
    primary,
    secondary: secondaryControl,
  } = actionsFor(phase, {
    micSupported,
    offerPractice,
    micBusy,
    continueLabel,
    practiceChoices,
    practiceDone,
  });
  const handlers: Record<Exclude<ControlHandler, "onChoose">, () => unknown> = {
    onListen,
    onAttempt,
    onContinue,
    onPractice,
    onSkip,
  };
  const press = (control: Control) =>
    control.enabled && control.handler !== "onChoose" ? handlers[control.handler] : undefined;

  useEffect(() => {
    // Programmatic focus only draws a ring for keyboard users (:focus-visible),
    // so this never adds visual noise for touch/mouse.
    primaryRef.current?.focus?.({ preventScroll: true });
  }, [phase]);

  const secondary = secondaryControl ? (
    secondaryControl.id === "skip" ? (
      <button
        type="button"
        className="ls-fallback"
        aria-label={secondaryControl.label}
        aria-disabled={!secondaryControl.enabled || undefined}
        onClick={press(secondaryControl)}
      >
        <SkipForward className="h-4 w-4" aria-hidden="true" />
        {secondaryControl.label}
      </button>
    ) : secondaryControl.id === "practice" ? (
      <button
        type="button"
        className="ls-fallback"
        aria-label={secondaryControl.label}
        aria-disabled={!secondaryControl.enabled || undefined}
        onClick={press(secondaryControl)}
      >
        <Hand className="h-4 w-4" aria-hidden="true" />
        {secondaryControl.label}
      </button>
    ) : (
      <button
        type="button"
        className="ls-secondary"
        aria-label={secondaryControl.label}
        aria-disabled={!secondaryControl.enabled || undefined}
        onClick={press(secondaryControl)}
      >
        {phase === "incorrect" ? (
          <Volume2 className="h-5 w-5" aria-hidden="true" />
        ) : (
          <RotateCcw className="h-5 w-5" aria-hidden="true" />
        )}
        {secondaryControl.label}
      </button>
    )
  ) : null;

  return (
    <div className="ls-actions">
      {/* Enter-only, keyed by control group: the next action appears the
          instant it's needed (no waiting on an exit animation), and an old
          control can never linger in the tree alongside its replacement. */}
      <motion.div
        key={group}
        className={`ls-actions__primary flex flex-col items-center${
          group === "practice" ? " ls-actions__primary--choices" : ""
        }`}
        initial={{ opacity: 0, y: 14, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.24, ease: [0.22, 0.9, 0.3, 1] }}
      >
        {group === "listen" && primary && (
          <div className="flex flex-col items-center">
            <button
              ref={primaryRef}
              type="button"
              className="ls-mic"
              aria-label={primary.label}
              aria-disabled={!primary.enabled || undefined}
              onClick={press(primary)}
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
        {group === "mic" && primary && (
          <MicControl
            phase={phase}
            control={primary}
            onAttempt={onAttempt}
            primaryRef={primaryRef}
          />
        )}
        {group === "no-mic" && primary && (
          <button
            ref={primaryRef}
            type="button"
            className="ls-primary"
            aria-label={primary.label}
            aria-disabled={!primary.enabled || undefined}
            onClick={press(primary)}
          >
            <Hand className="h-6 w-6" aria-hidden="true" />
            {primary.label}
          </button>
        )}
        {group === "practice" && primary && (
          <div className="ls-choices" role="group" aria-label={primary.label}>
            {(primary.choices ?? []).map((choice, i) => (
              <button
                key={choice}
                ref={i === 0 ? primaryRef : undefined}
                type="button"
                className="ls-choice"
                aria-label={choice}
                aria-disabled={!primary.enabled || undefined}
                onClick={primary.enabled ? () => onChoose(choice) : undefined}
              >
                {choice}
              </button>
            ))}
          </div>
        )}
        {group === "continue" && primary && (
          <button
            ref={primaryRef}
            type="button"
            className="ls-primary"
            aria-label={primary.label}
            aria-disabled={!primary.enabled || undefined}
            onClick={press(primary)}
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
