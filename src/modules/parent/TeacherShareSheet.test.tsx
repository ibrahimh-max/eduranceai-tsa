import { describe, expect, it } from "vitest";
import { create, type ReactTestRenderer } from "react-test-renderer";
import { act } from "react";
import { createReadingAttempt, finalizeLearningAttempt } from "../adaptive/attempts";
import { updateMastery } from "../adaptive/mastery";
import { getChildMasteryModel } from "../mastery/model";
import { getLearningHistory } from "../mastery/learningHistory";
import { DEFAULT_MASTERY_REGISTRY } from "../mastery/registry";
import type { LearningAttempt, ReadingSkillId, StudentSkillMastery } from "../adaptive/types";
import type { ChildMasteryModel } from "../mastery/types";
import {
  buildParentSummary,
  MASTERY_BAND_LABEL,
  teacherExportFrom,
  TREND_LABEL,
  type ParentSummary,
} from "./summary";
import { TeacherShareSheet, TEACHER_SHARE_SCOPE_ID } from "./TeacherShareSheet";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const studentId = "00000000-0000-4000-8000-000000000001";
const asOf = "2026-09-15T12:00:00.000Z";
const A = "reading.letter.uppercase.A" as ReadingSkillId;
const B = "reading.letter.lowercase.b" as ReadingSkillId;
const D = "reading.letter.lowercase.d" as ReadingSkillId;
const ago = (minutes: number) => new Date(Date.parse(asOf) - minutes * 60000).toISOString();

let sequence = 0;
const reading = (at: string): LearningAttempt =>
  finalizeLearningAttempt(
    createReadingAttempt({
      skillId: A,
      expectedText: "a",
      transcript: "a",
      matchType: "match",
      attemptNumber: 1,
      startedAt: at,
      completedAt: at,
      responseTimeMs: 800,
    }),
    studentId,
    `t-${++sequence}`,
    at,
  );

function derive(attempts: LearningAttempt[]): StudentSkillMastery[] {
  const result: StudentSkillMastery[] = [];
  for (const attempt of [...attempts].sort((a, b) => a.completedAt.localeCompare(b.completedAt))) {
    const index = result.findIndex((entry) => entry.skillId === attempt.skillId);
    const next = updateMastery(index >= 0 ? result[index] : null, attempt);
    if (index >= 0) result[index] = next;
    else result.push(next);
  }
  return result;
}

function summaryOf(attempts: LearningAttempt[]): ParentSummary {
  const model = getChildMasteryModel({
    studentId,
    masteries: derive(attempts),
    attempts,
    registry: DEFAULT_MASTERY_REGISTRY,
    asOf,
  });
  return buildParentSummary({
    model,
    history: getLearningHistory({ studentId, attempts }),
    asOf,
  });
}

/** Summary carrying confusions in whatever states a test needs. */
function summaryWithStruggles(states: readonly string[]): ParentSummary {
  const model = {
    studentId,
    generatedAt: asOf,
    skills: [],
    concepts: [],
    domains: [],
    reviews: [],
    history: [],
    signals: {
      activeConfusions: states.map((state) => ({ domain: "reading", skillIds: [B, D], state })),
    },
  } as unknown as ChildMasteryModel;
  return buildParentSummary({ model, history: [], asOf });
}

function render(summary: ParentSummary, childName = "Aria"): ReactTestRenderer {
  let tree: ReactTestRenderer;
  act(() => {
    tree = create(
      <TeacherShareSheet teacherExport={teacherExportFrom(summary)} childName={childName} />,
    );
  });
  return tree!;
}

/** Visible copy only — the print stylesheet is markup, not wording, and must
 *  not be scanned for tone. */
const textOf = (tree: ReactTestRenderer): string => {
  const collect = (node: unknown): string => {
    if (typeof node === "string") return node;
    if (typeof node === "number") return String(node);
    if (Array.isArray(node)) return node.map(collect).join(" ");
    if (node && typeof node === "object") {
      const element = node as { type?: string; children?: unknown };
      if (element.type === "style") return "";
      if ("children" in element) return collect(element.children);
    }
    return "";
  };
  return collect(tree.toJSON() as unknown).replace(/\s+/g, " ");
};

describe("teacher export projection", () => {
  it("keeps confirmed confusions and drops emerging ones", () => {
    const summary = summaryWithStruggles(["emerging", "confirmed"]);
    expect(summary.struggles).toHaveLength(2);
    const exported = teacherExportFrom(summary);
    expect(exported.confirmedStruggles.map((flag) => flag.state)).toEqual(["confirmed"]);
  });

  it("drops every non-confirmed state, including improving and isolated", () => {
    const exported = teacherExportFrom(summaryWithStruggles(["emerging", "improving", "isolated"]));
    expect(exported.confirmedStruggles).toEqual([]);
  });

  it("reuses the dashboard's own objects rather than rebuilding them", () => {
    const summary = summaryOf([reading(ago(30)), reading(ago(25)), reading(ago(20))]);
    const exported = teacherExportFrom(summary);
    // Identity, not deep equality — proves there is no second derivation.
    expect(exported.activity).toBe(summary.activity);
    expect(exported.standings).toBe(summary.standings);
    expect(exported.generatedAt).toBe(summary.generatedAt);
  });
});

describe("printable teacher sheet", () => {
  it("uses the shared print scope and stays hidden on screen", () => {
    const json = JSON.stringify(render(summaryOf([reading(ago(30))])).toJSON());
    expect(json).toContain(TEACHER_SHARE_SCOPE_ID);
    expect(json).toContain("@media screen { #reading-teacher-share { display: none; } }");
    // The one print mechanism, not a second one.
    expect(json).toContain("@media print");
    expect(json).not.toMatch(/jspdf|html2canvas|pdfmake/i);
  });

  it("carries the child's name, the period and the practice summary", () => {
    const text = textOf(render(summaryOf([reading(ago(200)), reading(ago(195))])));
    expect(text).toContain("Reading & Writing summary");
    expect(text).toContain("Aria");
    expect(text).toMatch(/1 session across 1 day/);
  });

  it("uses the dashboard's exact band and trend wording", () => {
    const summary = summaryOf([reading(ago(30)), reading(ago(25)), reading(ago(20))]);
    const text = textOf(render(summary));
    const standing = summary.standings[0];
    expect(text).toContain(standing.bandLabel);
    expect(text).toContain(standing.trendLabel);
    // Those labels must be the shared vocabulary, not re-invented strings.
    expect(Object.values(MASTERY_BAND_LABEL)).toContain(standing.bandLabel);
    expect(Object.values(TREND_LABEL)).toContain(standing.trendLabel);
  });

  it("prints a confirmed confusion and never an emerging one", () => {
    const text = textOf(render(summaryWithStruggles(["confirmed"])));
    expect(text).toContain("Still mixing up b and d");
    expect(textOf(render(summaryWithStruggles(["emerging"])))).not.toContain("Still mixing up");
  });

  it("shows no raw score and no internal vocabulary", () => {
    const text = textOf(render(summaryOf([reading(ago(30)), reading(ago(25)), reading(ago(20))])));
    expect(text).not.toMatch(/\btier\b/i);
    expect(text).not.toMatch(/\bbtl\b/i);
    expect(text).not.toMatch(/mastery/i);
    expect(text).not.toMatch(/\bscore\b/i);
    expect(text).not.toMatch(/emerging|developing|not_assessed/i);
  });

  it("keeps the same warm, non-clinical tone as the dashboard", () => {
    const text = textOf(render(summaryOf([reading(ago(30))])));
    // "diagnosis" is deliberately absent from this list: the sheet's own footer
    // disclaims being one, which is reassurance, not clinical framing.
    expect(text).not.toMatch(/\bfail|\bbehind\b|\bpoor\b|\bweak\b|deficit|remedial/i);
    expect(text).toContain("not an assessment or a diagnosis");
  });

  it("states plainly when there was no practice instead of printing zeroes", () => {
    const text = textOf(render(summaryOf([])));
    expect(text).toContain("No practice recorded in this period");
    expect(text).not.toMatch(/0 sessions/);
  });

  it("omits sections that have nothing to report", () => {
    const text = textOf(render(summaryOf([])));
    expect(text).not.toContain("What Edurance is helping with");
    expect(text).not.toContain("Where Aria is right now");
  });
});
