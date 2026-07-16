// Clickable hotspots on top of a placeholder background.
// The Admin Dashboard will swap the placeholder with a real Canva asset.

import { useState } from "react";
import { ActivityPrompt } from "./DragDrop";
import type { Hotspot, InteractionCallbacks } from "./types";

export interface ClickableHotspotsProps extends InteractionCallbacks {
  prompt: string;
  hotspots: Hotspot[];
  /** Tailwind gradient utility for the placeholder background. */
  bgGradient?: string;
  /** Human-readable label shown centered on the placeholder. */
  placeholderLabel?: string;
}

export function ClickableHotspots({
  prompt,
  hotspots,
  bgGradient = "bg-gradient-to-br from-sky-200 via-cyan-200 to-emerald-200",
  placeholderLabel = "Background Placeholder",
  onComplete,
}: ClickableHotspotsProps) {
  const [active, setActive] = useState<string | null>(null);
  const [seen, setSeen] = useState<Record<string, boolean>>({});

  const open = (id: string) => {
    setActive(id);
    setSeen((s) => {
      const next = { ...s, [id]: true };
      if (hotspots.every((h) => next[h.id])) onComplete?.();
      return next;
    });
  };

  const activeHotspot = hotspots.find((h) => h.id === active);

  return (
    <div className="flex flex-col gap-4">
      <ActivityPrompt>{prompt}</ActivityPrompt>
      <div
        className={`relative h-64 overflow-hidden rounded-3xl ${bgGradient} sm:h-80`}
        aria-label="Background Placeholder"
      >
        <div className="absolute left-1/2 top-3 -translate-x-1/2">
          <span className="glass rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
            {placeholderLabel}
          </span>
        </div>
        {hotspots.map((h) => (
          <button
            key={h.id}
            type="button"
            onClick={() => open(h.id)}
            style={{ left: `${h.x}%`, top: `${h.y}%` }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full shadow-lg transition-transform hover:scale-110 ${
              active === h.id ? "ring-4 ring-primary" : ""
            }`}
          >
            <span
              className={`grid h-9 w-9 place-items-center rounded-full text-xs font-bold text-primary-foreground ${
                seen[h.id] ? "bg-emerald-500" : ""
              }`}
              style={!seen[h.id] ? { background: "var(--gradient-button)" } : undefined}
            >
              {h.label.slice(0, 1)}
            </span>
          </button>
        ))}
      </div>
      <div className="rounded-2xl bg-white/80 p-4 shadow-sm">
        {activeHotspot ? (
          <>
            <div className="text-[10px] font-bold uppercase tracking-wider text-primary">
              {activeHotspot.label}
            </div>
            <p className="mt-1 text-sm text-foreground/85">
              {activeHotspot.description}
            </p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            Tap any glowing spot on the image to learn about that part.
          </p>
        )}
      </div>
    </div>
  );
}
