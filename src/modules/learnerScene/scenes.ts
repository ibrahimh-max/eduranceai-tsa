import type { SceneDefinition } from "./types";

/** The Reading room. Layered asset slots live at
 *  public/scenes/reading-room/{background,midground,foreground}.webp.
 *
 *  None are supplied yet, so every slot is `null` and the scene renders the
 *  existing painted reading nook (converted to WebP) as its background,
 *  then a pure CSS gradient if even that fails. To fill a slot: drop the
 *  file at the path below and replace `null` with the path — no component
 *  changes needed. Keep each file under ~300KB (WebP/AVIF). */
export const READING_ROOM: SceneDefinition = {
  id: "reading-room",
  layers: {
    // Wall, floor, window light — the furthest-back plate.
    background: { src: null /* "/scenes/reading-room/background.webp" */, position: "22% 72%" },
    // Shelf, window, plants — drawn with gentle ambient drift.
    midground: { src: null /* "/scenes/reading-room/midground.webp" */, drift: true },
    // Near-camera props (rug edge, cushion) painted over Edu's feet.
    foreground: { src: null /* "/scenes/reading-room/foreground.webp" */ },
  },
  fallbackBackgrounds: [
    { src: "/reading-bg.webp", position: "22% 72%" },
    { src: "/reading-bg.png", position: "22% 72%" },
  ],
};

/** Writing currently shares the warm room plate with Reading, but has its
 * own scene identity and empty layer slots so dedicated art can be supplied
 * later without changing the Writing interaction. */
export const WRITING_STUDIO: SceneDefinition = {
  id: "writing-studio",
  layers: {
    background: { src: null, position: "22% 72%" },
    midground: { src: null },
    foreground: { src: null },
  },
  fallbackBackgrounds: [
    { src: "/reading-bg.webp", position: "22% 72%" },
    { src: "/reading-bg.png", position: "22% 72%" },
  ],
};

/** Math shares the warm illustrated world while reserving independent layer
 * slots for a future number-lab background asset. */
export const MATH_LAB: SceneDefinition = {
  id: "math-lab",
  layers: {
    background: { src: null, position: "22% 72%" },
    midground: { src: null },
    foreground: { src: null },
  },
  fallbackBackgrounds: [
    { src: "/reading-bg.webp", position: "22% 72%" },
    { src: "/reading-bg.png", position: "22% 72%" },
  ],
};
