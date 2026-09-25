import type { EduState } from "@/modules/eduTutor";

/** Visual states layered around the existing Writing attempt flow. They do
 * not decide correctness, retries, persistence, or progression. */
export type WritingPresentationState =
  | "intro"
  | "demonstration"
  | "ready_to_trace"
  | "tracing"
  | "evaluating"
  | "success"
  | "retry"
  | "help"
  | "recovery"
  | "complete";

const EDU_STATE_FOR_WRITING: Record<WritingPresentationState, EduState> = {
  intro: "talking",
  demonstration: "helping",
  ready_to_trace: "encouraging",
  tracing: "waiting",
  evaluating: "thinking",
  success: "encouraging",
  retry: "encouraging",
  help: "helping",
  recovery: "waiting",
  complete: "celebrating",
};

export function eduStateForWriting(state: WritingPresentationState): EduState {
  return EDU_STATE_FOR_WRITING[state];
}

export function writingMessage(
  state: WritingPresentationState,
  target: string,
  feedback?: string | null,
): string {
  if (feedback) return feedback;
  switch (state) {
    case "intro":
      return `Let's trace ${target}.`;
    case "demonstration":
      return "Watch me first.";
    case "ready_to_trace":
      return "Start here and follow the line.";
    case "tracing":
      return "Keep going!";
    case "evaluating":
      return "Let me check your trace…";
    case "success":
      return "Great tracing!";
    case "retry":
      return "Almost. Try it once more.";
    case "help":
      return "Let's follow the path together.";
    case "recovery":
      return "Let's try tracing again.";
    case "complete":
      return "You traced every character!";
  }
}
