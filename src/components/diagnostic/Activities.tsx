import { useState, useRef, type ReactNode } from "react";
import { GripVertical, CheckCircle2, ArrowUp, ArrowDown } from "lucide-react";

// ---------- Drag & Categorize ----------
interface DragItem {
  id: string;
  label: string;
  emoji: string;
  bucket: string;
}
interface Bucket {
  id: string;
  label: string;
  gradient: string;
}
export function DragCategorize({
  items,
  buckets,
  onComplete,
}: {
  items: DragItem[];
  buckets: Bucket[];
  onComplete?: (correct: number, total: number) => void;
}) {
  const [placed, setPlaced] = useState<Record<string, string>>({});
  const [dragging, setDragging] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);

  const remaining = items.filter((i) => !placed[i.id]);

  const drop = (bucketId: string) => {
    if (!dragging) return;
    const next = { ...placed, [dragging]: bucketId };
    setPlaced(next);
    setDragging(null);
    setHover(null);
    if (Object.keys(next).length === items.length && onComplete) {
      const correct = items.filter((i) => next[i.id] === i.bucket).length;
      onComplete(correct, items.length);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="glass flex min-h-24 flex-wrap items-center justify-center gap-2 rounded-3xl p-4">
        {remaining.length === 0 ? (
          <span className="text-sm font-semibold text-muted-foreground">
            All sorted! ✨
          </span>
        ) : (
          remaining.map((item) => (
            <button
              key={item.id}
              draggable
              onDragStart={() => setDragging(item.id)}
              onDragEnd={() => setDragging(null)}
              className={`flex cursor-grab items-center gap-2 rounded-2xl bg-white/80 px-3 py-2 text-sm font-semibold shadow-md transition-all active:cursor-grabbing ${
                dragging === item.id ? "scale-95 opacity-50" : "hover:-translate-y-0.5"
              }`}
            >
              <span className="text-lg">{item.emoji}</span>
              {item.label}
              <GripVertical className="h-4 w-4 text-foreground/40" />
            </button>
          ))
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {buckets.map((b) => {
          const contents = items.filter((i) => placed[i.id] === b.id);
          const active = hover === b.id;
          return (
            <div
              key={b.id}
              onDragOver={(e) => {
                e.preventDefault();
                setHover(b.id);
              }}
              onDragLeave={() => setHover((h) => (h === b.id ? null : h))}
              onDrop={() => drop(b.id)}
              className={`min-h-40 rounded-3xl border-2 border-dashed p-4 transition-all ${
                active
                  ? "scale-[1.02] border-primary bg-primary/10"
                  : "border-white/60 bg-white/40"
              }`}
            >
              <div
                className={`mb-3 inline-block rounded-full px-3 py-1 text-xs font-bold text-white ${b.gradient}`}
              >
                {b.label}
              </div>
              <div className="flex flex-wrap gap-2">
                {contents.map((item) => (
                  <span
                    key={item.id}
                    className="animate-scale-in flex items-center gap-1.5 rounded-2xl bg-white px-3 py-1.5 text-sm font-semibold shadow-sm"
                  >
                    <span>{item.emoji}</span>
                    {item.label}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Sort Order ----------
export function SortOrder({
  items,
  correctOrder,
  hintLow,
  hintHigh,
  onComplete,
}: {
  items: { id: string; label: string; emoji: string }[];
  correctOrder: string[];
  hintLow: string;
  hintHigh: string;
  onComplete?: (correct: boolean) => void;
}) {
  const [order, setOrder] = useState(items);
  const [done, setDone] = useState(false);

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    [next[idx], next[target]] = [next[target], next[idx]];
    setOrder(next);
  };

  const check = () => {
    setDone(true);
    const ok = order.every((it, i) => it.id === correctOrder[i]);
    onComplete?.(ok);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-muted-foreground">
        <span className="flex items-center gap-1">
          <ArrowUp className="h-3.5 w-3.5" /> {hintLow}
        </span>
        <span className="flex items-center gap-1">
          {hintHigh} <ArrowDown className="h-3.5 w-3.5" />
        </span>
      </div>
      <div className="glass flex flex-col gap-2 rounded-3xl p-3">
        {order.map((item, idx) => {
          const isCorrect = done && item.id === correctOrder[idx];
          const isWrong = done && item.id !== correctOrder[idx];
          return (
            <div
              key={item.id}
              className={`flex items-center gap-3 rounded-2xl bg-white/80 p-3 shadow-sm transition-all ${
                isCorrect ? "ring-2 ring-emerald-400" : ""
              } ${isWrong ? "ring-2 ring-rose-300" : ""}`}
            >
              <span className="text-2xl">{item.emoji}</span>
              <span className="flex-1 truncate text-sm font-semibold">
                {item.label}
              </span>
              <div className="flex gap-1">
                <button
                  onClick={() => move(idx, -1)}
                  disabled={done || idx === 0}
                  className="grid h-8 w-8 place-items-center rounded-xl bg-white shadow disabled:opacity-30"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  onClick={() => move(idx, 1)}
                  disabled={done || idx === order.length - 1}
                  className="grid h-8 w-8 place-items-center rounded-xl bg-white shadow disabled:opacity-30"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
      {!done && (
        <button
          onClick={check}
          className="self-end rounded-2xl px-5 py-2.5 text-sm font-bold text-primary-foreground shadow-lg"
          style={{ background: "var(--gradient-button)" }}
        >
          Check my order
        </button>
      )}
    </div>
  );
}

// ---------- Match Pairs ----------
interface Pair {
  id: string;
  left: string;
  leftEmoji: string;
  right: string;
}
export function MatchPairs({
  pairs,
  onComplete,
}: {
  pairs: Pair[];
  onComplete?: (correct: number, total: number) => void;
}) {
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matches, setMatches] = useState<Record<string, string>>({});
  // shuffle rights once
  const rights = useRef(
    [...pairs]
      .map((p) => ({ id: p.id, text: p.right }))
      .sort(() => Math.random() - 0.5),
  ).current;

  const pickRight = (rightId: string) => {
    if (!selectedLeft) return;
    const next = { ...matches, [selectedLeft]: rightId };
    setMatches(next);
    setSelectedLeft(null);
    if (Object.keys(next).length === pairs.length && onComplete) {
      const correct = pairs.filter((p) => next[p.id] === p.id).length;
      onComplete(correct, pairs.length);
    }
  };

  const colors = ["bg-purple-400", "bg-sky-400", "bg-emerald-400", "bg-amber-400"];

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-6">
      <div className="flex flex-col gap-2">
        {pairs.map((p, i) => {
          const matchedTo = matches[p.id];
          return (
            <button
              key={p.id}
              onClick={() => !matchedTo && setSelectedLeft(p.id)}
              disabled={!!matchedTo}
              className={`flex items-center gap-2 rounded-2xl px-3 py-3 text-left text-sm font-semibold shadow-md transition-all ${
                selectedLeft === p.id
                  ? "scale-[1.02] ring-2 ring-primary"
                  : matchedTo
                    ? "opacity-80"
                    : "hover:-translate-y-0.5"
              } ${matchedTo ? colors[i % colors.length] + " text-white" : "bg-white/85"}`}
            >
              <span className="text-xl">{p.leftEmoji}</span>
              <span className="truncate">{p.left}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-col gap-2">
        {rights.map((r) => {
          const owner = Object.entries(matches).find(([, v]) => v === r.id)?.[0];
          const ownerIdx = owner ? pairs.findIndex((p) => p.id === owner) : -1;
          return (
            <button
              key={r.id}
              onClick={() => pickRight(r.id)}
              disabled={!!owner || !selectedLeft}
              className={`rounded-2xl px-3 py-3 text-left text-sm font-semibold shadow-md transition-all ${
                owner
                  ? colors[ownerIdx % colors.length] + " text-white"
                  : selectedLeft
                    ? "bg-white/85 hover:-translate-y-0.5 hover:ring-2 hover:ring-primary"
                    : "bg-white/60 text-foreground/60"
              }`}
            >
              {r.text}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Drag Labels onto Diagram ----------
interface LabelSlot {
  id: string;
  label: string;
  x: number; // percent
  y: number; // percent
}
export function DragLabels({
  slots,
  backgroundClass,
  diagram,
  onComplete,
}: {
  slots: LabelSlot[];
  backgroundClass: string;
  diagram: ReactNode;
  onComplete?: (correct: number, total: number) => void;
}) {
  const [placed, setPlaced] = useState<Record<string, string>>({}); // slotId -> labelId
  const [dragging, setDragging] = useState<string | null>(null);
  const [hoverSlot, setHoverSlot] = useState<string | null>(null);
  const remaining = slots.filter(
    (s) => !Object.values(placed).includes(s.id),
  );

  const drop = (slotId: string) => {
    if (!dragging) return;
    const next = { ...placed, [slotId]: dragging };
    setPlaced(next);
    setDragging(null);
    setHoverSlot(null);
    if (Object.keys(next).length === slots.length && onComplete) {
      const correct = Object.entries(next).filter(([s, l]) => s === l).length;
      onComplete(correct, slots.length);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div
        className={`relative h-80 overflow-hidden rounded-3xl ${backgroundClass}`}
        aria-label="Background Placeholder"
      >
        <div className="absolute right-3 top-3 glass rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
          Background Placeholder
        </div>
        {diagram}
        {slots.map((slot) => {
          const filled = placed[slot.id];
          const filledLabel = slots.find((s) => s.id === filled)?.label;
          const correct = filled === slot.id;
          const hovering = hoverSlot === slot.id;
          return (
            <div
              key={slot.id}
              onDragOver={(e) => {
                e.preventDefault();
                setHoverSlot(slot.id);
              }}
              onDragLeave={() =>
                setHoverSlot((h) => (h === slot.id ? null : h))
              }
              onDrop={() => drop(slot.id)}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
            >
              {filled ? (
                <span
                  className={`animate-scale-in rounded-full px-3 py-1.5 text-xs font-bold shadow-lg ${
                    correct
                      ? "bg-emerald-400 text-white"
                      : "bg-rose-300 text-white"
                  }`}
                >
                  {filledLabel}
                </span>
              ) : (
                <span
                  className={`grid h-8 w-8 place-items-center rounded-full border-2 border-dashed text-xs font-bold transition-all ${
                    hovering
                      ? "scale-125 border-primary bg-white"
                      : "border-white/80 bg-white/50"
                  }`}
                >
                  ?
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div className="glass flex flex-wrap items-center justify-center gap-2 rounded-3xl p-4">
        {remaining.length === 0 ? (
          <span className="flex items-center gap-2 text-sm font-semibold text-emerald-600">
            <CheckCircle2 className="h-4 w-4" /> All labels placed!
          </span>
        ) : (
          remaining.map((s) => (
            <button
              key={s.id}
              draggable
              onDragStart={() => setDragging(s.id)}
              onDragEnd={() => setDragging(null)}
              className={`cursor-grab rounded-2xl bg-white/85 px-3 py-2 text-sm font-semibold shadow-md active:cursor-grabbing ${
                dragging === s.id ? "scale-95 opacity-50" : "hover:-translate-y-0.5"
              }`}
            >
              {s.label}
            </button>
          ))
        )}
      </div>
    </div>
  );
}
