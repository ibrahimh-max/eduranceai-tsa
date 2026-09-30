import type { EduState } from "@/modules/eduTutor";

export const EDU_RIVE_ASSET = "/animations/edu/edu-tutor.riv";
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
