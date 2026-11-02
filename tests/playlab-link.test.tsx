// "The learning lab" opens the Play Lab app (a separate deployment) instead of
// scrolling to a section of the landing page.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PLAYLAB_URL } from "../src/lib/playlab";

const nav = readFileSync("src/components/landing/LandingNav.tsx", "utf8");
const hero = readFileSync("src/components/landing/SplineHero.tsx", "utf8");
const sections = readFileSync("src/components/landing/LearningSections.tsx", "utf8");

describe("the learning lab link", () => {
  it("defaults to the live Play Lab, overridable per build", () => {
    expect(PLAYLAB_URL).toBe("https://playlab.edurance.in");
    const source = readFileSync("src/lib/playlab.ts", "utf8");
    expect(source).toContain("VITE_PLAYLAB_URL");
    expect(source).toContain('"https://playlab.edurance.in"');
  });

  it("is used by every learning-lab control, from the one constant", () => {
    for (const [name, source] of [
      ["LandingNav", nav],
      ["SplineHero", hero],
    ] as const) {
      expect(source, name).toContain('import { PLAYLAB_URL } from "@/lib/playlab"');
      expect(source.match(/href=\{PLAYLAB_URL\}/g)?.length, name).toBe(2);
      // No hard-coded copy of the URL anywhere.
      expect(source, name).not.toContain("playlab.edurance.in");
    }
  });

  it("no landing control scrolls to the old section any more", () => {
    for (const source of [nav, hero, sections]) expect(source).not.toContain('href="#how-it-works"');
  });

  it("opens in the same tab, and keeps the sound and the classes it had", () => {
    expect(nav).not.toContain('target="_blank"');
    expect(hero).not.toContain('target="_blank"');
    expect(nav).toMatch(/href=\{PLAYLAB_URL\} data-edu-sound="action"/);
    expect(hero).toMatch(/href=\{PLAYLAB_URL\} data-edu-sound="action" className="lab-text-link"/);
    expect(hero).toMatch(/href=\{PLAYLAB_URL\} aria-label="Explore the learning lab" className="lab-down"/);
  });

  it("the old section is still there, just no longer linked", () => {
    expect(sections).toContain('<section id="how-it-works"');
  });
});
