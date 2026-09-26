import type { EduState } from "@/modules/eduTutor";
import type { MathItem } from "./types";

/** UI-only phases layered over the existing Math scoring and persistence flow. */
export type MathPresentationState =
  | "intro"
  | "instruction"
  | "question"
  | "listening"
  | "responding"
  | "evaluating"
  | "success"
  | "retry"
  | "help"
  | "recovery"
  | "milestone"
  | "complete";

const EDU_STATE_FOR_MATH: Record<MathPresentationState, EduState> = {
  intro: "idle",
  instruction: "pointing",
  question: "idle",
  listening: "listening",
  responding: "idle",
  evaluating: "thinking",
  success: "encouraging",
  retry: "encouraging",
  help: "helping",
  recovery: "idle",
  milestone: "celebrating",
  complete: "celebrating",
};

export function eduStateForMath(state: MathPresentationState): EduState {
  return EDU_STATE_FOR_MATH[state];
}

export function mathPresentationMessage(
  state: MathPresentationState,
  item: MathItem,
  feedback?: string | null,
): string {
  if (feedback) return feedback;
  switch (state) {
    case "intro":
      return item.kind === "count" ? "Let's count together." : "Let's practice numbers.";
    case "instruction":
      return item.kind === "count" ? "Count each shape once." : "Listen to the number.";
    case "question":
      return item.prompt;
    case "listening":
      return "I'm listening…";
    case "responding":
      return "Take your time.";
    case "evaluating":
      return "Let me check…";
    case "success":
      return "Great number work!";
    case "retry":
      return "Almost. Try once more.";
    case "help":
      return `This one is ${item.label}.`;
    case "recovery":
      return "Let's try that again.";
    case "milestone":
      return "Look how many you've finished!";
    case "complete":
      return "You finished number practice!";
  }
}
