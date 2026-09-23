// The manual "continue without a speech check" escape hatch — visually
// distinct and secondary on purpose (small, muted, no gradient/shadow),
// never presented as equal to the normal Listen/mic path. Shown either
// when this device has no mic at all, or after repeated technical failures
// on a device that does — see ReadingActionArea's FailureState.

import { Check } from "lucide-react";

export function ManualFallback({
  onClick,
  disabled,
  label = "Continue without speech check",
}: {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="flex items-center gap-1.5 rounded-full bg-white/70 px-4 py-2 text-xs font-bold text-foreground underline decoration-dotted underline-offset-4 transition-colors hover:bg-white/90 disabled:opacity-50"
    >
      <Check className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}
