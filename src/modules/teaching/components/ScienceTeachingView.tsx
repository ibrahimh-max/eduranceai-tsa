// Right panel — Science teaching screen (EDURANCE.md Section 3.7
// "RIGHT PANEL — SCIENCE"). Three zones: concept visual, reveal
// statements, application question.
//
// Same hard rules as the Math scratchpad: no "show full answer" shortcut,
// no gamification (XP/coins/confetti) inside this component.

import { useState } from "react";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import type { EduExpression } from "@/components/EduAvatar";
import { expressionForOutcome } from "@/modules/eduTutor";
import type { ScienceConceptContent } from "../science/scienceContent";

function ConceptVisualCard({ visual }: { visual: ScienceConceptContent["visual"] }) {
  if (visual.kind === "comparison_table" && visual.columns && visual.rows) {
    return (
      <div className="overflow-x-auto rounded-2xl border border-border/60 bg-white/70">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border/60">
              {visual.columns.map((c) => (
                <th
                  key={c}
                  className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-muted-foreground"
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visual.rows.map((row, i) => (
              <tr key={i} className="border-b border-border/40 last:border-0">
                {row.map((cell, j) => (
                  <td key={j} className="px-4 py-2.5 font-medium">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  const steps = visual.steps ?? [];
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-border/60 bg-white/70 p-5">
      {steps.map((s, i) => (
        <div key={s.label} className="flex items-center gap-2">
          <div className="flex max-w-[9rem] flex-col items-center gap-1 rounded-2xl bg-white px-3 py-3 text-center shadow-sm">
            <div className="text-2xl leading-none">{s.label.match(/^\S+/)?.[0]}</div>
            <div className="text-xs font-bold leading-snug">{s.label.replace(/^\S+\s*/, "")}</div>
            <div className="text-[10px] leading-snug text-muted-foreground">{s.caption}</div>
          </div>
          {i < steps.length - 1 && <ArrowRight className="h-4 w-4 shrink-0 text-primary/60" />}
        </div>
      ))}
    </div>
  );
}

export function ScienceTeachingView({
  content,
  onExpressionChange,
}: {
  content: ScienceConceptContent;
  /** Reports a correct/wrong answer so a shared Edu avatar elsewhere on
   *  the screen can react — this component never renders Edu itself. */
  onExpressionChange?: (expression: EduExpression) => void;
}) {
  const [revealedCount, setRevealedCount] = useState(1);
  const [selected, setSelected] = useState<number | null>(null);
  const [answered, setAnswered] = useState(false);

  const allRevealed = revealedCount >= content.statements.length;
  const selectedOption = selected != null ? content.application.options[selected] : null;

  const choose = (idx: number) => {
    if (answered && selectedOption?.correct) return; // locked in once correct
    setSelected(idx);
    setAnswered(true);
    onExpressionChange?.(
      expressionForOutcome(content.application.options[idx].correct ? "correct" : "incorrect"),
    );
  };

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
              {content.title}
            </div>
            <div className="text-sm font-bold">{visualZoneLabel(content)}</div>
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-6 py-6">
        {/* Zone 1 — concept visual */}
        <div>
          <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {content.visual.title}
          </div>
          <ConceptVisualCard visual={content.visual} />
        </div>

        {/* Zone 2 — reveal statements */}
        <div className="flex flex-col gap-2">
          {content.statements.slice(0, revealedCount).map((s, i) => (
            <div
              key={i}
              className="animate-fade-in rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
            >
              {s}
            </div>
          ))}
          {!allRevealed && (
            <button
              onClick={() => setRevealedCount((c) => c + 1)}
              className="self-start rounded-xl bg-foreground px-4 py-2 text-sm font-bold text-white"
            >
              Got it — next
            </button>
          )}
        </div>

        {/* Zone 3 — application question, only once all statements are seen */}
        {allRevealed && (
          <div className="rounded-2xl border border-border/60 bg-white/70 p-5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-primary">
              Apply it
            </div>
            <p className="mt-1 text-sm font-semibold">{content.application.prompt}</p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {content.application.options.map((opt, idx) => {
                const isSelected = selected === idx;
                const showState = answered && isSelected;
                return (
                  <button
                    key={opt.text}
                    onClick={() => choose(idx)}
                    disabled={answered && selectedOption?.correct === true && !isSelected}
                    className={`rounded-2xl px-4 py-3 text-left text-sm font-semibold shadow-sm transition-all ${
                      showState
                        ? opt.correct
                          ? "bg-emerald-100 ring-2 ring-emerald-400"
                          : "bg-rose-100 ring-2 ring-rose-300"
                        : "bg-white hover:-translate-y-0.5"
                    }`}
                  >
                    {opt.text}
                  </button>
                );
              })}
            </div>
            {answered && selectedOption && (
              <div
                className={`mt-3 flex items-start gap-2 rounded-2xl px-4 py-3 text-xs font-semibold ${
                  selectedOption.correct
                    ? "bg-emerald-50 text-emerald-800"
                    : "bg-rose-50 text-rose-700"
                }`}
              >
                {selectedOption.correct ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                ) : null}
                {selectedOption.correct
                  ? content.application.correctFeedback
                  : selectedOption.feedback}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function visualZoneLabel(content: ScienceConceptContent): string {
  return content.subject === "physical_science" ? "Physical Science" : "Biological Science";
}
