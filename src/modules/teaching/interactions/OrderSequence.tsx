// Order a sequence — reorder items with up/down arrows.

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { ActivityFooter, ActivityPrompt } from "./DragDrop";
import type { InteractionCallbacks, OrderItem } from "./types";

export interface OrderSequenceProps extends InteractionCallbacks {
  prompt: string;
  items: OrderItem[];
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function OrderSequence({ prompt, items, onComplete }: OrderSequenceProps) {
  const initial = useMemo(() => shuffle(items), [items]);
  const [seq, setSeq] = useState<OrderItem[]>(initial);
  const [checked, setChecked] = useState(false);

  const move = (idx: number, dir: -1 | 1) => {
    setChecked(false);
    const next = [...seq];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setSeq(next);
  };
  const reset = () => {
    setSeq(shuffle(items));
    setChecked(false);
  };
  const check = () => {
    setChecked(true);
    const ok = seq.every((it, i) => it.correctOrder === i + 1);
    if (ok) onComplete?.();
  };

  return (
    <div className="flex flex-col gap-4">
      <ActivityPrompt>{prompt}</ActivityPrompt>
      <ol className="flex flex-col gap-2">
        {seq.map((it, i) => {
          const correct = checked && it.correctOrder === i + 1;
          const wrong = checked && !correct;
          return (
            <li
              key={it.id}
              className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 shadow-sm ${
                correct ? "bg-emerald-500 text-white" : wrong ? "bg-rose-500 text-white" : "bg-white"
              }`}
            >
              <span
                className="grid h-8 w-8 shrink-0 place-items-center rounded-xl font-display text-sm font-extrabold text-primary-foreground shadow"
                style={{ background: "var(--gradient-button)" }}
              >
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-bold">
                {it.emoji && <span className="mr-1">{it.emoji}</span>}
                {it.label}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => move(i, -1)}
                  disabled={i === 0}
                  className="grid h-8 w-8 place-items-center rounded-full bg-white/80 text-foreground shadow disabled:opacity-40"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => move(i, 1)}
                  disabled={i === seq.length - 1}
                  className="grid h-8 w-8 place-items-center rounded-full bg-white/80 text-foreground shadow disabled:opacity-40"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      <ActivityFooter
        onCheck={check}
        onReset={reset}
        checked={checked}
        allCorrect={seq.every((it, i) => it.correctOrder === i + 1)}
      />
    </div>
  );
}
