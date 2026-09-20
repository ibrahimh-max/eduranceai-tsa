// The big, clear item card — same role and same vibrant treatment as
// modules/reading/components/ReadingCard.tsx (see
// docs/PRACTICE_SCREEN_REDESIGN.md). A "recognize" item shows the
// numeral; a "count" item shows a dot array instead and never reveals
// the numeral until the banner does (the point is to count, not read).

import type { MathItem } from "../types";

export type MathCardBanner = null | { kind: "celebrate" | "together"; text: string };

export function MathCard({ item, banner }: { item: MathItem; banner: MathCardBanner }) {
  const celebrating = banner?.kind === "celebrate";
  return (
    <div
      className={`practice-card relative w-full max-w-xl overflow-hidden rounded-[40px] p-2 ${
        celebrating ? "animate-celebrate" : ""
      }`}
    >
      <div className="practice-card-inner relative flex flex-col items-center gap-3 overflow-hidden rounded-[36px] px-8 py-16 text-center sm:py-24">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-25 blur-3xl"
          style={{ background: "var(--gradient-warm)" }}
        />
        <span className="relative text-sm font-bold uppercase tracking-[0.3em] text-primary">
          {item.kind === "count" ? "How Many?" : "Number"}
        </span>

        {item.kind === "count" && item.quantity ? (
          <div
            key={item.id}
            className="relative flex max-w-md animate-pop flex-wrap items-center justify-center gap-3 py-4"
            role="img"
            aria-label={`${item.quantity.count} dots to count`}
          >
            {Array.from({ length: item.quantity.count }, (_, i) => (
              <span
                key={i}
                className="h-8 w-8 rounded-full sm:h-10 sm:w-10"
                style={{ background: "var(--gradient-warm)" }}
                aria-hidden="true"
              />
            ))}
          </div>
        ) : (
          <span
            key={item.id}
            className="relative animate-pop font-display font-extrabold leading-none text-foreground"
            style={{ fontSize: "clamp(6rem, 22vw, 12rem)" }}
          >
            {item.label}
          </span>
        )}

        {banner && (
          <div
            className={`absolute inset-0 grid animate-fade-in place-items-center rounded-[36px] px-6 text-center ${
              celebrating ? "" : "glass-deep"
            }`}
            style={celebrating ? { background: "var(--gradient-warm)" } : undefined}
          >
            {/* --heading, not white: white-on-warm-gradient measures ~1.8-2.8:1,
                below WCAG AA even for large text — --heading clears 5-8:1. */}
            <span
              className={`font-display text-3xl font-extrabold sm:text-4xl ${
                celebrating ? "" : "text-white"
              }`}
              style={celebrating ? { color: "var(--heading)" } : undefined}
            >
              {banner.text}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
