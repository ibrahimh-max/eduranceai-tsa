// Match pairs — click a left tile, then a right tile to pair.

import { useMemo, useState } from "react";
import { ActivityFooter, ActivityPrompt } from "./DragDrop";
import type { InteractionCallbacks, MatchPair } from "./types";

export interface MatchPairsProps extends InteractionCallbacks {
  prompt: string;
  pairs: MatchPair[];
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function MatchPairs({ prompt, pairs, onComplete }: MatchPairsProps) {
  const rights = useMemo(
    () => shuffle(pairs.map((p) => ({ id: p.id, label: p.right, emoji: p.rightEmoji }))),
    [pairs],
  );
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matches, setMatches] = useState<Record<string, string>>({}); // leftId -> rightId
  const [checked, setChecked] = useState(false);

  const setLeft = (id: string) => {
    setChecked(false);
    setSelectedLeft((s) => (s === id ? null : id));
  };
  const setRight = (rightId: string) => {
    if (!selectedLeft) return;
    setChecked(false);
    setMatches((m) => ({ ...m, [selectedLeft]: rightId }));
    setSelectedLeft(null);
  };
  const reset = () => {
    setMatches({});
    setSelectedLeft(null);
    setChecked(false);
  };
  const check = () => {
    setChecked(true);
    const all = pairs.every((p) => matches[p.id] === p.id);
    if (all) onComplete?.();
  };

  const usedRightIds = new Set(Object.values(matches));

  return (
    <div className="flex flex-col gap-4">
      <ActivityPrompt>{prompt}</ActivityPrompt>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-white/70 p-3">
          <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Concept
          </div>
          <div className="flex flex-col gap-2">
            {pairs.map((p) => {
              const matched = matches[p.id];
              const correct = checked && matched === p.id;
              const wrong = checked && matched && !correct;
              const selected = selectedLeft === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setLeft(p.id)}
                  className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm font-bold shadow-sm transition-colors ${
                    selected
                      ? "bg-primary text-primary-foreground"
                      : correct
                        ? "bg-emerald-500 text-white"
                        : wrong
                          ? "bg-rose-500 text-white"
                          : "bg-white"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {p.leftEmoji && <span>{p.leftEmoji}</span>}
                    {p.left}
                  </span>
                  {matched && (
                    <span className="text-[10px] font-bold opacity-80">
                      → {pairs.find((x) => x.id === matched)?.right}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        <div className="rounded-2xl bg-white/70 p-3">
          <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Meaning
          </div>
          <div className="flex flex-col gap-2">
            {rights.map((r) => {
              const isUsed = usedRightIds.has(r.id);
              return (
                <button
                  key={r.id}
                  type="button"
                  disabled={isUsed && !selectedLeft}
                  onClick={() => setRight(r.id)}
                  className={`flex items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold shadow-sm transition-colors ${
                    selectedLeft
                      ? "bg-primary/10 hover:bg-primary/20"
                      : isUsed
                        ? "bg-white/40 text-muted-foreground"
                        : "bg-white"
                  }`}
                >
                  {r.emoji && <span>{r.emoji}</span>}
                  {r.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <ActivityFooter
        onCheck={check}
        onReset={reset}
        disabled={Object.keys(matches).length < pairs.length}
        checked={checked}
        allCorrect={pairs.every((p) => matches[p.id] === p.id)}
      />
    </div>
  );
}
