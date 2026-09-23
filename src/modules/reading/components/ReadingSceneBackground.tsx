// The illustrated reading-nook background for /reading only — Writing and
// Math keep the gradient+scattered-symbol backdrop from the previous
// redesign round (modules/practice/PracticeBackdrop), untouched.
//
// Same neutral-failure discipline as everywhere else in this app: if
// /reading-bg.png is missing or fails to load, this degrades to the
// existing warm gradient (--gradient-practice-bg, same one Writing/Math
// still use) rather than showing a broken image or blank screen. Detected
// with a real <img onError>, not just a CSS background-image (which has
// no load-failure signal of its own) — the invisible <img> exists only to
// observe that event; the actual paint is a CSS background so
// background-size/position can be controlled precisely.
//
// background-position is deliberately not "center": the image's painted
// empty area (where the word/letter card and controls sit) is offset
// right-of-center and toward the upper half, not dead center — see
// docs/READING_SCENE_REDESIGN.md for the exact fractional bounds this
// was measured against and the crop testing performed at mobile-portrait
// and desktop-landscape widths.

import { useState } from "react";

export function ReadingSceneBackground() {
  const [failed, setFailed] = useState(false);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
      style={
        failed
          ? { background: "var(--gradient-practice-bg)" }
          : {
              backgroundImage: "url(/reading-bg.png)",
              backgroundSize: "cover",
              backgroundPosition: "62% 28%",
              backgroundRepeat: "no-repeat",
            }
      }
    >
      {/* Invisible load-failure sensor only — never rendered visibly. */}
      {!failed && (
        <img src="/reading-bg.png" alt="" className="hidden" onError={() => setFailed(true)} />
      )}
      {/* A light scrim + very slight blur softens the scene behind the
          foreground elements (card, Edu, buttons) per this round's Part 4,
          without rebuilding the background as CSS shapes — still the same
          photo, just slightly quieter behind the UI. See the measured
          contrast ratios in docs/READING_SCENE_REDESIGN.md for why this
          alone isn't relied on for text contrast (every text element sits
          on its own near-opaque card/pill/bubble regardless). */}
      {!failed && <div className="absolute inset-0 bg-white/15 backdrop-blur-[1.5px]" />}
    </div>
  );
}
