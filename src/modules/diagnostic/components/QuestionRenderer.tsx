// Renders every supported QuestionType and reports the student's answer up.
// Kept intentionally light — real interactions live in future sprints.

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Check, GripVertical, Image as ImageIcon } from "lucide-react";
import type { Question } from "@/modules/content";

export type AnswerValue = string | string[] | Record<string, string> | null;

interface Props {
  question: Question;
  value: AnswerValue;
  onChange: (v: AnswerValue) => void;
}

export function QuestionRenderer({ question, value, onChange }: Props) {
  switch (question.type) {
    case "mcq":
    case "true_false":
      return <ChoiceRenderer question={question} value={value as string | null} onChange={onChange} />;
    case "image":
      return <ImageRenderer question={question} value={value as string | null} onChange={onChange} />;
    case "drag_drop":
      return <DragDropRenderer question={question} value={value as string[] | null} onChange={onChange} />;
    case "match":
      return <MatchRenderer question={question} value={value as Record<string, string> | null} onChange={onChange} />;
    case "sort":
    case "order":
      return <OrderRenderer question={question} value={value as string[] | null} onChange={onChange} />;
    default:
      return <p className="text-sm text-muted-foreground">Unsupported question type.</p>;
  }
}

// ---------- Choice (MCQ / True-False) ----------
function ChoiceRenderer({
  question,
  value,
  onChange,
}: {
  question: Question;
  value: string | null;
  onChange: (v: AnswerValue) => void;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {(question.options ?? []).map((opt) => {
        const selected = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-semibold shadow-md transition-all ${
              selected
                ? "text-white ring-2 ring-primary"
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
            <span>{opt.text}</span>
          </button>
        );
      })}
    </div>
  );
}

// ---------- Image selection ----------
function ImageRenderer({
  question,
  value,
  onChange,
}: {
  question: Question;
  value: string | null;
  onChange: (v: AnswerValue) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {(question.options ?? []).map((opt) => {
        const selected = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`glass flex flex-col items-center gap-2 rounded-3xl p-4 text-center transition-all ${
              selected ? "ring-2 ring-primary" : "hover:-translate-y-0.5"
            }`}
          >
            <div
              className="grid h-24 w-full place-items-center rounded-2xl"
              style={{ background: "var(--gradient-mint)" }}
              aria-label="Image placeholder"
            >
              <ImageIcon className="h-6 w-6 text-white/90" />
            </div>
            <span className="text-sm font-semibold">{opt.text}</span>
          </button>
        );
      })}
    </div>
  );
}

// ---------- Drag & drop (pick items that belong) ----------
function DragDropRenderer({
  question,
  value,
  onChange,
}: {
  question: Question;
  value: string[] | null;
  onChange: (v: AnswerValue) => void;
}) {
  const selected = value ?? [];
  const toggle = (id: string) => {
    const next = selected.includes(id)
      ? selected.filter((x) => x !== id)
      : [...selected, id];
    onChange(next);
  };
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
        Select every option that belongs.
      </p>
      <div className="flex flex-wrap gap-2">
        {(question.options ?? []).map((opt) => {
          const on = selected.includes(opt.id);
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => toggle(opt.id)}
              className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-sm font-semibold shadow-md transition-all ${
                on ? "text-white" : "bg-white/85 hover:-translate-y-0.5"
              }`}
              style={on ? { background: "var(--gradient-button)" } : undefined}
            >
              <GripVertical className="h-4 w-4 opacity-60" />
              {opt.text}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Match pairs ----------
function MatchRenderer({
  question,
  value,
  onChange,
}: {
  question: Question;
  value: Record<string, string> | null;
  onChange: (v: AnswerValue) => void;
}) {
  const expected = question.correctAnswer as Record<string, string>;
  const leftIds = Object.keys(expected);
  const rightIds = Object.values(expected);
  const options = question.options ?? [];
  const label = (id: string) => options.find((o) => o.id === id)?.text ?? id;
  const matches = value ?? {};
  const [pickLeft, setPickLeft] = useState<string | null>(null);

  const setPair = (rightId: string) => {
    if (!pickLeft) return;
    onChange({ ...matches, [pickLeft]: rightId });
    setPickLeft(null);
  };

  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="flex flex-col gap-2">
        {leftIds.map((id) => {
          const paired = matches[id];
          const active = pickLeft === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setPickLeft(id)}
              className={`rounded-2xl px-3 py-3 text-left text-sm font-semibold shadow-md transition-all ${
                active
                  ? "text-white ring-2 ring-primary"
                  : paired
                    ? "bg-white/70"
                    : "bg-white/85 hover:-translate-y-0.5"
              }`}
              style={active ? { background: "var(--gradient-button)" } : undefined}
            >
              <div>{label(id)}</div>
              {paired && (
                <div className="mt-1 text-[11px] font-bold uppercase tracking-wider text-primary">
                  → {label(paired)}
                </div>
              )}
            </button>
          );
        })}
      </div>
      <div className="flex flex-col gap-2">
        {rightIds.map((id) => {
          const takenBy = Object.entries(matches).find(([, v]) => v === id)?.[0];
          return (
            <button
              key={id}
              type="button"
              disabled={!pickLeft || !!takenBy}
              onClick={() => setPair(id)}
              className={`rounded-2xl px-3 py-3 text-left text-sm font-semibold shadow-md transition-all ${
                takenBy
                  ? "bg-white/60 text-foreground/60"
                  : pickLeft
                    ? "bg-white/85 hover:-translate-y-0.5"
                    : "bg-white/60 text-foreground/50"
              }`}
            >
              {label(id)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Order / Sort ----------
function OrderRenderer({
  question,
  value,
  onChange,
}: {
  question: Question;
  value: string[] | null;
  onChange: (v: AnswerValue) => void;
}) {
  const initial = useMemo(() => {
    const ids = (question.options ?? []).map((o) => o.id);
    return [...ids].sort(() => Math.random() - 0.5);
  }, [question.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const [order, setOrder] = useState<string[]>(value ?? initial);

  useEffect(() => {
    if (!value) onChange(order);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    [next[idx], next[target]] = [next[target], next[idx]];
    setOrder(next);
    onChange(next);
  };

  const label = (id: string) =>
    question.options?.find((o) => o.id === id)?.text ?? id;

  return (
    <div className="glass flex flex-col gap-2 rounded-3xl p-3">
      {order.map((id, idx) => (
        <div
          key={id}
          className="flex items-center gap-3 rounded-2xl bg-white/85 p-3 shadow-sm"
        >
          <span className="grid h-7 w-7 place-items-center rounded-full bg-white text-xs font-bold shadow">
            {idx + 1}
          </span>
          <span className="flex-1 truncate text-sm font-semibold">{label(id)}</span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => move(idx, -1)}
              disabled={idx === 0}
              className="grid h-8 w-8 place-items-center rounded-xl bg-white shadow disabled:opacity-30"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => move(idx, 1)}
              disabled={idx === order.length - 1}
              className="grid h-8 w-8 place-items-center rounded-xl bg-white shadow disabled:opacity-30"
            >
              <ArrowDown className="h-4 w-4" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
