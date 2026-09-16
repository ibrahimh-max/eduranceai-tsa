// Right panel — Social Studies teaching screen (EDURANCE.md Section 3.7
// "RIGHT PANEL — SOCIAL STUDIES / HISTORY / GEOGRAPHY / ECONOMICS").
// Three zones: context anchor, concept map reveal, inference question.
//
// Same hard rules as the Math scratchpad: no "show full answer" shortcut,
// no gamification (XP/coins/confetti) inside this component.

import { useState } from "react";
import { ArrowDown, CheckCircle2, Landmark } from "lucide-react";
import type { EduExpression } from "@/components/EduAvatar";
import { expressionForOutcome } from "@/modules/eduTutor";
import type { SocialConceptContent } from "../social/socialContent";

export function SocialTeachingView({
  content,
  onExpressionChange,
}: {
  content: SocialConceptContent;
  /** Reports a correct/wrong answer so a shared Edu avatar elsewhere on
   *  the screen can react — this component never renders Edu itself. */
  onExpressionChange?: (expression: EduExpression) => void;
}) {
  const [revealedCount, setRevealedCount] = useState(1);
  const [selected, setSelected] = useState<number | null>(null);
  const [answered, setAnswered] = useState(false);

  const allRevealed = revealedCount >= content.mapNodes.length;
  const selectedOption = selected != null ? content.inference.options[selected] : null;

  const choose = (idx: number) => {
    if (answered && selectedOption?.correct) return;
    setSelected(idx);
    setAnswered(true);
    onExpressionChange?.(
      expressionForOutcome(content.inference.options[idx].correct ? "correct" : "incorrect"),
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
            <Landmark className="h-4 w-4" />
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-primary">
              Social Studies
            </div>
            <div className="text-sm font-bold">{content.title}</div>
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-6 py-6">
        {/* Zone 1 — context anchor. Narrated by the AI teacher on the left
            (LessonPlayer) — this is the same framing sentence, shown here
            as read-only context above the map. */}
        <div className="rounded-2xl border border-border/60 bg-white/70 px-5 py-4">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Why this matters
          </div>
          <p className="mt-1 text-sm font-medium leading-relaxed">{content.contextAnchor}</p>
        </div>

        {/* Zone 2 — concept map, revealed one node at a time */}
        <div className="flex flex-col items-center gap-1">
          {content.mapNodes.slice(0, revealedCount).map((node, i) => (
            <div key={node} className="flex flex-col items-center gap-1">
              <div className="animate-fade-in rounded-2xl bg-white px-5 py-3 text-center text-sm font-bold shadow-sm ring-1 ring-border/60">
                {node}
              </div>
              {i < content.mapNodes.slice(0, revealedCount).length - 1 && (
                <ArrowDown className="h-4 w-4 text-primary/60" />
              )}
            </div>
          ))}
          {!allRevealed && (
            <button
              onClick={() => setRevealedCount((c) => c + 1)}
              className="mt-2 rounded-xl bg-foreground px-4 py-2 text-sm font-bold text-white"
            >
              Got it — next
            </button>
          )}
        </div>

        {/* Zone 3 — inference question, only once the whole map is shown */}
        {allRevealed && (
          <div className="rounded-2xl border border-border/60 bg-white/70 p-5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-primary">
              Use the map
            </div>
            <p className="mt-1 text-sm font-semibold">{content.inference.prompt}</p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {content.inference.options.map((opt, idx) => {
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
                  ? content.inference.correctFeedback
                  : selectedOption.feedback}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
