// The big, clear item card — the entire point of the screen. Huge type,
// generous whitespace, nothing else competing for attention. The banner
// overlay is the ONLY feedback state this renders — there is no "wrong"
// visual anywhere in this component, by construction: the parent only
// ever passes banner.kind "celebrate" or "together", never anything red.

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
  return (
    <div className="glass floating relative flex w-full max-w-xl flex-col items-center gap-3 overflow-hidden rounded-[40px] px-8 py-16 text-center sm:py-24">
      <div
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-25 blur-3xl"
        style={{ background: "var(--gradient-hero)" }}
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
        <div className="glass-deep absolute inset-0 grid animate-fade-in place-items-center rounded-[40px] px-6 text-center">
          <span className="font-display text-3xl font-extrabold text-white sm:text-4xl">
            {banner.text}
          </span>
        </div>
      )}
    </div>
  );
}
