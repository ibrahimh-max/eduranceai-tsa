// The single source of truth for which controls exist, and are allowed to act,
// in each learner-scene phase. PrimaryInteractionArea renders its buttons from
// `actionsFor`, and the route's handlers gate themselves with `isHandlerAllowed`
// — so a control can never be drawn in a state where its handler refuses to run
// (the "Hear it again" button in remediation was exactly that: drawn, then
// silently ignored by a `busy` guard the table did not know about).
//
// Pure data and functions; no React, no state. It decides what is *allowed*,
// never what a click *does*.

import type { LearnerPhase } from "./types";

/** Where a control sits. `primary` is the one big action; `secondary` the quiet one. */
export type ControlSlot = "primary" | "secondary";

/** The prop on PrimaryInteractionArea that a control invokes. */
export type ControlHandler = "onListen" | "onAttempt" | "onContinue" | "onManualContinue";

export type ControlId = "listen" | "mic" | "replay" | "continue" | "manualContinue";

/** Layout group: a change of group remounts the primary control. */
export type ControlGroup = "listen" | "playing" | "mic" | "continue" | "no-mic";

export interface ActionContext {
  micSupported: boolean;
  /** The caller's say-so that the manual "continue without speech check" is offered. */
  showManualFallback: boolean;
  /** The microphone is recording or the clip is being transcribed. Replay is
   *  the one thing this blocks everywhere; it is *not* the same as the phase,
   *  because after a technical failure the retry records while the phase still
   *  reads "remediation". */
  micBusy: boolean;
  continueLabel?: string;
}

export interface Control {
  id: ControlId;
  slot: ControlSlot;
  handler: ControlHandler;
  /** The accessible name, and what tests find the button by. */
  label: string;
  /** false = rendered but inert (aria-disabled, no handler). */
  enabled: boolean;
}

export interface ActionSet {
  group: ControlGroup;
  primary: Control | null;
  secondary: Control | null;
}

function groupFor(phase: LearnerPhase, micSupported: boolean): ControlGroup {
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

function micLabel(phase: LearnerPhase): string {
  if (phase === "listening") return "Listening";
  if (phase === "processing") return "Checking your answer";
  if (phase === "ready") return "Your turn";
  return "Try again";
}

const MANUAL_LABEL = "Continue without speech check";

export function actionsFor(phase: LearnerPhase, ctx: ActionContext): ActionSet {
  const group = groupFor(phase, ctx.micSupported);
  const micPhaseBusy = phase === "listening" || phase === "processing";

  let primary: Control | null = null;
  if (group === "listen") {
    primary = {
      id: "listen",
      slot: "primary",
      handler: "onListen",
      label: "Listen",
      enabled: !ctx.micBusy,
    };
  } else if (group === "mic") {
    primary = {
      id: "mic",
      slot: "primary",
      handler: "onAttempt",
      label: micLabel(phase),
      enabled: !micPhaseBusy && !ctx.micBusy,
    };
  } else if (group === "no-mic") {
    primary = {
      id: "manualContinue",
      slot: "primary",
      handler: "onManualContinue",
      label: MANUAL_LABEL,
      enabled: !micPhaseBusy,
    };
  } else if (group === "continue") {
    primary = {
      id: "continue",
      slot: "primary",
      handler: "onContinue",
      label: ctx.continueLabel ?? "Continue",
      enabled: true,
    };
  }

  let secondary: Control | null = null;
  if (phase === "ready" || phase === "remediation") {
    secondary = {
      id: "replay",
      slot: "secondary",
      handler: "onListen",
      label: "Hear it again",
      enabled: !ctx.micBusy,
    };
  } else if (phase === "incorrect") {
    secondary = {
      id: "replay",
      slot: "secondary",
      handler: "onListen",
      label: "Listen again",
      enabled: !ctx.micBusy,
    };
  } else if (phase === "technical-failure" && ctx.showManualFallback) {
    secondary = {
      id: "manualContinue",
      slot: "secondary",
      handler: "onManualContinue",
      label: MANUAL_LABEL,
      enabled: true,
    };
  }
  // Never draw the same control twice (the no-mic primary already is it).
  if (secondary && primary && secondary.id === primary.id) secondary = null;

  return { group, primary, secondary };
}

/** Every control drawn in this phase, primary first. */
export function shownControls(phase: LearnerPhase, ctx: ActionContext): Control[] {
  const { primary, secondary } = actionsFor(phase, ctx);
  return [primary, secondary].filter((c): c is Control => c !== null);
}

/** May the handler behind `handler` run in this phase? True iff a control that
 *  invokes it is drawn *and enabled*. Handlers call this as their guard. */
export function isHandlerAllowed(
  phase: LearnerPhase,
  ctx: ActionContext,
  handler: ControlHandler,
): boolean {
  return shownControls(phase, ctx).some((c) => c.handler === handler && c.enabled);
}

/** The phases, for tests that must cover all of them. */
export const LEARNER_PHASES: readonly LearnerPhase[] = [
  "intro",
  "listen",
  "ready",
  "listening",
  "processing",
  "correct",
  "incorrect",
  "technical-failure",
  "remediation",
  "complete",
];
