// Simple visual progress indicator — a count and a row of dots, scoped to
// whichever stage (letters/numbers/words) the child is currently in.
// Deliberately NOT a percentage or score: "12 of 26 letters done", never
// "46%" and never any pass/fail framing. This is practice, not assessment.

import type { ReadingItemType } from "../types";

const STAGE_NOUN: Record<ReadingItemType, string> = {
  letter: "letters",
  number: "numbers",
  sound: "sounds",
  blend: "blends",
  word: "words",
  sentence: "sentences",
};

export function StageProgress({
  stage,
  completed,
  total,
}: {
  stage: ReadingItemType;
  completed: number;
  total: number;
}) {
  return (
    <div className="glass flex flex-col items-center gap-2 rounded-3xl px-6 py-3">
      <span className="text-sm font-bold text-foreground">
        {completed} of {total} {STAGE_NOUN[stage]} done
      </span>
      <div className="flex max-w-xs flex-wrap justify-center gap-1.5" aria-hidden="true">
        {Array.from({ length: total }).map((_, i) => (
          <span
            key={i}
            className="h-2.5 w-2.5 rounded-full"
            style={{
              background:
                i < completed
                  ? "var(--gradient-mint)"
                  : "color-mix(in oklab, var(--forest) 15%, transparent)",
            }}
          />
        ))}
      </div>
    </div>
  );
}
