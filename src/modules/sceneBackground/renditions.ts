// The responsive renditions every high-resolution learner background ships as.
// One table, read by both the app (pools.ts builds each image's <picture>
// sources from it) and the asset build script
// (scripts/build-scene-backgrounds.ts), so the files the script writes are
// exactly the files the scene asks for. Dependency-free on purpose: Node runs
// the script straight from TypeScript.
//
// Landscape art is one 16:9 composition at two sizes; phones get their own
// 9:16 composition rather than a 25%-wide crop of the landscape art. Each size
// is written as AVIF and WebP, and the browser downloads exactly one file.

export type RenditionOrientation = "landscape" | "portrait";
export type RenditionFormat = "avif" | "webp";

export interface Rendition {
  /** File-name suffix after the stem, e.g. `-2560`. */
  suffix: string;
  orientation: RenditionOrientation;
  width: number;
  height: number;
  /** Ceiling on the encoded file, per format, in KB. */
  budgetKb: Record<RenditionFormat, number>;
}

export const RENDITIONS: readonly Rendition[] = [
  {
    suffix: "-2560",
    orientation: "landscape",
    width: 2560,
    height: 1440,
    budgetKb: { avif: 350, webp: 450 },
  },
  {
    suffix: "-1600",
    orientation: "landscape",
    width: 1600,
    height: 900,
    budgetKb: { avif: 200, webp: 260 },
  },
  {
    suffix: "-portrait-1080",
    orientation: "portrait",
    width: 1080,
    height: 1920,
    budgetKb: { avif: 220, webp: 280 },
  },
];

/** AVIF first: the browser takes the first `<source>` whose type it supports. */
export const RENDITION_FORMATS: readonly RenditionFormat[] = ["avif", "webp"];

export const MIME: Record<RenditionFormat, `image/${RenditionFormat}`> = {
  avif: "image/avif",
  webp: "image/webp",
};

/** Public path of one rendition of `stem` on `screen`. */
export function renditionPath(
  screen: string,
  stem: string,
  rendition: Rendition,
  format: RenditionFormat,
): string {
  return `/scenes/${screen}/${stem}${rendition.suffix}.${format}`;
}
