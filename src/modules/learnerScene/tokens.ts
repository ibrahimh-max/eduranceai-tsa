// Turns learning content into addressable tokens: every word — and every
// letter within a word — becomes its own element. Today's Reading content is
// a single letter or word ("A", "cat"); this is built so sentence content
// ("I see a cat.") drops in later with no re-architecture.

import { useEffect, useState } from "react";

export interface WordToken {
  index: number;
  text: string;
  letters: string[];
}

export function tokenize(content: string): WordToken[] {
  return content
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((text, index) => ({ index, text, letters: Array.from(text) }));
}

/** What the learning object should highlight right now. */
export type HighlightState =
  | { kind: "none" }
  /** Whole content, while its audio plays — the only mode possible today,
   *  since no per-word/letter timing data exists. */
  | { kind: "all" }
  /** One word (and optionally one letter within it). Driven by timing data. */
  | { kind: "token"; wordIndex: number; letterIndex?: number };

/** Per-token audio alignment, e.g. produced by a forced-alignment pass over
 *  the ElevenLabs clips. Not available yet — the API accepts it so karaoke-
 *  style highlighting needs no component changes once it exists. */
export interface TokenTiming {
  wordIndex: number;
  letterIndex?: number;
  startMs: number;
  endMs: number;
}

const NONE: HighlightState = { kind: "none" };
const ALL: HighlightState = { kind: "all" };

/** Highlight state for audio that is (or isn't) playing. Without timings it
 *  highlights everything for the duration of playback — it never invents an
 *  alignment. With timings it follows the active token. */
export function useSpokenHighlight(playing: boolean, timings?: TokenTiming[]): HighlightState {
  const [active, setActive] = useState<HighlightState>(NONE);

  useEffect(() => {
    if (!playing || !timings?.length) return;
    if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") return;
    const startedAt = performance.now();
    let frame = 0;
    let lastKey = "";
    const tick = () => {
      const elapsed = performance.now() - startedAt;
      const current = timings.find((t) => elapsed >= t.startMs && elapsed < t.endMs);
      const key = current ? `${current.wordIndex}:${current.letterIndex ?? ""}` : "none";
      if (key !== lastKey) {
        lastKey = key;
        setActive(
          current
            ? { kind: "token", wordIndex: current.wordIndex, letterIndex: current.letterIndex }
            : NONE,
        );
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [playing, timings]);

  if (!playing) return NONE;
  if (!timings?.length) return ALL;
  return active;
}
