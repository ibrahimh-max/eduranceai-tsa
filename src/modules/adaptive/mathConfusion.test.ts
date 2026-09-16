// Verifies KNOWN_MATH_CONFUSION_PAIRS is actually reachable through the
// module's default relationships (not just via an explicitly-passed
// `relationships` option, as confusion.test.ts's synthetic
// "domain-agnostic integration" suite already covers) — i.e. that a real
// 6/9 mis-tap during ordinary Number Recognition & Counting practice gets
// tracked the same way Reading's b/d confusion is, with zero special-cased
// wiring at the call site.

import { describe, expect, it } from "vitest";
import { createMathTapAttempt, finalizeLearningAttempt } from "./attempts";
import { detectConfusions, getConfusionState } from "./confusion";
import type { LearningAttempt } from "./types";

const STUDENT = "student-math-confusion-test";
const SIX = "math.number.6" as const;
const NINE = "math.number.9" as const;

function instant(index: number): string {
  return `2026-09-16T10:00:${String(index).padStart(2, "0")}.000Z`;
}

function mistap(index: number): LearningAttempt {
  return finalizeLearningAttempt(
    createMathTapAttempt({
      skillId: SIX,
      selectedAnswer: "9",
      expectedAnswer: "6",
      confusedWithSkillId: NINE,
      attemptNumber: 1,
      startedAt: instant(index),
      completedAt: instant(index),
      responseTimeMs: 900,
      activityId: "number-6-count-tap",
    }),
    STUDENT,
    `math-tap-${index}`,
    instant(index),
  );
}

describe("Number Recognition & Counting's known confusion pairs", () => {
  it("detects 6/9 as confirmed after repeated mis-taps, using only the module default", () => {
    // No `relationships` option passed — this must resolve through
    // KNOWN_CONFUSION_RELATIONSHIPS, the same default every production
    // call site (mastery/model.ts) relies on.
    const signals = detectConfusions([mistap(1), mistap(2), mistap(3)]);
    expect(signals).toHaveLength(1);
    expect(signals[0]).toMatchObject({
      sourceSkillId: SIX,
      confusedWithSkillId: NINE,
      domain: "math",
      state: "confirmed",
      active: true,
    });
  });

  it("stays isolated (not surfaced) after a single mis-tap", () => {
    expect(detectConfusions([mistap(1)])).toEqual([]);
    expect(getConfusionState([mistap(1)], SIX, NINE)?.state).toBe("isolated");
  });
});
