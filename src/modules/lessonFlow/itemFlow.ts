// The one rule for what happens after a try, shared by Reading, Math and
// Writing. Pure: no React, no timers, no storage.
//
//   wrong try 1 -> a hint, then the child tries again
//   wrong try 2 -> Edu demonstrates, then the child repeats it
//   wrong try 3 -> Edu says "we'll come back to it later"; "Skip for now"
//                  appears and, when pressed, puts the item back near the end
//                  of today's lesson and marks it for review tomorrow
//
// The child only ever moves to another item after a success, or after
// pressing "Skip for now" on the third supported try. Not-heard, too quiet,
// close and technical problems never use up a try and never move on.

/** Wrong tries before "we'll come back to it later". */
export const SUPPORTED_TRIES = 3;

export type SupportStep = "none" | "hint" | "demonstrate" | "come_back_later";

export type TryResult =
  | "success"
  | "wrong"
  | "close"
  | "not_heard"
  | "too_quiet"
  | "technical";

export interface ItemFlowState {
  /** Wrong (scored, non-matching) tries on this item. */
  wrongTries: number;
  step: SupportStep;
  succeeded: boolean;
}

export type ItemFlowEvent = { type: "result"; result: TryResult } | { type: "skip" } | { type: "next" };

/** What the screen does after an event. Only "advance" and "requeue" ever
 *  leave the item. */
export type ItemFlowEffect = "stay" | "advance" | "requeue";

export const INITIAL_ITEM_FLOW: ItemFlowState = { wrongTries: 0, step: "none", succeeded: false };

/** The support Edu gives after the nth wrong try. */
export function supportAfterWrong(wrongTries: number): SupportStep {
  if (wrongTries <= 0) return "none";
  if (wrongTries === 1) return "hint";
  if (wrongTries === 2) return "demonstrate";
  return "come_back_later";
}

/** "Skip for now" is offered only after the third supported try. */
export function canSkip(state: ItemFlowState): boolean {
  return !state.succeeded && state.step === "come_back_later";
}

/** "Next" / "Continue" is offered only once the item is learned. */
export function canGoNext(state: ItemFlowState): boolean {
  return state.succeeded;
}

export function reduceItemFlow(
  state: ItemFlowState,
  event: ItemFlowEvent,
): { state: ItemFlowState; effect: ItemFlowEffect } {
  if (event.type === "next") {
    return canGoNext(state) ? { state, effect: "advance" } : { state, effect: "stay" };
  }
  if (event.type === "skip") {
    return canSkip(state) ? { state, effect: "requeue" } : { state, effect: "stay" };
  }
  if (state.succeeded) return { state, effect: "stay" };
  switch (event.result) {
    case "success":
      return { state: { ...state, succeeded: true }, effect: "advance" };
    case "wrong": {
      const wrongTries = state.wrongTries + 1;
      return { state: { ...state, wrongTries, step: supportAfterWrong(wrongTries) }, effect: "stay" };
    }
    default:
      // close, not heard, too quiet, technical: never a used try, never a move.
      return { state, effect: "stay" };
  }
}
