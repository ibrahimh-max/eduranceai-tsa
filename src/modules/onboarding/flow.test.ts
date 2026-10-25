import { describe, expect, it } from "vitest";
import {
  destinationForLearner,
  firstRunDestination,
  gradeForOnboardingLevel,
  levelsForStage,
  nextStepAfterLevel,
  ONBOARDING_ENTRY_PATH,
  previousStep,
  sanitizeInternalRedirect,
  stageNeedsBoard,
  SUPPORTED_DIAGNOSTIC_BOARDS,
  transitionMotion,
} from "./flow";

describe("conversational onboarding flow", () => {
  it("uses conversational signup as the shared Landing and direct-entry destination", () => {
    expect(ONBOARDING_ENTRY_PATH).toBe("/signup");
  });

  it("provides stage-specific level choices without inventing lower numeric grades", () => {
    expect(levelsForStage("starting_out").map((item) => item.id)).toEqual(["pre_k", "kg"]);
    expect(levelsForStage("building_basics").map((item) => item.id)).toEqual([
      "grade_1",
      "grade_2",
      "grade_3",
      "grade_4",
      "grade_5",
    ]);
    expect(levelsForStage("growing_skills").map((item) => item.id)).toEqual([
      "grade_6",
      "grade_7",
      "grade_8",
    ]);
    expect(levelsForStage("high_school").map((item) => item.id)).toEqual(["grade_9", "grade_10"]);
  });

  it("continues every supported stage without inventing lower numeric grades", () => {
    expect(gradeForOnboardingLevel("pre_k")).toBeNull();
    expect(gradeForOnboardingLevel("kg")).toBeNull();
    expect(gradeForOnboardingLevel("grade_5")).toBeNull();
    expect(nextStepAfterLevel("starting_out", "kg")).toBe("child");
    expect(nextStepAfterLevel("building_basics", "grade_3")).toBe("child");
    for (const grade of [6, 7, 8, 9, 10] as const) {
      expect(gradeForOnboardingLevel(`grade_${grade}` as const)).toBe(grade);
    }
  });

  it("asks for boards only on the currently supported diagnostic stages", () => {
    expect(stageNeedsBoard("starting_out")).toBe(false);
    expect(stageNeedsBoard("building_basics")).toBe(false);
    expect(stageNeedsBoard("growing_skills")).toBe(true);
    expect(stageNeedsBoard("high_school")).toBe(true);
    expect(SUPPORTED_DIAGNOSTIC_BOARDS.map((board) => board.id)).toEqual(["CBSE", "State"]);
    expect(SUPPORTED_DIAGNOSTIC_BOARDS.map((board) => board.label)).not.toContain("ICSE");
  });

  it("supports deterministic Back/Forward step restoration", () => {
    expect(previousStep("level", "high_school")).toBe("journey");
    expect(previousStep("child", "high_school")).toBe("level");
    expect(previousStep("board", "high_school")).toBe("child");
    expect(previousStep("parent", "high_school")).toBe("board");
    expect(previousStep("contact", "high_school")).toBe("parent");
    expect(previousStep("password", "high_school")).toBe("contact");
  });

  it("routes only first-run supported high-school profiles to Diagnostic", () => {
    expect(firstRunDestination("high_school", 9)).toBe("/diagnostic");
    expect(firstRunDestination("high_school", 10)).toBe("/diagnostic");
    // G8 (launch fixes): every higher grade starts with the diagnostic, and the
    // basics start with Reading (letters first). They used to go to the dashboard.
    expect(firstRunDestination("growing_skills", 6)).toBe("/diagnostic");
    expect(firstRunDestination("growing_skills", 8)).toBe("/diagnostic");
    expect(firstRunDestination("starting_out", null)).toBe("/reading");
    expect(firstRunDestination("building_basics", null)).toBe("/reading");
    expect(destinationForLearner({ firstRun: false, stage: "high_school", grade: 10 })).toBe(
      "/dashboard",
    );
  });

  it("accepts only local login redirects", () => {
    expect(sanitizeInternalRedirect("/report?from=login")).toBe("/report?from=login");
    expect(sanitizeInternalRedirect("https://example.com")).toBeNull();
    expect(sanitizeInternalRedirect("//example.com/path")).toBeNull();
    expect(sanitizeInternalRedirect("/\\example.com")).toBeNull();
  });

  it("removes transform motion when reduced motion is requested", () => {
    const reduced = transitionMotion(true);
    const normal = transitionMotion(false);
    expect(reduced.initial).toEqual({ opacity: 0 });
    expect(reduced.transition.duration).toBe(0);
    expect(normal.initial).toMatchObject({ opacity: 0, y: 14 });
  });
});
