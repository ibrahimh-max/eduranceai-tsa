import { describe, expect, it } from "vitest";
import { buildDashboardPlan, type DashboardInputs, type SubjectProgress } from "./plan";
import { LEARNING_STAGES, type LearningStage } from "@/types";

const none: SubjectProgress = { completed: 0, total: 26, nextLabel: null };
const started: SubjectProgress = { completed: 7, total: 26, nextLabel: "H" };

const LEVEL: Record<LearningStage, DashboardInputs["level"]> = {
  starting_out: "kg",
  building_basics: "grade_3",
  growing_skills: "grade_7",
  high_school: "grade_10",
};

function inputs(over: Partial<DashboardInputs> = {}): DashboardInputs {
  const stage = over.stage ?? "starting_out";
  return {
    name: "Aarav",
    stage,
    level: over.level ?? LEVEL[stage],
    hour: 14,
    hasDiagnostic: false,
    topPriorityConcept: null,
    priorityConceptCount: 0,
    diagnosticScore: null,
    diagnosticMinutes: 40,
    reading: none,
    writing: none,
    numbers: none,
    pulseDue: false,
    ...over,
  };
}

const allText = (plan: ReturnType<typeof buildDashboardPlan>) => JSON.stringify(plan).toLowerCase();

describe("every stage renders a usable plan", () => {
  it.each(LEARNING_STAGES)("%s has a greeting and exactly one primary action", (stage) => {
    const plan = buildDashboardPlan(inputs({ stage, level: LEVEL[stage] }));
    expect(plan.greeting).toContain("Aarav");
    expect(plan.primary.cta.length).toBeGreaterThan(0);
    expect(plan.primary.to.startsWith("/")).toBe(true);
    expect(plan.supportLine.length).toBeGreaterThan(0);
    expect(plan.secondary.length).toBeGreaterThan(0);
  });

  it.each(LEARNING_STAGES)("%s never shows a streak, percentage bar or fake chart", (stage) => {
    const plan = buildDashboardPlan(
      inputs({
        stage,
        level: LEVEL[stage],
        reading: started,
        hasDiagnostic: true,
        diagnosticScore: 63,
      }),
    );
    const text = allText(plan);
    expect(text).not.toContain("streak");
    expect(text).not.toContain("day in a row");
    // The only % allowed anywhere is the real diagnostic score.
    for (const stat of plan.progress.stats) {
      if (stat.value.includes("%")) expect(stat.label).toBe("Diagnostic score");
    }
  });

  it("greets by time of day", () => {
    expect(buildDashboardPlan(inputs({ hour: 8 })).greeting).toBe("Good morning, Aarav");
    expect(buildDashboardPlan(inputs({ hour: 14 })).greeting).toBe("Good afternoon, Aarav");
    expect(buildDashboardPlan(inputs({ hour: 20 })).greeting).toBe("Good evening, Aarav");
  });
});

describe("starting_out", () => {
  it("leads with Reading, Writing and Numbers as learning worlds", () => {
    const plan = buildDashboardPlan(inputs({ stage: "starting_out" }));
    expect(plan.worlds.map((w) => w.id)).toEqual(["reading", "writing", "numbers"]);
    expect(plan.worlds.map((w) => w.to)).toEqual(["/reading", "/writing", "/math"]);
    expect(plan.worldsHeading).toBe("Learning worlds");
  });

  it("never offers the Grades 6–10 diagnostic to an early learner", () => {
    const plan = buildDashboardPlan(inputs({ stage: "starting_out", reading: started }));
    expect(plan.primary.to).not.toBe("/diagnostic");
    expect(plan.secondary.map((l) => l.to)).not.toContain("/diagnostic");
    expect(plan.secondary.map((l) => l.to)).not.toContain("/report");
    expect(allText(plan)).not.toContain("diagnostic");
  });

  it("starts with Reading when nothing has been practised", () => {
    const plan = buildDashboardPlan(inputs({ stage: "starting_out" }));
    expect(plan.primary.kind).toBe("start-subject");
    expect(plan.primary.to).toBe("/reading");
    expect(plan.worlds.every((w) => w.cta === "Start")).toBe(true);
    expect(plan.worlds.every((w) => w.status === "Not started yet")).toBe(true);
  });

  it("continues the subject with the most progress, naming the next item", () => {
    const plan = buildDashboardPlan(
      inputs({
        stage: "starting_out",
        reading: { completed: 3, total: 26, nextLabel: "D" },
        numbers: { completed: 9, total: 21, nextLabel: "7" },
      }),
    );
    expect(plan.primary.kind).toBe("continue-subject");
    expect(plan.primary.to).toBe("/math");
    expect(plan.primary.detail).toBe("Next: 7");
  });

  it("counts a stage-scoped subject in its own unit", () => {
    const plan = buildDashboardPlan(
      inputs({
        stage: "starting_out",
        reading: { completed: 3, total: 52, nextLabel: "D", unit: "letters" },
      }),
    );
    expect(plan.progress.stats).toEqual([{ label: "Reading", value: "3 of 52 letters" }]);
  });

  it("shows real completion counts, never an invented percentage", () => {
    const plan = buildDashboardPlan(
      inputs({ stage: "starting_out", writing: { completed: 4, total: 36, nextLabel: "C" } }),
    );
    expect(plan.progress.stats).toEqual([{ label: "Writing", value: "4 of 36 done" }]);
    expect(plan.progress.emptyMessage).toBeNull();
  });
});

describe("building_basics is honest about partial Grade 1–5 content", () => {
  const plan = buildDashboardPlan(inputs({ stage: "building_basics" }));

  it("offers the foundational practice that exists", () => {
    expect(plan.worlds.map((w) => w.id)).toEqual(["reading", "writing", "numbers"]);
    expect(plan.worldsHeading).toBe("Foundational practice");
  });

  it("never claims a complete grade-aligned curriculum", () => {
    // The caveat must be present and must be a negation.
    expect(plan.worldsNote).toMatch(/not a full Grade 1–5 curriculum/i);
    const text = allText(plan);
    // Any mention of a full/complete curriculum has to be negated.
    for (const match of text.matchAll(/(full|complete)\s+(grade[^.]*)?curriculum/g)) {
      const before = text.slice(Math.max(0, match.index - 24), match.index);
      expect(before, `unqualified curriculum claim: "${match[0]}"`).toMatch(/\bnot\b|isn't|no\b/);
    }
    expect(text).not.toContain("curriculum ready");
    expect(text).not.toContain("all of grade");
  });

  it("uses building language, not assessment language", () => {
    expect(plan.supportLine).toMatch(/basics/i);
    expect(plan.primary.to).not.toBe("/diagnostic");
  });
});

describe("growing_skills never presents early Numbers as Grade 6–8 maths", () => {
  it("excludes the early-years Numbers world entirely", () => {
    const plan = buildDashboardPlan(inputs({ stage: "growing_skills" }));
    expect(plan.worlds.map((w) => w.id)).toEqual(["reading", "writing"]);
    expect(plan.worlds.map((w) => w.to)).not.toContain("/math");
  });

  it("labels the literacy scenes as foundational and says maths is not covered", () => {
    const plan = buildDashboardPlan(inputs({ stage: "growing_skills" }));
    expect(plan.worldsHeading).toBe("Foundational literacy practice");
    expect(plan.worldsNote).toMatch(/Grade 6–8 subject content isn't available yet/i);
  });

  it("leads with the diagnostic when there isn't one yet", () => {
    const plan = buildDashboardPlan(inputs({ stage: "growing_skills" }));
    expect(plan.primary.kind).toBe("diagnostic");
    expect(plan.primary.to).toBe("/diagnostic");
  });
});

describe("high_school", () => {
  it("states the diagnostic's real time limit, not a guess", () => {
    const plan = buildDashboardPlan(inputs({ stage: "high_school", diagnosticMinutes: 40 }));
    expect(plan.primary.detail).toMatch(/^About 40 minutes\./);
  });

  it("makes the diagnostic the dominant action when none exists", () => {
    const plan = buildDashboardPlan(inputs({ stage: "high_school" }));
    expect(plan.primary.kind).toBe("diagnostic");
    expect(plan.primary.to).toBe("/diagnostic");
    expect(plan.progress.emptyMessage).toMatch(/take your diagnostic/i);
    // Nothing else may compete with it.
    expect(plan.secondary.map((l) => l.to)).toEqual(["/parent"]);
  });

  it("surfaces the next step instead of re-pitching the diagnostic once complete", () => {
    const plan = buildDashboardPlan(
      inputs({
        stage: "high_school",
        hasDiagnostic: true,
        diagnosticScore: 63,
        topPriorityConcept: "Linear equations",
        priorityConceptCount: 2,
      }),
    );
    expect(plan.primary.kind).toBe("next-step");
    expect(plan.primary.title).toBe("Linear equations");
    expect(plan.primary.to).toBe("/queue");
    expect(plan.primary.eyebrow).toMatch(/what to work on next/i);
    // The hero line must not just repeat the primary panel's eyebrow.
    expect(plan.supportLine.toLowerCase()).not.toContain("what to work on next");
    expect(plan.progress.stats).toEqual([
      { label: "Diagnostic score", value: "63%" },
      { label: "Priority concepts", value: "2" },
    ]);
    // Retaking is available but demoted.
    const secondary = plan.secondary.map((l) => l.to);
    expect(secondary).toContain("/report");
    expect(secondary).toContain("/queue");
    expect(secondary.indexOf("/diagnostic")).toBeGreaterThan(secondary.indexOf("/report"));
  });

  it("never surfaces the early-years learner scenes", () => {
    const plan = buildDashboardPlan(inputs({ stage: "high_school", hasDiagnostic: true }));
    expect(plan.worlds).toEqual([]);
    expect(plan.worldsHeading).toBeNull();
    const secondary = plan.secondary.map((l) => l.to);
    expect(secondary).not.toContain("/reading");
    expect(secondary).not.toContain("/writing");
    expect(secondary).not.toContain("/math");
  });

  it("only offers the weekly check when it is actually due", () => {
    const base = { stage: "high_school" as const, hasDiagnostic: true };
    expect(buildDashboardPlan(inputs(base)).secondary.map((l) => l.to)).not.toContain("/pulse");
    expect(
      buildDashboardPlan(inputs({ ...base, pulseDue: true })).secondary.map((l) => l.to),
    ).toContain("/pulse");
  });
});

describe("empty states give a next action instead of a dash", () => {
  it.each(LEARNING_STAGES)("%s has no placeholder dashes", (stage) => {
    const plan = buildDashboardPlan(inputs({ stage, level: LEVEL[stage] }));
    const text = JSON.stringify(plan);
    expect(text).not.toContain('"—"');
    expect(text).not.toContain('"--"');
    expect(plan.progress.stats.length > 0 || Boolean(plan.progress.emptyMessage)).toBe(true);
  });

  it("explains what to do when nothing is practised yet", () => {
    const plan = buildDashboardPlan(inputs({ stage: "starting_out" }));
    expect(plan.progress.stats).toEqual([]);
    expect(plan.progress.emptyMessage).toMatch(/pick a world/i);
  });
});
