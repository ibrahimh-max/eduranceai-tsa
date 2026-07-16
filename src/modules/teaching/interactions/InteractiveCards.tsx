// Interactive flip cards — click to reveal the back.

import { useState } from "react";
import { ActivityPrompt } from "./DragDrop";
import type { FlipCard, InteractionCallbacks } from "./types";

export interface InteractiveCardsProps extends InteractionCallbacks {
  prompt: string;
  cards: FlipCard[];
}

export function InteractiveCards({ prompt, cards, onComplete }: InteractiveCardsProps) {
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});

  const toggle = (id: string) => {
    setFlipped((f) => {
      const next = { ...f, [id]: !f[id] };
      const allSeen = cards.every((c) => next[c.id]);
      if (allSeen) onComplete?.();
      return next;
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <ActivityPrompt>{prompt}</ActivityPrompt>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => {
          const isFlipped = !!flipped[c.id];
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => toggle(c.id)}
              className={`relative min-h-[120px] rounded-2xl p-4 text-left shadow-md transition-transform hover:-translate-y-0.5 ${
                isFlipped ? "bg-primary text-primary-foreground" : "bg-white"
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-wider opacity-70">
                {isFlipped ? "Back" : "Tap to flip"}
              </div>
              <div className="mt-1 font-display text-lg font-extrabold">
                {isFlipped ? c.back : c.front}
              </div>
              {!isFlipped && c.frontEmoji && (
                <div className="mt-1 text-3xl">{c.frontEmoji}</div>
              )}
            </button>
          );
        })}
      </div>
      <p className="text-[11px] text-muted-foreground">
        Flip every card to reveal the details.
      </p>
    </div>
  );
}
