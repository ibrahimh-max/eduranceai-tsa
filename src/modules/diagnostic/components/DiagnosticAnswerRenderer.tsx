// Renders one real bank question (mcq / fill_blank / one_word) and
// reports the answer up. Extracted from routes/diagnostic.tsx so the
// Weekly Pulse Check (routes/pulse.tsx) uses the exact same question UI,
// per EDURANCE.md Section 3.8 ("Same UI as diagnostic").
//
// Not to be confused with ./QuestionRenderer.tsx, which renders the older
// mock `@/modules/content` Question shape — a different, disjoint type.

import { Check } from "lucide-react";
import type { DiagnosticQuestion, DiagnosticQuestionType } from "../bank";

export function DiagnosticAnswerRenderer({
  question,
  value,
  onChange,
}: {
  question: DiagnosticQuestion;
  value: string;
  onChange: (v: string) => void;
}) {
  const type: DiagnosticQuestionType = question.question_type;
  if (type === "mcq") {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        {(question.options ?? []).map((opt) => {
          const selected = value === opt;
          return (
            <button
              key={opt}
              type="button"
              onClick={() => onChange(opt)}
              className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-semibold shadow-md transition-all ${
                selected
                  ? "text-primary-foreground ring-2 ring-primary"
                  : "bg-white/85 hover:-translate-y-0.5"
              }`}
              style={selected ? { background: "var(--gradient-button)" } : undefined}
            >
              <span
                className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${
                  selected ? "border-white bg-white/20" : "border-foreground/20"
                }`}
              >
                {selected ? <Check className="h-3.5 w-3.5" /> : null}
              </span>
              <span>{opt}</span>
            </button>
          );
        })}
      </div>
    );
  }
  if (type === "fill_blank") {
    return (
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Type your answer…"
        className="w-full rounded-2xl bg-white/90 px-4 py-3 text-sm font-semibold shadow-md outline-none ring-primary/40 transition-all focus:ring-2"
      />
    );
  }
  // one_word
  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\s+/g, " "))}
      placeholder="One word answer…"
      className="w-full rounded-2xl bg-white/90 px-4 py-3 text-sm font-semibold shadow-md outline-none ring-primary/40 transition-all focus:ring-2"
      maxLength={40}
    />
  );
}
