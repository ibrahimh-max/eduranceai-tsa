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
import type { ListenIssue } from "@/modules/voiceTutor/listenIssue";
import { PRACTICE_COPY } from "@/modules/voiceTutor/listenIssue";
import { LADDER_COPY } from "@/modules/lessonFlow/copy";

/** Where a control sits. `primary` is the one big action; `secondary` the quiet one. */
export type ControlSlot = "primary" | "secondary";

/** The prop on PrimaryInteractionArea that a control invokes. */
export type ControlHandler =
  | "onListen"
  | "onAttempt"
  | "onContinue"
  | "onPractice"
  | "onChoose"
  | "onSkip";

export type ControlId = "listen" | "mic" | "replay" | "continue" | "practice" | "choice" | "skip";

/** Layout group: a change of group remounts the primary control. */
export type ControlGroup = "listen" | "playing" | "mic" | "continue" | "no-mic" | "practice";

export interface ActionContext {
  micSupported: boolean;
  /** Offer tap practice from the "couldn't score that" screen: after repeated
   *  problems, at once when the microphone is blocked, or with no microphone. */
  offerPractice: boolean;
  /** The microphone is recording or the clip is being transcribed. Replay and
   *  Continue are inert while true. It is *not* the same as the phase. */
  micBusy: boolean;
  continueLabel?: string;
  /** Why the last attempt could not be scored, on the technical-failure screen. */
  listenIssue?: ListenIssue | null;
  /** Tap practice: the choices offered, and whether the right one was tapped. */
  practiceChoices?: readonly string[];
  practiceDone?: boolean;
}

export interface Control {
  id: ControlId;
  slot: ControlSlot;
  handler: ControlHandler;
  /** The accessible name, and what tests find the button by. */
  label: string;
  /** false = rendered but inert (aria-disabled, no handler). */
  enabled: boolean;
  /** For "choice": one button per entry, each calling onChoose(entry). */
  choices?: readonly string[];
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
    // Edu is showing how it's said. There is no Continue here: an unlearned
    // item is never left by a button that skips it (see lessonFlow/itemFlow).
    case "remediation":
      return "playing";
    case "correct":
    case "complete":
      return "continue";
    case "practice":
      return "practice";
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

export function actionsFor(phase: LearnerPhase, ctx: ActionContext): ActionSet {
  const group = groupFor(phase, ctx.micSupported);
  const micPhaseBusy = phase === "listening" || phase === "processing";
  const practice = (slot: ControlSlot, enabled: boolean): Control => ({
    id: "practice",
    slot,
    handler: "onPractice",
    label: PRACTICE_COPY.button,
    enabled,
  });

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
    // No microphone at all: practice by tapping is the way through.
    primary = practice("primary", !micPhaseBusy);
  } else if (group === "continue") {
    primary = {
      id: "continue",
      slot: "primary",
      handler: "onContinue",
      label: ctx.continueLabel ?? "Continue",
      // Never while the mic is in use: moving on mid-recording would drop the
      // attempt without a result.
      enabled: !ctx.micBusy,
    };
  } else if (group === "practice") {
    primary = {
      id: "choice",
      slot: "primary",
      handler: "onChoose",
      label: "Answer choices",
      enabled: !ctx.practiceDone,
      choices: ctx.practiceChoices ?? [],
    };
  }

  let secondary: Control | null = null;
  if (phase === "later") {
    // Only after the third supported try; it re-queues the item, never
    // finishes it.
    secondary = {
      id: "skip",
      slot: "secondary",
      handler: "onSkip",
      label: LADDER_COPY.skip,
      enabled: !ctx.micBusy,
    };
  } else if (phase === "ready" || phase === "remediation" || phase === "practice") {
    secondary = {
      id: "replay",
      slot: "secondary",
      handler: "onListen",
      label: "Hear it again",
      enabled: !ctx.micBusy && !(phase === "practice" && ctx.practiceDone),
    };
  } else if (phase === "incorrect") {
    secondary = {
      id: "replay",
      slot: "secondary",
      handler: "onListen",
      label: "Listen again",
      enabled: !ctx.micBusy,
    };
  } else if (phase === "technical-failure" && ctx.offerPractice) {
    secondary = practice("secondary", true);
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
  "practice",
  "later",
  "complete",
];
