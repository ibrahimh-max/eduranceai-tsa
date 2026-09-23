// The big, clear item card — the entire point of the screen, and the most
// vibrant element on it. Huge type, generous whitespace, nothing else
// competing for attention. The banner overlay is the ONLY feedback state
// this renders — there is no "wrong" visual anywhere in this component,
// by construction: the parent only ever passes banner.kind "celebrate" or
// "together", never anything red.
//
// No "WORD"/"LETTER" eyebrow label — removed per this round's feedback as
// redundant (the prompt above the card already says e.g. "Read this
// word"). A small colorful icon replaces it as the card's secondary
// element when one exists for this word/letter (modules/reading/wordIcons
// — a checked, honest set: no icon shown at all when none is a good fit,
// never a wrong/misleading one). Card padding/type sizes are slightly
// reduced from the previous round, which was oversized without adding
// learning value.
//
// The entrance transition (fade + slight scale on a new item) uses
// framer-motion, already a dependency in this project (see
// components/ui/spotlight.tsx) and the same "fade+scale card entrance"
// pattern found on 21st.dev's micro-scale-fade component before building
// anything bespoke — see docs/READING_SCENE_REDESIGN.md. Reduced-motion
// is checked explicitly via useReducedMotion() rather than relying only
// on the global CSS media query, since this is a JS-driven animation.

import { motion, useReducedMotion } from "framer-motion";
import type { ReadingItem } from "../types";
import { iconForReadingItem } from "../wordIcons";

export type ReadingCardBanner = null | { kind: "celebrate" | "together"; text: string };

export function ReadingCard({ item, banner }: { item: ReadingItem; banner: ReadingCardBanner }) {
  const celebrating = banner?.kind === "celebrate";
  const reduceMotion = useReducedMotion();
  const Icon = iconForReadingItem(item);
  return (
    <div
      className={`practice-card relative w-full max-w-lg rounded-[36px] p-2 ${
        celebrating ? "animate-celebrate" : ""
      }`}
    >
      <div className="practice-card-inner relative flex min-h-0 flex-col items-center gap-4 overflow-hidden rounded-[32px] px-8 py-10 text-center sm:py-16">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-25 blur-3xl"
          style={{ background: "var(--gradient-warm)" }}
        />
        <motion.span
          key={item.id}
          initial={reduceMotion ? false : { opacity: 0, scale: 0.88 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, ease: [0.22, 0.9, 0.3, 1.1] }}
          className="relative block font-display font-extrabold leading-none text-foreground"
          style={{
            fontSize:
              item.type === "sentence"
                ? "clamp(2.1rem, 7.5vw, 4.25rem)"
                : item.type === "word" || item.type === "blend"
                  ? "clamp(3.25rem, 12vw, 6.5rem)"
                  : "clamp(5rem, 17vw, 8.5rem)",
          }}
        >
          {item.label}
        </motion.span>

        {Icon && (
          <span
            className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white shadow-md sm:h-14 sm:w-14"
            style={{ background: "var(--gradient-hero)" }}
            aria-hidden="true"
          >
            <Icon className="h-6 w-6 sm:h-7 sm:w-7" />
          </span>
        )}

        {banner && (
          <div
            className={`absolute inset-0 grid animate-fade-in place-items-center overflow-hidden rounded-[36px] px-6 text-center ${
              celebrating ? "" : "glass-deep"
            }`}
            style={celebrating ? { background: "var(--gradient-warm)" } : undefined}
          >
            {/* --heading, not white: white-on-warm-gradient measures ~1.8-2.8:1,
                below WCAG AA even for large text — --heading clears 5-8:1.
                Font size is length-aware: the short celebration lines ("Great
                job!") stay huge, but the longer technical-failure/remediation
                sentences need to actually fit the (now smaller, per this
                round) card instead of being clipped by its own overflow —
                a real crop bug found and fixed during this round's browser
                verification. */}
            <span
              className={`font-display font-extrabold leading-tight ${
                banner.text.length > 24 ? "text-lg sm:text-2xl" : "text-3xl sm:text-4xl"
              } ${celebrating ? "" : "text-white"}`}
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
