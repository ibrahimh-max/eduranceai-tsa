// Pre-placement profiles (Grades 6-10, created before learning_stage /
// learning_level existed) must reach the right dashboard through the
// service's compatibility derivation — without being sent back through
// onboarding and without the dashboard carrying its own fallback logic.

import { describe, expect, it } from "vitest";
import { studentProfileFromRow, type StudentProfileRow } from "@/modules/students/service";
import { buildDashboardPlan, type SubjectProgress } from "./plan";

const empty: SubjectProgress = { completed: 0, total: 26, nextLabel: null };

function legacyRow(grade: number): StudentProfileRow {
  return {
    user_id: "00000000-0000-4000-8000-000000000001",
    name: "Aanya",
    age: null,
    school: null,
    grade,
    board: "CBSE",
    learning_stage: null,
    learning_level: null,
    avatar: null,
  };
}

function planFor(grade: number) {
  const profile = studentProfileFromRow(legacyRow(grade));
  return {
    profile,
    plan: buildDashboardPlan({
      name: profile.name,
      stage: profile.learningStage,
      level: profile.learningLevel,
      hour: 10,
      hasDiagnostic: false,
      topPriorityConcept: null,
      priorityConceptCount: 0,
      diagnosticScore: null,
      diagnosticMinutes: 40,
      reading: empty,
      writing: empty,
      numbers: empty,
      pulseDue: false,
    }),
  };
}

describe("legacy Grade 6–10 profiles with null placement", () => {
  it.each([6, 7, 8])("Grade %i derives Growing Skills and gets its dashboard", (grade) => {
    const { profile, plan } = planFor(grade);
    expect(profile.learningStage).toBe("growing_skills");
    expect(profile.learningLevel).toBe(`grade_${grade}`);
    expect(plan.contextLabel).toBe(`Grade ${grade}`);
    expect(plan.primary.to).toBe("/diagnostic");
    // Early-years Numbers is never offered as Grade 6-8 maths.
    expect(plan.worlds.map((w) => w.to)).not.toContain("/math");
  });

  it.each([9, 10])("Grade %i derives High School and gets its dashboard", (grade) => {
    const { profile, plan } = planFor(grade);
    expect(profile.learningStage).toBe("high_school");
    expect(profile.learningLevel).toBe(`grade_${grade}`);
    expect(plan.primary.kind).toBe("diagnostic");
    expect(plan.worlds).toEqual([]);
  });

  it("keeps the legacy grade and board intact", () => {
    const { profile } = planFor(8);
    expect(profile.grade).toBe(8);
    expect(profile.board).toBe("CBSE");
  });
});
