// Sort items into buckets — click an item, then click a bucket.

import { useMemo, useState } from "react";
import { ActivityFooter, ActivityPrompt } from "./DragDrop";
import type { InteractionCallbacks, SortBucket, SortItem } from "./types";

export interface SortBucketsProps extends InteractionCallbacks {
  prompt: string;
  items: SortItem[];
  buckets: SortBucket[];
}

export function SortBuckets({ prompt, items, buckets, onComplete }: SortBucketsProps) {
  const [placement, setPlacement] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  const unplaced = useMemo(
    () => items.filter((it) => !placement[it.id]),
    [items, placement],
  );

  const place = (itemId: string, bucketId: string) => {
    setChecked(false);
    setPlacement((p) => ({ ...p, [itemId]: bucketId }));
    setSelected(null);
  };
  const reset = () => {
    setPlacement({});
    setSelected(null);
    setChecked(false);
  };
  const check = () => {
    setChecked(true);
    const all = items.every((it) => placement[it.id] === it.correctBucketId);
    if (all) onComplete?.();
  };

  return (
    <div className="flex flex-col gap-4">
      <ActivityPrompt>{prompt}</ActivityPrompt>
      <div className="rounded-2xl bg-white/70 p-3">
        <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Pick an item
        </div>
        <div className="flex flex-wrap gap-2">
          {unplaced.length === 0 && (
            <span className="text-[11px] text-muted-foreground">All items placed.</span>
          )}
          {unplaced.map((it) => (
            <button
              key={it.id}
              type="button"
              onClick={() => setSelected((s) => (s === it.id ? null : it.id))}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold shadow-sm transition-transform ${
                selected === it.id ? "scale-105 bg-primary text-primary-foreground" : "bg-white"
              }`}
            >
              {it.emoji && <span>{it.emoji}</span>}
              {it.label}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {buckets.map((b) => {
          const inside = items.filter((it) => placement[it.id] === b.id);
          return (
            <button
              key={b.id}
              type="button"
              disabled={!selected}
              onClick={() => selected && place(selected, b.id)}
              className={`min-h-[110px] rounded-2xl border-2 border-dashed p-3 text-left transition-colors ${
                selected
                  ? "cursor-pointer border-primary bg-primary/5"
                  : "border-white/70 bg-white/60"
              }`}
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-primary">
                {b.label}
              </div>
              {b.hint && (
                <div className="mt-0.5 text-[11px] text-muted-foreground">{b.hint}</div>
              )}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {inside.length === 0 && (
                  <span className="text-[11px] text-muted-foreground/70">Empty</span>
                )}
                {inside.map((it) => {
                  const correct = checked && it.correctBucketId === b.id;
                  const wrong = checked && it.correctBucketId !== b.id;
                  return (
                    <span
                      key={it.id}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold text-white ${
                        correct ? "bg-emerald-500" : wrong ? "bg-rose-500" : "bg-primary"
                      }`}
                    >
                      {it.emoji}
                      {it.label}
                    </span>
                  );
                })}
              </div>
            </button>
          );
        })}
      </div>
      <ActivityFooter
        onCheck={check}
        onReset={reset}
        disabled={unplaced.length > 0}
        checked={checked}
        allCorrect={items.every((it) => placement[it.id] === it.correctBucketId)}
      />
    </div>
  );
}
