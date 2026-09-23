// The illustrated reading-nook background for /reading only — Writing and
// Math keep the gradient+scattered-symbol backdrop (modules/practice/
// PracticeBackdrop), untouched.
//
// Full-scene art, replacing the previous round's single static photo +
// separate Edu layer: `public/scenes/reading-{idle,listening,correct}.png`
// are three complete illustrations of the same room and character, Edu's
// pose baked into each one (see routes/reading.tsx's `sceneForUiState` for
// the state -> scene mapping). No separate Edu <img>, speech bubble, or
// icon layer sits on top of this any more — the scene IS the character.
//
// All three images are mounted at once, stacked, and crossfade via
// `opacity` + `transition-opacity` — never an instant swap, and never a
// re-fetch/flash on scene change, since nothing unmounts. `duration-350`
// is a plain CSS transition, so the app-wide `prefers-reduced-motion`
// media query (styles.css) already zeroes it automatically; a
// reduced-motion user gets an instant (but still correct) swap rather
// than no animation guard being applied at all.
//
// Same neutral-failure discipline as everywhere else in this app: if ANY
// of the three images fails to load, this degrades to the existing warm
// gradient (--gradient-practice-bg) for all states rather than showing a
// broken/inconsistent scene. Detected with real <img onError> sensors,
// since a CSS background-image has no load-failure signal of its own.
//
// background-position is deliberately not "center" — measured by
// sampling the actual shipped PNGs' pixel data (not eyeballed): the
// character/shelf/beanbag occupy roughly the left third of the frame,
// the intended-empty wall spans roughly 38-84% of the width, and the
// window/curtain (bright, busy) starts around 84%. Tuned against that,
// then verified against the required viewport widths — see
// docs/READING_FULL_SCENE_SWAP.md.

import { useState } from "react";

export type ReadingScene = "idle" | "listening" | "correct";

const SCENE_SRC: Record<ReadingScene, string> = {
  idle: "/scenes/reading-idle.png",
  listening: "/scenes/reading-listening.png",
  correct: "/scenes/reading-correct.png",
};

const SCENES = Object.keys(SCENE_SRC) as ReadingScene[];

export function ReadingSceneBackground({ scene }: { scene: ReadingScene }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{ background: "var(--gradient-practice-bg)" }}
      />
    );
  }

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {SCENES.map((key) => (
        <div
          key={key}
          className="absolute inset-0 transition-opacity duration-[350ms] ease-in-out"
          style={{
            backgroundImage: `url(${SCENE_SRC[key]})`,
            backgroundSize: "cover",
            backgroundPosition: "42% 32%",
            backgroundRepeat: "no-repeat",
            opacity: key === scene ? 1 : 0,
          }}
        />
      ))}
      {/* Invisible load-failure sensors only, one per scene — never
          rendered visibly. A single failure drops ALL THREE back to the
          gradient, so the fallback is never a mix of photo + gradient. */}
      {SCENES.map((key) => (
        <img
          key={key}
          src={SCENE_SRC[key]}
          alt=""
          className="hidden"
          onError={() => setFailed(true)}
        />
      ))}
      {/* Same light scrim + slight blur as the previous round, softening
          the scene behind the card/pills without hiding the art or
          relying on it for text contrast (every text element still sits
          on its own near-opaque card/pill). */}
      <div className="absolute inset-0 bg-white/15 backdrop-blur-[1.5px]" />
    </div>
  );
}
