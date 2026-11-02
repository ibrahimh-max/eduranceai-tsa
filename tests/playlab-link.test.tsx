// "The learning lab" in the navigation bar opens the Play Lab app (a separate
// deployment) instead of scrolling to a section of the landing page. Only that
// nav entry changed: the hero links still scroll down the page as they did.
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

  it("is the navigation bar's entry, desktop and mobile menu, from the one constant", () => {
    expect(nav).toContain('import { PLAYLAB_URL } from "@/lib/playlab"');
    expect(nav.match(/href=\{PLAYLAB_URL\}/g)).toHaveLength(2);
    expect(nav.match(/The learning lab/g)).toHaveLength(2);
    // No hard-coded copy of the URL.
    expect(nav).not.toContain("playlab.edurance.in");
    // And the nav no longer scrolls to the section.
    expect(nav).not.toContain('href="#how-it-works"');
  });

  it("opens in the same tab, keeping the sound and the look it had", () => {
    expect(nav).not.toContain('target="_blank"');
    expect(nav.match(/href=\{PLAYLAB_URL\} data-edu-sound="action"/g)).toHaveLength(2);
  });

  it("leaves the hero alone: it still scrolls to the section on this page", () => {
    expect(hero).not.toContain("PLAYLAB_URL");
    expect(hero).toContain('<a href="#how-it-works" data-edu-sound="action" className="lab-text-link">');
    expect(hero).toContain('<a href="#how-it-works" aria-label="Explore the learning lab" className="lab-down">');
    expect(sections).toContain('<section id="how-it-works"');
  });
});
