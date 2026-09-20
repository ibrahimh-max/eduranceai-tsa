// The big, clear item card — the entire point of the screen, and now the
// most vibrant element on it (see docs/PRACTICE_SCREEN_REDESIGN.md). Huge
// type, generous whitespace, nothing else competing for attention. The
// banner overlay is the ONLY feedback state this renders — there is no
// "wrong" visual anywhere in this component, by construction: the parent
// only ever passes banner.kind "celebrate" or "together", never anything
// red.

import type { ReadingItem, ReadingItemType } from "../types";

export type ReadingCardBanner = null | { kind: "celebrate" | "together"; text: string };

const STAGE_LABEL: Record<ReadingItemType, string> = {
  letter: "Letter",
  number: "Number",
  sound: "Sound",
  blend: "Blend",
  word: "Word",
  sentence: "Sentence",
};

export function ReadingCard({ item, banner }: { item: ReadingItem; banner: ReadingCardBanner }) {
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
          {STAGE_LABEL[item.type]}
        </span>
        <span
          key={item.id}
          className="relative animate-pop font-display font-extrabold leading-none text-foreground"
          style={{
            fontSize:
              item.type === "sentence"
                ? "clamp(2.5rem, 9vw, 5rem)"
                : item.type === "word" || item.type === "blend"
                  ? "clamp(4rem, 15vw, 8rem)"
                  : "clamp(6rem, 22vw, 12rem)",
          }}
        >
          {item.label}
        </span>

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
