import { describe, expect, it } from "vitest";
import { LEARNING_LEVELS, LEARNING_STAGES } from "@/types";
import {
  gradeForLearningLevel,
  learningLevelForGrade,
  learningStageForGrade,
  stageAllowsLevel,
} from "./learningPlacement";

describe("learner placement domain", () => {
  it("keeps the persisted stage values stable", () => {
    expect(LEARNING_STAGES).toEqual([
      "starting_out",
      "building_basics",
      "growing_skills",
      "high_school",
    ]);
  });

  it("keeps every persisted learning level stable", () => {
    expect(LEARNING_LEVELS).toEqual([
      "pre_k",
      "kg",
      "grade_1",
      "grade_2",
      "grade_3",
      "grade_4",
      "grade_5",
      "grade_6",
      "grade_7",
      "grade_8",
      "grade_9",
      "grade_10",
    ]);
  });

  it("derives legacy Grades 6–10 without changing the Grade type", () => {
    expect(learningStageForGrade(6)).toBe("growing_skills");
    expect(learningStageForGrade(10)).toBe("high_school");
    expect(learningLevelForGrade(8)).toBe("grade_8");
    expect(gradeForLearningLevel("grade_8")).toBe(8);
    expect(gradeForLearningLevel("kg")).toBeNull();
  });

  it("rejects cross-stage level combinations", () => {
    expect(stageAllowsLevel("starting_out", "kg")).toBe(true);
    expect(stageAllowsLevel("building_basics", "grade_5")).toBe(true);
    expect(stageAllowsLevel("high_school", "grade_5")).toBe(false);
  });
});
