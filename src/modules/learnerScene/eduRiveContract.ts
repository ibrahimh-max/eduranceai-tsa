import type { EduState } from "@/modules/eduTutor";

// The shipped asset (edu-tutor.riv, as supplied by the animator):
//
//   artboard        "Edu", 400 × 400
//   state machine   "eduTutor"
//   input           "State", Number, authored default 1
//   states          0 idle · 1 talking · 2 pointing · 3 listening · 4 thinking
//                   · 5 encouraging · 6 helping · 7 celebrating
//
// Served exactly as supplied: nothing in the app patches, masks or filters it.
export const EDU_RIVE_ASSET = "/animations/edu/edu-tutor.riv";

/** The artboard's authored bounds. */
export const EDU_RIVE_ARTBOARD_WIDTH = 400;
export const EDU_RIVE_ARTBOARD_HEIGHT = 400;

/** The region of the artboard the scene shows: all of it. The scene reads these
 *  through --edu-frame-* in styles.css, which mirror them. */
export const EDU_RIVE_POSE_FRAME = { x: 0, y: 0, width: 400, height: 400 } as const;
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
