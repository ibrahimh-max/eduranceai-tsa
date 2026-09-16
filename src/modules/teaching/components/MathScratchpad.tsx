// Right panel — Mathematics teaching screen (EDURANCE.md Section 3.7).
// Step-by-step scratchpad: one line at a time, checked individually,
// classified into one of 4 error types (or correct / skipped-working).
//
// Hard rules from the spec, enforced here:
// - No "Show full solution" button.
// - Hints are hidden by default, directional only, never procedural.
// - No XP / coins / confetti inside this component.

import { useState } from "react";
import { CheckCircle2, HelpCircle, Lightbulb, Sparkles } from "lucide-react";
import { Katex } from "./Katex";
import type { EduExpression } from "@/components/EduAvatar";
import { expressionForOutcome } from "@/modules/eduTutor";
import {
  classifyStep,
  normalizeStep,
  type MathPracticeProblem,
  type StepErrorType,
} from "../math/stepClassifier";

interface Line {
  id: string;
  text: string;
  kind: "correct" | "amber" | "error";
  feedback?: string;
}

interface StepRecord {
  label: string;
  status: "correct" | "corrected" | "needs_review";
  erroredTypes: StepErrorType[];
}

const ERROR_LABEL: Record<StepErrorType, string> = {
  sign_error: "sign error",
  operation_confusion: "operation confusion",
  arithmetic_slip: "arithmetic slip",
  unrecognised_step: "unclear step",
};

interface MathScratchpadProps {
  problems: MathPracticeProblem[];
  /** Reports a correct/wrong step so a shared Edu avatar elsewhere on the
   *  screen can react — this component never renders Edu itself. */
  onExpressionChange?: (expression: EduExpression) => void;
}

export function MathScratchpad({ problems, onExpressionChange }: MathScratchpadProps) {
  const [problemIndex, setProblemIndex] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [stepRecords, setStepRecords] = useState<StepRecord[]>([]);
  const [activeErrors, setActiveErrors] = useState<StepErrorType[]>([]);
  const [completed, setCompleted] = useState(false);
  const [showInput, setShowInput] = useState(false);
  const [draft, setDraft] = useState("");
  const [hintOpen, setHintOpen] = useState(false);
  const [tryHarderNote, setTryHarderNote] = useState(false);

  const problem = problems[problemIndex];
  const isLastProblem = problemIndex === problems.length - 1;

  function resetForProblem(index: number) {
    setProblemIndex(index);
    setLines([]);
    setStepIndex(0);
    setStepRecords([]);
    setActiveErrors([]);
    setCompleted(false);
    setShowInput(false);
    setDraft("");
    setHintOpen(false);
    setTryHarderNote(false);
  }

  function submitLine() {
    const text = draft.trim();
    if (!text || completed) return;

    const result = classifyStep(problem, text, stepIndex);
    const id = `${problem.problemId}-${lines.length}`;

    if (result.kind === "error") {
      setLines((l) => [...l, { id, text, kind: "error", feedback: result.feedback }]);
      setActiveErrors((e) => [...e, result.errorType]);
      setDraft("");
      onExpressionChange?.(expressionForOutcome("incorrect"));
      // Keep the input open so the student can try again immediately.
      return;
    }

    if (result.kind === "correct_step") {
      setLines((l) => [...l, { id, text, kind: "correct" }]);
      setStepRecords((r) => [
        ...r,
        {
          label: `Step ${r.length + 1}`,
          status: activeErrors.length > 0 ? "corrected" : "correct",
          erroredTypes: activeErrors,
        },
      ]);
      setActiveErrors([]);
      setStepIndex((i) => i + 1);
      setDraft("");
      setShowInput(false);
      onExpressionChange?.(expressionForOutcome("correct"));
      return;
    }

    if (result.kind === "correct_final") {
      setLines((l) => [...l, { id, text, kind: "correct" }]);
      setStepRecords((r) => [
        ...r,
        {
          label: `Step ${r.length + 1}`,
          status: activeErrors.length > 0 ? "corrected" : "correct",
          erroredTypes: activeErrors,
        },
      ]);
      setActiveErrors([]);
      setCompleted(true);
      setShowInput(false);
      setDraft("");
      onExpressionChange?.(expressionForOutcome("correct"));
      return;
    }

    // skipped_working
    setLines((l) => [
      ...l,
      { id, text, kind: "amber", feedback: "Right answer — show me how you got there" },
    ]);
    setStepRecords((r) => [
      ...r,
      { label: `Step ${r.length + 1}`, status: "needs_review", erroredTypes: activeErrors },
    ]);
    setActiveErrors([]);
    setCompleted(true);
    setShowInput(false);
    setDraft("");
    onExpressionChange?.("excited");
  }

  const summary = (() => {
    const corrected = stepRecords.find((r) => r.status === "corrected");
    const needsReview = stepRecords.some((r) => r.status === "needs_review");
    if (corrected && corrected.erroredTypes[0]) {
      const stepNum = stepRecords.indexOf(corrected) + 1;
      return `You corrected a ${ERROR_LABEL[corrected.erroredTypes[0]]} on step ${stepNum} — here's what to remember: ${problem.keyRule}`;
    }
    if (needsReview) {
      return "Right answer — but try showing each step next time so we can check your method.";
    }
    return "Clean solve — no errors";
  })();

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border/60 px-6 py-4">
        <div className="flex items-center gap-3">
          <div
            className="grid h-9 w-9 place-items-center rounded-xl text-primary-foreground shadow"
            style={{ background: "var(--gradient-button)" }}
          >
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-primary">
              Scratchpad · Problem {problemIndex + 1} of {problems.length}
            </div>
            <div className="text-sm font-bold">Solve for x</div>
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-6 py-6">
        {/* Problem display — read only line 1 */}
        <div className="rounded-2xl border border-border/60 bg-white/70 px-5 py-4">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Original equation
          </div>
          <div className="mt-1 text-xl">
            <Katex math={problem.display} />
          </div>
        </div>

        {/* Hint — hidden by default, directional only */}
        <div>
          {!hintOpen ? (
            <button
              onClick={() => setHintOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              Need a hint?
            </button>
          ) : (
            <div className="flex items-start gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" />
              {problem.hint}
            </div>
          )}
        </div>

        {/* Submitted lines */}
        <div className="flex flex-col gap-2">
          {lines.map((line) => (
            <div
              key={line.id}
              className={`rounded-2xl border px-4 py-3 ${
                line.kind === "correct"
                  ? "border-emerald-200 bg-emerald-50"
                  : line.kind === "amber"
                    ? "border-amber-200 bg-amber-50"
                    : "border-rose-200 bg-rose-50"
              }`}
            >
              <div className="text-lg">
                <Katex math={line.text} />
              </div>
              {line.feedback && (
                <p
                  className={`mt-1.5 text-xs font-semibold ${
                    line.kind === "amber" ? "text-amber-800" : "text-rose-700"
                  }`}
                >
                  {line.feedback}
                </p>
              )}
            </div>
          ))}
        </div>

        {/* Input line / Add next step */}
        {!completed &&
          (showInput ? (
            <div className="flex items-center gap-2">
              <input
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submitLine();
                }}
                placeholder="Type your next line, e.g. 3x = 9"
                className="flex-1 rounded-xl border border-border/60 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/20"
              />
              <button
                onClick={submitLine}
                disabled={!normalizeStep(draft)}
                className="shrink-0 rounded-xl bg-foreground px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40"
              >
                Check Step
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowInput(true)}
              className="rounded-xl border border-dashed border-primary/40 px-4 py-2.5 text-sm font-bold text-primary hover:bg-primary/5"
            >
              + Add next step
            </button>
          ))}

        {/* Key rule callout — always visible */}
        <div className="rounded-2xl bg-foreground px-4 py-3 text-xs font-semibold text-white">
          Key rule: {problem.keyRule}
        </div>

        {/* Step Summary */}
        {completed && (
          <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-primary" />
              <div className="font-display text-base font-extrabold">Step Summary</div>
            </div>
            <ol className="mt-3 flex flex-col gap-1.5 text-sm">
              {stepRecords.map((r) => (
                <li key={r.label} className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                      r.status === "correct"
                        ? "bg-emerald-100 text-emerald-700"
                        : r.status === "corrected"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-rose-100 text-rose-700"
                    }`}
                  >
                    {r.status === "correct"
                      ? "Correct"
                      : r.status === "corrected"
                        ? "Corrected"
                        : "Needs Review"}
                  </span>
                  {r.label}
                </li>
              ))}
            </ol>
            <p className="mt-3 text-sm font-medium text-foreground/90">{summary}</p>

            {tryHarderNote ? (
              <p className="mt-4 text-xs font-semibold text-muted-foreground">
                More advanced problems are coming soon — great work finishing all three!
              </p>
            ) : (
              <button
                onClick={() =>
                  isLastProblem ? setTryHarderNote(true) : resetForProblem(problemIndex + 1)
                }
                className="mt-4 rounded-xl px-4 py-2 text-sm font-bold text-primary-foreground shadow"
                style={{ background: "var(--gradient-button)" }}
              >
                {isLastProblem ? "Try a harder version" : "Next Problem"}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
