import type { SfxId } from "@/data/audio/sfx";
import type { LearnerPhase } from "./types";

/** Which short effect (if any) reinforces a phase transition. Returns null on
 *  first render (`previous === null`) and when nothing changed, so an effect
 *  only ever follows something the learner just did. */
export function effectForPhase(previous: LearnerPhase | null, next: LearnerPhase): SfxId | null {
  if (previous === null || previous === next) return null;
  switch (next) {
    case "correct":
      return "correct";
    case "incorrect":
    case "technical-failure":
    case "later":
      return "gentle";
    case "complete":
      return "milestone";
    default:
      return null;
  }
}
