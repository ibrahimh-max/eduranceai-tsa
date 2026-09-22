// The big, clear item card — the entire point of the screen, and the most
// vibrant element on it. Huge type, generous whitespace, nothing else
// competing for attention. The banner overlay is the ONLY feedback state
// this renders — there is no "wrong" visual anywhere in this component,
// by construction: the parent only ever passes banner.kind "celebrate" or
// "together", never anything red.
//
// The entrance transition (fade + slight scale on a new item) uses
// framer-motion, already a dependency in this project (see
// components/ui/spotlight.tsx) and the same "fade+scale card entrance"
// pattern found on 21st.dev's micro-scale-fade component before building
// anything bespoke — see docs/READING_SCENE_REDESIGN.md. Reduced-motion
// is checked explicitly via useReducedMotion() rather than relying only
// on the global CSS media query, since this is a JS-driven animation.

import { motion, useReducedMotion } from "framer-motion";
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
  const reduceMotion = useReducedMotion();
  return (
    <div
      className={`practice-card relative w-full max-w-xl rounded-[40px] p-2 ${
        celebrating ? "animate-celebrate" : ""
      }`}
    >
      <div className="practice-card-inner relative flex min-h-0 flex-col items-center gap-3 overflow-hidden rounded-[36px] px-8 py-12 text-center sm:py-20">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-25 blur-3xl"
          style={{ background: "var(--gradient-warm)" }}
        />
        {/* --primary-on-light, not text-primary: measured 1.48:1 against
            this card's near-opaque white — --primary-on-light clears 5.65:1. */}
        <span
          className="relative text-sm font-bold uppercase tracking-[0.3em]"
          style={{ color: "var(--primary-on-light)" }}
        >
          {STAGE_LABEL[item.type]}
        </span>
        <motion.span
          key={item.id}
          initial={reduceMotion ? false : { opacity: 0, scale: 0.88 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, ease: [0.22, 0.9, 0.3, 1.1] }}
          className="relative block font-display font-extrabold leading-none text-foreground"
          style={{
            fontSize:
              item.type === "sentence"
                ? "clamp(2.5rem, 9vw, 5rem)"
                : item.type === "word" || item.type === "blend"
                  ? "clamp(4rem, 15vw, 8rem)"
                  : "clamp(6rem, 20vw, 10rem)",
          }}
        >
          {item.label}
        </motion.span>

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
