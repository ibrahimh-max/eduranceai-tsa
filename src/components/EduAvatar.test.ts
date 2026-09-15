// Guards the mascot registry against the drift that silently broke Edu across
// every screen: the registry named "edu-happy.png" while the shipped artwork
// is "edu-happy.png.jpg", so every <EduAvatar /> fell through to a fallback
// that was missing too. A runtime onError cannot catch that — only this can.

import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EDU_ARTWORK } from "./EduAvatar";

const PUBLIC_EDU = join(process.cwd(), "public", "edu");

describe("Edu artwork registry", () => {
  it.each(Object.entries(EDU_ARTWORK.registry))("ships a file for the %s pose", (_pose, file) => {
    expect(existsSync(join(PUBLIC_EDU, file))).toBe(true);
  });

  it("ships the fallback image", () => {
    expect(existsSync(join(PUBLIC_EDU, EDU_ARTWORK.fallback))).toBe(true);
  });

  it("never maps a pose to the sad artwork", () => {
    // Edu is never sad in this app — a wrong answer maps to "confused".
    for (const file of Object.values(EDU_ARTWORK.registry)) {
      expect(file).not.toMatch(/sad/i);
    }
    expect(EDU_ARTWORK.fallback).not.toMatch(/sad/i);
  });
});
