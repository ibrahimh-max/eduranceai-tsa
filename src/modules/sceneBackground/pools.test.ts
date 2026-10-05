// Guards the pools against the two problems found when the candidates were
// first supplied: the same image placed in two screens' folders (a Reading
// background showing on Math), and oversized source files.

import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BACKGROUND_POOLS, hdSources, type SceneScreen } from "./pools";
import { MIME, RENDITIONS, type RenditionFormat } from "./renditions";

const PUBLIC = join(process.cwd(), "public");
const SCREENS: SceneScreen[] = ["reading", "writing", "math"];
const all = SCREENS.flatMap((screen) => BACKGROUND_POOLS[screen].map((o) => ({ screen, ...o })));
const fileOf = (src: string) => join(PUBLIC, src);

describe("background pools", () => {
  it("gives every screen a non-empty pool", () => {
    for (const screen of SCREENS) expect(BACKGROUND_POOLS[screen].length).toBeGreaterThan(0);
  });

  it("keeps each screen's images in its own folder", () => {
    for (const { screen, src } of all) expect(src.startsWith(`/scenes/${screen}/`)).toBe(true);
  });

  it("never lists the same path in two pools", () => {
    const srcs = all.map((o) => o.src);
    expect(new Set(srcs).size).toBe(srcs.length);
  });

  it("never ships the same image content on two screens", () => {
    const owner = new Map<string, string>();
    for (const { screen, src } of all) {
      const hash = createHash("md5")
        .update(readFileSync(fileOf(src)))
        .digest("hex");
      const previous = owner.get(hash);
      expect(previous, `${src} duplicates ${previous}`).toBeUndefined();
      owner.set(hash, `${screen}:${src}`);
    }
  });

  it("points at real WebP files within the 300KB background budget", () => {
    for (const { src } of all) {
      expect(src.endsWith(".webp")).toBe(true);
      expect(existsSync(fileOf(src)), `${src} is missing`).toBe(true);
      expect(statSync(fileOf(src)).size).toBeLessThanOrEqual(300 * 1024);
    }
  });

  it("keeps the existing default as the fallback for every screen", () => {
    expect(existsSync(join(PUBLIC, "reading-bg.webp"))).toBe(true);
    expect(existsSync(join(PUBLIC, "reading-bg.png"))).toBe(true);
  });
});

describe("high-resolution renditions", () => {
  it("only declares renditions that exist on disk, match their type, and fit their budget", () => {
    for (const { src: base, sources = [] } of all) {
      for (const source of sources) {
        const format = source.src.split(".").pop() as RenditionFormat;
        expect(source.type, source.src).toBe(MIME[format]);
        expect(existsSync(fileOf(source.src)), `${source.src} is missing (from ${base})`).toBe(
          true,
        );
        const rendition = RENDITIONS.find((r) => r.width === source.width);
        expect(rendition, source.src).toBeDefined();
        expect(statSync(fileOf(source.src)).size, source.src).toBeLessThanOrEqual(
          rendition!.budgetKb[format] * 1024,
        );
      }
    }
  });

  it("builds one source per rendition and format, in both landscape sizes and phone art", () => {
    const sources = hdSources("reading", "abc");
    expect(sources).toHaveLength(RENDITIONS.length * 2);
    expect(sources.map((s) => s.src)).toEqual([
      "/scenes/reading/abc-2560.avif",
      "/scenes/reading/abc-2560.webp",
      "/scenes/reading/abc-1600.avif",
      "/scenes/reading/abc-1600.webp",
      "/scenes/reading/abc-portrait-1080.avif",
      "/scenes/reading/abc-portrait-1080.webp",
    ]);
    expect(sources.filter((s) => s.orientation === "portrait").map((s) => s.width)).toEqual([
      1080, 1080,
    ]);
  });

  it("states the renditions at the sizes the art direction calls for", () => {
    expect(RENDITIONS.map((r) => `${r.orientation} ${r.width}x${r.height}`)).toEqual([
      "landscape 2560x1440",
      "landscape 1600x900",
      "portrait 1080x1920",
    ]);
  });
});
