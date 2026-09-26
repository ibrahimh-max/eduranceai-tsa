import { describe, expect, it } from "vitest";
import { getMathItemById } from "./index";
import {
  eduStateForMath,
  mathPresentationMessage,
  type MathPresentationState,
} from "./presentation";

describe("Math presentation states", () => {
  it("maps every UI phase into the existing semantic Edu vocabulary", () => {
    const states: MathPresentationState[] = [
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
      "milestone",
      "complete",
    ];
    expect(states.map(eduStateForMath)).toEqual([
      "idle",
      "pointing",
      "idle",
      "listening",
      "idle",
      "thinking",
      "encouraging",
      "encouraging",
      "helping",
      "idle",
      "celebrating",
      "celebrating",
    ]);
  });

  it("keeps visual instructions available without audio", () => {
    const recognize = getMathItemById("number-7-recognize")!;
    const count = getMathItemById("number-7-count-tap")!;
    expect(mathPresentationMessage("question", recognize)).toBe("What number is this?");
    expect(mathPresentationMessage("instruction", count)).toBe("Count each shape once.");
  });
});
