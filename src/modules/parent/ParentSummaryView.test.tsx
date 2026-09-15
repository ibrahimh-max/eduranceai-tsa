import { describe, expect, it } from "vitest";
import { create, type ReactTestRenderer } from "react-test-renderer";
import { act } from "react";
import { createReadingAttempt, finalizeLearningAttempt } from "../adaptive/attempts";
import { updateMastery } from "../adaptive/mastery";
import { getChildMasteryModel } from "../mastery/model";
import { getLearningHistory } from "../mastery/learningHistory";
import { DEFAULT_MASTERY_REGISTRY } from "../mastery/registry";
import type { LearningAttempt, ReadingSkillId, StudentSkillMastery } from "../adaptive/types";
import { buildParentSummary, type ParentSummary } from "./summary";
import { ParentSummaryView } from "./ParentSummaryView";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const studentId = "00000000-0000-4000-8000-000000000001";
const asOf = "2026-09-15T12:00:00.000Z";
const A = "reading.letter.uppercase.A" as ReadingSkillId;
const ago = (minutes: number) => new Date(Date.parse(asOf) - minutes * 60000).toISOString();

let sequence = 0;
function reading(at: string, matchType: "match" | "no_match" = "match"): LearningAttempt {
  return finalizeLearningAttempt(
    createReadingAttempt({
      skillId: A,
      expectedText: "a",
      transcript: matchType === "match" ? "a" : "e",
      matchType,
      attemptNumber: 1,
      startedAt: at,
      completedAt: at,
      responseTimeMs: 800,
    }),
    studentId,
    `view-${++sequence}`,
    at,
  );
}

/** Mastery rows exactly as the canonical updater would have written them —
 *  mirrors modules/mastery/model.test.ts so fixtures match production, where
 *  student_skill_mastery is always populated alongside the attempts. */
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

function renderText(summary: ParentSummary, childName = "Aria"): string {
  let tree: ReactTestRenderer;
  act(() => {
    tree = create(<ParentSummaryView summary={summary} childName={childName} />);
  });
  const collect = (node: unknown): string =>
    typeof node === "string"
      ? node
      : typeof node === "number"
        ? String(node)
        : Array.isArray(node)
          ? node.map(collect).join(" ")
          : node && typeof node === "object" && "children" in (node as Record<string, unknown>)
            ? collect((node as { children: unknown }).children)
            : "";
  return collect(tree!.toJSON() as unknown).replace(/\s+/g, " ");
}

describe("parent dashboard view", () => {
  it("shows the week, the standing and the child's name in plain language", () => {
    const text = renderText(summaryOf([reading(ago(30)), reading(ago(25)), reading(ago(20))]));
    expect(text).toContain("How Aria is doing");
    expect(text).toContain("This week");
    expect(text).toContain("Reading");
    expect(text).toMatch(/Confident with this|Getting there|Still learning this/);
  });

  it("never renders internal vocabulary or a raw 0-100 score", () => {
    const text = renderText(summaryOf([reading(ago(30)), reading(ago(25)), reading(ago(20))]));
    expect(text).not.toMatch(/\btier\b/i);
    expect(text).not.toMatch(/\bbtl\b/i);
    expect(text).not.toMatch(/mastery/i);
    expect(text).not.toMatch(/\bscore\b/i);
    expect(text).not.toMatch(/emerging|developing|not_assessed/i);
  });

  it("never uses alarming or pass/fail framing, even after failed attempts", () => {
    const text = renderText(
      summaryOf([reading(ago(30), "no_match"), reading(ago(25), "no_match")]),
    );
    expect(text).not.toMatch(/\bfail|\bbehind\b|\bpoor\b|\bweak\b|\bbad\b|falling|struggling/i);
  });

  it("greets an empty week warmly instead of showing an error", () => {
    const text = renderText(summaryOf([]));
    expect(text).toContain("No practice yet this week");
    expect(text).toContain("fill in on its own");
    expect(text).not.toMatch(/error|problem|missing/i);
  });

  it("reports a real sitting as under a minute rather than zero", () => {
    const text = renderText(summaryOf([reading(ago(30))]));
    // A <dl> reads term-then-value, so the stats render as "session 1".
    expect(text).toContain("minutes <1");
    expect(text).toContain("session 1");
    expect(text).not.toContain("minutes 0");
  });

  it("pluralises sessions and days correctly", () => {
    const single = renderText(summaryOf([reading(ago(30))]));
    expect(single).toContain("session 1");
    expect(single).toContain("day 1");
    const many = renderText(summaryOf([reading(ago(30)), reading(ago(2 * 24 * 60))]));
    expect(many).toContain("sessions 2");
    expect(many).toContain("days 2");
  });

  it("renders Edu with a warm pose and never a sad one", () => {
    let tree: ReactTestRenderer;
    act(() => {
      tree = create(<ParentSummaryView summary={summaryOf([reading(ago(30))])} childName="Aria" />);
    });
    const json = JSON.stringify(tree!.toJSON());
    expect(json).toMatch(/edu-(happy|greatjob|focused)\.png/);
    expect(json).not.toMatch(/sad/i);
  });
});
