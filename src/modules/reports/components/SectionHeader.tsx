// Shared report section header.
//
// Extracted so the Evaluation Engine sections and the existing MRI sections
// share one presentation rather than each carrying a copy.

import type { ReactNode } from "react";

export function SectionHeader({
  icon,
  title,
  subtitle,
}: {
  icon: ReactNode;
  title: string;
  subtitle?: string;
}) {
  return (
    <header className="mb-4 flex items-start gap-3">
      <span
        className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow"
        style={{ background: "var(--gradient-button)" }}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <h2 className="font-display text-xl font-extrabold sm:text-2xl">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
    </header>
  );
}
