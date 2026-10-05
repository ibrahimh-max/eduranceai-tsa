// The approved background images for each learner screen. Explicit lists
// (rather than probing public/ at runtime) so an unlisted file can never be
// shown, and so a screen can only ever pick from its own folder — a Reading
// background never appears on Writing or Math. pools.test.ts enforces that
// the pools stay disjoint and that every listed file exists and is in budget.
//
// Every file is the founder-supplied art from public/scenes/candidates/,
// converted to WebP at quality 80 / effort 6 (the exact settings that
// reproduce the existing reading-bg.webp) at native 1408×768 or 1376×768,
// never upscaled. File stems keep the candidate's original name so any image
// can be traced back to its source.
//
// None of these is high resolution. The art is ~1.1 MP, so on a Retina
// laptop, a tablet or a phone the browser enlarges it 2–3.3×. When real
// high-resolution art arrives, build its renditions with
// scripts/build-scene-backgrounds.ts and switch that image's entry to
// `{ stem, hd: true }`; the scene then serves AVIF/WebP at the right size per
// device and keeps the original WebP as the universal fallback.
//
// To drop an image, delete its line. To add one, convert it the same way,
// put it under public/scenes/<screen>/ and list it here.

import type { ResponsiveSource } from "@/modules/learnerScene/types";
import { MIME, RENDITION_FORMATS, RENDITIONS, renditionPath } from "./renditions";
import type { BackgroundOption } from "./selectBackground";

export type SceneScreen = "reading" | "writing" | "math";

/** The images are storybook landscapes and interiors composed around their
 *  centre, so the centre is the right focal point for `object-fit: cover`
 *  on narrow portrait screens (verified at 390×844 and 768×1024). */
const CENTER = "50% 50%";

/** A pool entry: a bare stem for art that only exists at its original
 *  ~1408×768, or an object once that image's high-resolution renditions have
 *  been built (scripts/build-scene-backgrounds.ts writes them next to it).
 *  `hd: true` is only ever set for files that exist — pools.test.ts checks
 *  every rendition is on disk and within budget. */
type PoolEntry = string | { stem: string; hd?: boolean; portraitPosition?: string };

const pool = (screen: SceneScreen, entries: readonly PoolEntry[]): readonly BackgroundOption[] =>
  entries.map((entry) => {
    const {
      stem,
      hd = false,
      portraitPosition,
    } = typeof entry === "string" ? { stem: entry } : entry;
    return {
      src: `/scenes/${screen}/${stem}.webp`,
      position: CENTER,
      ...(portraitPosition ? { portraitPosition } : {}),
      ...(hd ? { sources: hdSources(screen, stem) } : {}),
    };
  });

/** The <picture> sources of one image's high-resolution renditions. */
export function hdSources(screen: SceneScreen, stem: string): ResponsiveSource[] {
  return RENDITIONS.flatMap((rendition) =>
    RENDITION_FORMATS.map((format) => ({
      src: renditionPath(screen, stem, rendition, format),
      width: rendition.width,
      type: MIME[format],
      orientation: rendition.orientation,
    })),
  );
}

export const BACKGROUND_POOLS: Readonly<Record<SceneScreen, readonly BackgroundOption[]>> = {
  reading: pool("reading", [
    "1790335573389",
    "1790336051772",
    "1790336227685",
    "1790336639416",
    "1790336824739",
    "1790336868682",
    "1790433312927",
    "1790433509668",
    "1790434038984",
  ]),
  writing: pool("writing", [
    "1790424594236",
    "1790424654192",
    "1790424725391",
    "1790424833079",
    "1790424977441",
    "1790425137415",
    "1790425212962",
    "1790425288578",
    "1790425439113",
    "1790425507903",
  ]),
  math: pool("math", [
    "1790335647240",
    "1790335769067",
    "1790335839560",
    "1790336142996",
    "1790336312311",
    "1790336717300",
    "1790336768673",
    "1790433820426",
    "1790433882613",
  ]),
};
