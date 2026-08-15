// Simple visual progress indicator — one combined count across letters
// and numbers together ("18 of 36 characters practised"), not split by
// kind like /reading's per-stage indicator, and never a percentage or
// score. This is practice, not assessment.

export function WritingProgress({ completed, total }: { completed: number; total: number }) {
  return (
    <div className="glass flex flex-col items-center gap-2 rounded-3xl px-6 py-3">
      <span className="text-sm font-bold text-foreground">
        {completed} of {total} characters practised
      </span>
      <div className="flex max-w-sm flex-wrap justify-center gap-1.5" aria-hidden="true">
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
