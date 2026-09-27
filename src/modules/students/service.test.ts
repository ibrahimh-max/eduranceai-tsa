import { describe, expect, it } from "vitest";
import { studentProfileFromRow, studentProfileToRow, type StudentProfileRow } from "./service";

const baseRow: StudentProfileRow = {
  user_id: "00000000-0000-4000-8000-000000000001",
  name: "Aanya",
  age: null,
  school: null,
  grade: 9,
  board: "CBSE",
  learning_stage: null,
  learning_level: null,
  avatar: null,
};

describe("student profile persistence mapping", () => {
  it("derives new placement fields for an existing legacy profile", () => {
    expect(studentProfileFromRow(baseRow)).toMatchObject({
      learningStage: "high_school",
      learningLevel: "grade_9",
      grade: 9,
      board: "CBSE",
    });
  });

  it("persists Starting Out without a fabricated grade or board", () => {
    const row = studentProfileToRow(
      {
        name: "Aanya",
        age: null,
        learningStage: "starting_out",
        learningLevel: "kg",
        grade: null,
        board: null,
        avatar: "🦊",
      },
      baseRow.user_id,
      "2026-09-27T00:00:00.000Z",
    );
    expect(row).toMatchObject({
      learning_stage: "starting_out",
      learning_level: "kg",
      grade: null,
      board: null,
    });
    expect(studentProfileFromRow(row)).toMatchObject({
      learningStage: "starting_out",
      learningLevel: "kg",
      grade: null,
      board: null,
    });
  });

  it("persists Building Basics without a fabricated grade or board", () => {
    const row = studentProfileToRow(
      {
        name: "Aanya",
        age: null,
        learningStage: "building_basics",
        learningLevel: "grade_3",
        grade: null,
        board: null,
        avatar: "🦊",
      },
      baseRow.user_id,
    );
    expect(row.grade).toBeNull();
    expect(row.board).toBeNull();
    expect(row.learning_level).toBe("grade_3");
  });

  it("preserves numeric grade and board for supported Grades 6–10", () => {
    const row = studentProfileToRow(
      {
        name: "Aanya",
        age: null,
        learningStage: "growing_skills",
        learningLevel: "grade_7",
        grade: 7,
        board: "State",
        avatar: "🦊",
      },
      baseRow.user_id,
    );
    expect(row).toMatchObject({
      learning_stage: "growing_skills",
      learning_level: "grade_7",
      grade: 7,
      board: "State",
    });
  });

  it("rejects mismatched or unsupported diagnostic placement", () => {
    expect(() =>
      studentProfileToRow(
        {
          name: "Aanya",
          age: null,
          learningStage: "high_school",
          learningLevel: "grade_10",
          grade: 9,
          board: "CBSE",
          avatar: "🦊",
        },
        baseRow.user_id,
      ),
    ).toThrow(/does not match/i);
    expect(() =>
      studentProfileToRow(
        {
          name: "Aanya",
          age: null,
          learningStage: "high_school",
          learningLevel: "grade_10",
          grade: 10,
          board: "ICSE",
          avatar: "🦊",
        },
        baseRow.user_id,
      ),
    ).toThrow(/supported board/i);
  });
});
