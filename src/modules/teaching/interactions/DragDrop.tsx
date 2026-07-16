// Reusable Drag & Drop primitive.
// Uses HTML5 drag-and-drop plus a click-to-place fallback for touch.

import { useMemo, useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import type { DragItem, DropZone, InteractionCallbacks } from "./types";

export interface DragDropProps extends InteractionCallbacks {
  prompt: string;
  items: DragItem[];
  zones: DropZone[];
}

export function DragDrop({ prompt, items, zones, onComplete }: DragDropProps) {
  const [placements, setPlacements] = useState<Record<string, string>>({});
  const [selectedItem, setSelectedItem] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  const placedItemIds = useMemo(() => new Set(Object.keys(placements)), [placements]);

  const place = (itemId: string, zoneId: string) => {
    setChecked(false);
    setPlacements((p) => ({ ...p, [itemId]: zoneId }));
    setSelectedItem(null);
  };

  const resetAll = () => {
    setPlacements({});
    setSelectedItem(null);
    setChecked(false);
  };

  const check = () => {
    setChecked(true);
    const allCorrect =
      items.length > 0 &&
      items.every((it) => placements[it.id] === it.correctZoneId);
    if (allCorrect) onComplete?.();
  };

  const isCorrect = (itemId: string) =>
    checked && placements[itemId] === items.find((i) => i.id === itemId)?.correctZoneId;
  const isWrong = (itemId: string) =>
    checked && !!placements[itemId] && !isCorrect(itemId);

  return (
    <div className="flex flex-col gap-4">
      <ActivityPrompt>{prompt}</ActivityPrompt>

      {/* Draggable items row */}
      <div className="rounded-2xl bg-white/70 p-3">
        <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Drag or tap an item
        </div>
        <div className="flex flex-wrap gap-2">
          {items.map((it) => {
            const placed = placedItemIds.has(it.id);
            const selected = selectedItem === it.id;
            return (
              <button
                key={it.id}
                type="button"
                draggable={!placed}
                onDragStart={(e) => {
                  if (placed) return;
                  e.dataTransfer.setData("text/plain", it.id);
                  setSelectedItem(it.id);
                }}
                onClick={() => !placed && setSelectedItem((s) => (s === it.id ? null : it.id))}
                className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-bold shadow-sm transition-transform ${
                  placed
                    ? "bg-white/40 text-muted-foreground line-through"
                    : selected
                      ? "scale-105 bg-primary text-primary-foreground"
                      : "bg-white text-foreground hover:-translate-y-0.5"
                }`}
              >
                {it.emoji && <span>{it.emoji}</span>}
                {it.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Zones */}
      <div className="grid gap-3 sm:grid-cols-2">
        {zones.map((z) => {
          const inside = items.filter((it) => placements[it.id] === z.id);
          return (
            <div
              key={z.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const id = e.dataTransfer.getData("text/plain");
                if (id) place(id, z.id);
              }}
              onClick={() => selectedItem && place(selectedItem, z.id)}
              className={`min-h-[110px] rounded-2xl border-2 border-dashed p-3 transition-colors ${
                selectedItem
                  ? "cursor-pointer border-primary bg-primary/5"
                  : "border-white/70 bg-white/60"
              }`}
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-primary">
                {z.label}
              </div>
              {z.hint && (
                <div className="mt-0.5 text-[11px] text-muted-foreground">{z.hint}</div>
              )}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {inside.length === 0 && (
                  <span className="text-[11px] text-muted-foreground/70">Drop here</span>
                )}
                {inside.map((it) => (
                  <span
                    key={it.id}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold text-white ${
                      isCorrect(it.id)
                        ? "bg-emerald-500"
                        : isWrong(it.id)
                          ? "bg-rose-500"
                          : "bg-primary"
                    }`}
                  >
                    {it.emoji}
                    {it.label}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <ActivityFooter
        onCheck={check}
        onReset={resetAll}
        disabled={Object.keys(placements).length < items.length}
        checked={checked}
        allCorrect={items.every((it) => placements[it.id] === it.correctZoneId)}
      />
    </div>
  );
}

// ---------------- Shared bits (re-exported for other primitives) ----------------
export function ActivityPrompt({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-sm font-semibold text-foreground/85">{children}</p>
  );
}

export function ActivityFooter({
  onCheck,
  onReset,
  disabled,
  checked,
  allCorrect,
}: {
  onCheck: () => void;
  onReset: () => void;
  disabled?: boolean;
  checked: boolean;
  allCorrect: boolean;
}) {
  return (
    <div className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
      {checked ? (
        <div
          className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold ${
            allCorrect ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
          }`}
        >
          {allCorrect ? "Nice — all correct!" : "Not quite — try again."}
        </div>
      ) : (
        <span className="text-[11px] text-muted-foreground">
          Place every item, then check your answer.
        </span>
      )}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1.5 text-xs font-bold text-foreground/80 shadow-sm"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </button>
        <button
          type="button"
          onClick={onCheck}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold text-primary-foreground shadow disabled:opacity-50"
          style={{ background: "var(--gradient-button)" }}
        >
          <Check className="h-3.5 w-3.5" />
          Check
        </button>
      </div>
    </div>
  );
}
