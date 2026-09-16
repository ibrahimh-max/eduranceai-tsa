// The big, clear item card — same role as modules/reading/components/
// ReadingCard.tsx. A "recognize" item shows the numeral; a "count" item
// shows a dot array instead and never reveals the numeral until the
// banner does (the point is to count, not read).

import type { MathItem } from "../types";

export type MathCardBanner = null | { kind: "celebrate" | "together"; text: string };

export function MathCard({ item, banner }: { item: MathItem; banner: MathCardBanner }) {
  return (
    <div className="glass floating relative flex w-full max-w-xl flex-col items-center gap-3 overflow-hidden rounded-[40px] px-8 py-16 text-center sm:py-24">
      <div
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-25 blur-3xl"
        style={{ background: "var(--gradient-hero)" }}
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
              style={{ background: "var(--gradient-button)" }}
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
        <div className="glass-deep absolute inset-0 grid animate-fade-in place-items-center rounded-[40px] px-6 text-center">
          <span className="font-display text-3xl font-extrabold text-white sm:text-4xl">
            {banner.text}
          </span>
        </div>
      )}
    </div>
  );
}
