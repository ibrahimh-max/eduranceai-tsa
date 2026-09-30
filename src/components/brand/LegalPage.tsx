import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { BrandAuthShell, BrandHeading } from "@/components/brand/BrandPrimitives";

export function LegalPage({
  eyebrow,
  title,
  summary,
  children,
}: {
  eyebrow: string;
  title: string;
  summary: string;
  children: ReactNode;
}) {
  return (
    <BrandAuthShell>
      <BrandHeading eyebrow={eyebrow} title={title} description={summary} />
      <div className="mb-7 rounded-2xl border border-amber-300/25 bg-amber-200/[0.08] p-4 text-sm leading-relaxed text-amber-100/80">
        Baseline product document — last updated 30 September 2026. Organization-specific legal
        details, official notice contacts and governing-law terms require founder and legal review
        before public production launch.
      </div>
      <article className="space-y-7 text-sm leading-7 text-white/65 [&_h2]:mb-2 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-white [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
        {children}
      </article>
      <nav
        className="mt-9 flex flex-wrap gap-4 border-t border-white/10 pt-6 text-sm font-bold"
        aria-label="Legal pages"
      >
        <Link to="/terms" className="text-[var(--brand-primary)] underline underline-offset-4">
          Terms
        </Link>
        <Link to="/privacy" className="text-[var(--brand-primary)] underline underline-offset-4">
          Privacy
        </Link>
        <Link to="/signup" className="text-[var(--brand-primary)] underline underline-offset-4">
          Return to signup
        </Link>
      </nav>
    </BrandAuthShell>
  );
}
