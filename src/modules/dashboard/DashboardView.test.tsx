import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { LEARNING_STAGES, type LearningStage } from "@/types";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

import { DashboardView } from "./DashboardView";
import { buildDashboardPlan, type DashboardInputs, type SubjectProgress } from "./plan";

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

const none: SubjectProgress = { completed: 0, total: 26, nextLabel: null };
const LEVEL: Record<LearningStage, DashboardInputs["level"]> = {
  starting_out: "kg",
  building_basics: "grade_3",
  growing_skills: "grade_7",
  high_school: "grade_10",
};

function render(over: Partial<DashboardInputs> & { stage: LearningStage }) {
  const plan = buildDashboardPlan({
    name: "Aarav",
    level: LEVEL[over.stage],
    hour: 10,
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
  });
  let root!: ReactTestRenderer;
  act(() => {
    root = create(<DashboardView plan={plan} />);
  });
  return { root: root.root, plan };
}

const text = (node: ReactTestInstance): string =>
  node.children.map((c) => (typeof c === "string" ? c : text(c))).join(" ");
const hrefs = (node: ReactTestInstance) => node.findAllByType("a").map((a) => a.props.href);
const section = (root: ReactTestInstance, id: string) =>
  root.find((n) => n.type === "section" && n.props["aria-labelledby"] === id);

describe("DashboardView", () => {
  it.each(LEARNING_STAGES)("%s renders exactly one h1 greeting the learner", (stage) => {
    const { root } = render({ stage });
    const h1s = root.findAllByType("h1");
    expect(h1s).toHaveLength(1);
    expect(text(h1s[0])).toContain("Aarav");
  });

  it.each(LEARNING_STAGES)("%s leads with the primary action before anything else", (stage) => {
    const { root } = render({ stage });
    const order = root
      .findAll((n) => n.type === "section")
      .map((s) => s.props["aria-labelledby"] ?? "hero");
    expect(order[0]).toBe("hero");
    expect(order[1]).toBe("dash-primary");
    expect(order.at(-1)).toBe("dash-secondary");
  });

  it("Starting Out links each world to its learner scene", () => {
    const { root } = render({ stage: "starting_out" });
    expect(hrefs(section(root, "dash-worlds"))).toEqual(["/reading", "/writing", "/math"]);
    expect(hrefs(section(root, "dash-primary"))).toEqual(["/reading"]);
  });

  it("announces the worlds heading once, not twice", () => {
    const { root } = render({ stage: "starting_out" });
    const headings = root.findAll(
      (n) =>
        typeof n.type === "string" &&
        /^h[1-6]$/.test(n.type) &&
        text(n).includes("Learning worlds"),
    );
    expect(headings).toHaveLength(1);
    expect(root.findAll((n) => n.props.className === "sr-only")).toHaveLength(0);
  });

  it("Building Basics renders its honest foundational caveat", () => {
    const { root } = render({ stage: "building_basics" });
    const worlds = text(section(root, "dash-worlds"));
    expect(worlds).toContain("Foundational practice");
    expect(worlds).toContain("not a full Grade 1–5 curriculum");
  });

  it("Growing Skills renders no link to the early-years Numbers scene", () => {
    const { root } = render({ stage: "growing_skills" });
    expect(hrefs(root)).not.toContain("/math");
    expect(hrefs(section(root, "dash-worlds"))).toEqual(["/reading", "/writing"]);
  });

  it("High School without a diagnostic sends the learner to it first", () => {
    const { root } = render({ stage: "high_school" });
    expect(hrefs(section(root, "dash-primary"))).toEqual(["/diagnostic"]);
    expect(root.findAll((n) => n.props["aria-labelledby"] === "dash-worlds")).toHaveLength(0);
  });

  it("High School with a Learning MRI sends the learner to the next work", () => {
    const { root } = render({
      stage: "high_school",
      hasDiagnostic: true,
      diagnosticScore: 63,
      topPriorityConcept: "Linear equations",
      priorityConceptCount: 2,
    });
    const primary = section(root, "dash-primary");
    expect(text(primary)).toContain("Linear equations");
    expect(hrefs(primary)).toEqual(["/queue"]);
    expect(hrefs(section(root, "dash-secondary"))).toEqual(
      expect.arrayContaining(["/report", "/queue", "/diagnostic", "/parent"]),
    );
  });

  it.each(LEARNING_STAGES)(
    "%s renders no streak, placeholder dash or invented percentage",
    (stage) => {
      const { root } = render({
        stage,
        reading: { completed: 3, total: 52, nextLabel: "D", unit: "letters" },
      });
      const all = text(root);
      expect(all.toLowerCase()).not.toContain("streak");
      expect(all).not.toMatch(/\d+\s*%/);
      // A placeholder is a value that is nothing but a dash (the old "—" ring).
      // Em-dashes inside sentences are punctuation and are fine.
      const values = root
        .findAll((n) => n.type === "dd" || n.type === "span" || n.type === "p")
        .map((n) => text(n).trim());
      for (const value of values) expect(value).not.toMatch(/^(—|–|-{1,2})$/);
    },
  );

  it("shows Edu as decorative artwork on his plate", () => {
    const { root } = render({ stage: "starting_out" });
    const plate = root.find(
      (n) => typeof n.props.className === "string" && n.props.className.includes("app-edu-plate"),
    );
    expect(plate.props["aria-hidden"]).toBe("true");
    const img = plate.findByType("img");
    expect(img.props.alt).toBe("");
    expect(img.props.src).toMatch(/^\/edu\//);
  });
});
