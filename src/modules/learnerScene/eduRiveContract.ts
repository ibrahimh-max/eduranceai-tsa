import type { EduState } from "@/modules/eduTutor";

// The shipped asset's contract (Rive format 7.4, @rive-app/canvas 2.42.2):
//
//   artboard        "Edu", 1000 × 1505, transparent background
//   state machine   "eduTutor", one layer
//   input           "State", Number, authored default 2
//   animations      idle · talking · listening · thinking   → looping
//                   pointing · encouraging · helping · celebrating
//                                                         → one-shot, with a
//                     1000 ms exit back to idle. While the app holds one of
//                     those values AnyState re-enters it, so a one-shot
//                     repeats rather than resting.
//   transitions     AnyState routes every State value 0–7, so any state can be
//                   entered from any other.
//
// That contract describes edu-tutor.interim.riv, a corrected build of the
// animator's earlier export: the artboard fill is transparent, `talking` is
// reachable from every state, and the `listening` pose stays in frame. Its
// poses are not registered to a common anchor, which is why the scene frames
// the region they occupy (EDU_RIVE_POSE_FRAME below) instead of the artboard.
//
// edu-tutor.riv is the animator's latest export, kept as supplied but not
// served. Its art is right — transparent, all eight poses on one anchor in a
// 400 × 400 artboard — but every load opens with ~11 s of an opaque NuRive
// watermark splash, and it renames the machine to "edu tutor" and the input to
// "state". Once a clean export without the watermark arrives: point this at
// it, adopt its names and bounds below, collapse EDU_RIVE_POSE_FRAME to the
// full artboard, and delete the interim file.
export const EDU_RIVE_ASSET = "/animations/edu/edu-tutor.interim.riv";

/** The artboard's authored bounds. */
export const EDU_RIVE_ARTBOARD_WIDTH = 1000;
export const EDU_RIVE_ARTBOARD_HEIGHT = 1505;

/** Where the character actually is inside those bounds: the union of all eight
 *  poses' rectangles, computed from the artboard's own keyframes and confirmed
 *  on screen. Edu only ever draws into 7% of the artboard, so the scene frames
 *  this rectangle rather than the whole thing — otherwise he renders at about
 *  26 × 37 CSS px, adrift in empty space. The scene reads these through
 *  --edu-frame-* in styles.css; they are the only place the numbers live. */
export const EDU_RIVE_POSE_FRAME = { x: 327, y: 264, width: 340, height: 337 } as const;
export const EDU_RIVE_ARTBOARD = "Edu";
export const EDU_RIVE_STATE_MACHINE = "eduTutor";
export const EDU_RIVE_STATE_INPUT = "State";
// Official runtime's StateMachineInputType.Number discriminant. Kept here so
// this SSR-safe contract module never evaluates the browser-only Rive bundle.
const EDU_RIVE_NUMBER_INPUT_TYPE = 56;

export const EDU_BEHAVIOR_STATES = [
  "idle",
  "talking",
  "pointing",
  "listening",
  "thinking",
  "encouraging",
  "helping",
  "celebrating",
] as const satisfies readonly EduState[];

// The authored Rive state machine exposes one numeric input. Keep its numeric
// contract private to this adapter layer so lessons continue to speak only in
// semantic Edu states.
const RIVE_VALUE_FOR_STATE = {
  idle: 0,
  talking: 1,
  pointing: 2,
  listening: 3,
  thinking: 4,
  encouraging: 5,
  helping: 6,
  celebrating: 7,
} as const satisfies Record<EduState, number>;

export function riveValueForEduState(state: unknown): number | null {
  if (typeof state !== "string" || !Object.hasOwn(RIVE_VALUE_FOR_STATE, state)) return null;
  return RIVE_VALUE_FOR_STATE[state as EduState];
}

interface RiveInputProbe {
  name: string;
  type: number;
  value: number | boolean;
}

export interface EduRiveProbe {
  activeArtboard: string;
  stateMachineNames: string[];
  stateMachineInputs(name: string): RiveInputProbe[] | undefined;
}

/** Validate the asset contract before the canvas replaces the image fallback. */
export function resolveEduRiveStateInput(rive: EduRiveProbe): RiveInputProbe {
  if (rive.activeArtboard !== EDU_RIVE_ARTBOARD) {
    throw new Error(
      `Edu Rive artboard mismatch: expected ${EDU_RIVE_ARTBOARD}, received ${rive.activeArtboard || "none"}`,
    );
  }
  if (!rive.stateMachineNames.includes(EDU_RIVE_STATE_MACHINE)) {
    throw new Error(`Edu Rive state machine ${EDU_RIVE_STATE_MACHINE} is unavailable`);
  }

  const input = rive
    .stateMachineInputs(EDU_RIVE_STATE_MACHINE)
    ?.find((candidate) => candidate.name === EDU_RIVE_STATE_INPUT);
  if (!input) throw new Error(`Edu Rive input ${EDU_RIVE_STATE_INPUT} is unavailable`);
  if (input.type !== EDU_RIVE_NUMBER_INPUT_TYPE) {
    throw new Error(`Edu Rive input ${EDU_RIVE_STATE_INPUT} must be numeric`);
  }
  return input;
}
