import { describe, expect, it } from "vitest";
import { eduStateForWriting, writingMessage, type WritingPresentationState } from "./presentation";

describe("Writing presentation states", () => {
  it("maps every state into the existing semantic Edu vocabulary", () => {
    const states: WritingPresentationState[] = [
      "intro",
      "demonstration",
      "ready_to_trace",
      "tracing",
      "evaluating",
      "success",
      "retry",
      "help",
      "recovery",
      "complete",
    ];
    expect(states.map(eduStateForWriting)).toEqual([
      "idle",
      "pointing",
      "idle",
      "idle",
      "thinking",
      "celebrating",
      "encouraging",
      "helping",
      "idle",
      "celebrating",
    ]);
  });

  it("keeps technical recovery neutral and allows caller feedback to win", () => {
    expect(writingMessage("recovery", "A")).toBe("Let's try tracing again.");
    expect(writingMessage("success", "A", "Wonderful!")).toBe("Wonderful!");
  });
});
