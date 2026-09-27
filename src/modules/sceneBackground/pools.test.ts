// Guards the pools against the two problems found when the candidates were
// first supplied: the same image placed in two screens' folders (a Reading
// background showing on Math), and oversized source files.

import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BACKGROUND_POOLS, type SceneScreen } from "./pools";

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
