// Math's action table: which controls MathLearnerScene draws, and which of
// MathPresentationState's handlers may run, in each state. The scene renders
// from `mathControlsFor` and the route's handlers gate themselves with
// `isMathHandlerAllowed`, so a control can't be drawn live while its handler
// refuses to run (or the reverse). Pure; it decides what is allowed, never what
// a click does.
//
// Math's flags are `busy` (an automatic step is in flight) and `recording`.
// Unlike Reading, the state alone does not tell remediation apart from a
// technical-failure pause -- both are "recovery" -- so the table also takes
// `busy`, and treats the reveal states (`help`, and `recovery` while busy) as
// the Math equivalent of Reading's say-it-together remediation.

import type { MathPresentationState } from "./presentation";
import type { MathResponseMode } from "./types";
import { PRACTICE_COPY } from "@/modules/voiceTutor/listenIssue";

export type MathControlId =
  "listen" | "yourTurn" | "practice" | "practiceChoice" | "next" | "choice";
export type MathHandler =
  "onListen" | "onYourTurn" | "onPractice" | "onPracticeChoose" | "onNext" | "onChoose";

export interface MathActionContext {
  busy: boolean;
  /** The microphone is recording. */
  recording: boolean;
  voiceSupported: boolean;
  responseMode: MathResponseMode;
  /** Offer "Practice by tapping" on the recovery screen: after repeated
   *  problems, or at once when the microphone is blocked. */
  offerPractice?: boolean;
  /** Tap practice for a spoken item: the choices, and whether it is done. */
  practiceChoices?: readonly string[];
  practiceDone?: boolean;
}

export interface MathControl {
  id: MathControlId;
  handler: MathHandler;
  label: string;
  enabled: boolean;
  /** For "practiceChoice": one button per entry. */
  choices?: readonly string[];
}

/** The auto-advancing "here is the answer" states: `help` after two misses, and
 *  `recovery` while the neutral reveal is playing (busy). Replay is allowed in
 *  these and the route holds their advance timer while it plays. */
export function isMathRemediation(state: MathPresentationState, busy: boolean): boolean {
  return state === "help" || (state === "recovery" && busy);
}

export function mathControlsFor(
  state: MathPresentationState,
  ctx: MathActionContext,
): MathControl[] {
  if (ctx.responseMode === "tap") {
    return [{ id: "choice", handler: "onChoose", label: "Number choices", enabled: !ctx.busy }];
  }
  const idle = !ctx.busy && !ctx.recording;
  // Tap practice for a spoken item: the choices and "Listen". Practice is
  // never a spoken pass; the route records it as unmeasured.
  if (state === "practice") {
    return [
      {
        id: "practiceChoice",
        handler: "onPracticeChoose",
        label: "Number choices",
        enabled: !ctx.practiceDone,
        choices: ctx.practiceChoices ?? [],
      },
      {
        id: "listen",
        handler: "onListen",
        label: "Listen",
        enabled: !ctx.practiceDone && !ctx.recording,
      },
    ];
  }
  // Replay is blocked only while the mic is recording or the answer is being
  // checked; in the reveal states `busy` is the automatic sequence, not the mic.
  const replayEnabled = isMathRemediation(state, ctx.busy)
    ? !ctx.recording && state !== "evaluating"
    : idle;
  const controls: MathControl[] = [
    { id: "listen", handler: "onListen", label: "Listen", enabled: replayEnabled },
  ];
  controls.push(
    ctx.voiceSupported
      ? { id: "yourTurn", handler: "onYourTurn", label: "Your turn", enabled: idle }
      : // No microphone: practice by tapping is the way through.
        { id: "practice", handler: "onPractice", label: PRACTICE_COPY.button, enabled: !ctx.busy },
  );
  if (ctx.voiceSupported && state === "recovery" && ctx.offerPractice) {
    controls.push({
      id: "practice",
      handler: "onPractice",
      label: PRACTICE_COPY.button,
      enabled: idle,
    });
  }
  controls.push({ id: "next", handler: "onNext", label: "Next", enabled: idle });
  return controls;
}

export function isMathHandlerAllowed(
  state: MathPresentationState,
  ctx: MathActionContext,
  handler: MathHandler,
): boolean {
  return mathControlsFor(state, ctx).some((c) => c.handler === handler && c.enabled);
}

export const MATH_PRESENTATION_STATES: readonly MathPresentationState[] = [
  "intro",
  "instruction",
  "question",
  "listening",
  "responding",
  "evaluating",
  "success",
  "retry",
  "help",
  "recovery",
  "practice",
  "milestone",
  "complete",
];
