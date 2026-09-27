import { describe, expect, it } from "vitest";
import { BACKGROUND_POOLS, type SceneScreen } from "./pools";
import { dayKey, hash32, selectBackground, type BackgroundOption } from "./selectBackground";

const SCREENS: SceneScreen[] = ["reading", "writing", "math"];
const child = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const pick = (screen: SceneScreen, childId: string, day: string) =>
  selectBackground(screen, { childId, day }, BACKGROUND_POOLS);

describe("selectBackground", () => {
  it("is deterministic: the same child on the same day always gets the same image", () => {
    for (const screen of SCREENS) {
      const first = pick(screen, child(1), "2026-09-27");
      for (let i = 0; i < 50; i++) expect(pick(screen, child(1), "2026-09-27")).toBe(first);
    }
  });

  it("only ever picks from the screen's own pool", () => {
    for (const screen of SCREENS) {
      for (let n = 0; n < 300; n++) {
        const chosen = pick(screen, child(n), "2026-09-27");
        expect(BACKGROUND_POOLS[screen]).toContain(chosen);
        expect(chosen?.src.startsWith(`/scenes/${screen}/`)).toBe(true);
      }
    }
  });

  it("can reach every image in every pool", () => {
    for (const screen of SCREENS) {
      const seen = new Set<string>();
      for (let n = 0; n < 2000; n++) seen.add(pick(screen, child(n), "2026-09-27")!.src);
      expect(seen.size).toBe(BACKGROUND_POOLS[screen].length);
    }
  });

  it("spreads children across the pool rather than clustering on a few images", () => {
    for (const screen of SCREENS) {
      const counts = new Map<string, number>();
      const children = 9000;
      for (let n = 0; n < children; n++) {
        const src = pick(screen, child(n), "2026-09-27")!.src;
        counts.set(src, (counts.get(src) ?? 0) + 1);
      }
      const expected = children / BACKGROUND_POOLS[screen].length;
      for (const count of counts.values()) {
        expect(count).toBeGreaterThan(expected * 0.8);
        expect(count).toBeLessThan(expected * 1.2);
      }
    }
  });

  it("lets two children land on the same image or different ones, uncorrelated", () => {
    let same = 0;
    const pairs = 4000;
    for (let n = 0; n < pairs; n++) {
      if (
        pick("reading", child(2 * n), "2026-09-27") ===
        pick("reading", child(2 * n + 1), "2026-09-27")
      )
        same++;
    }
    // Uncorrelated seeds match about 1/poolSize of the time — neither
    // engineered apart (≈0) nor engineered together (≈1).
    const rate = same / pairs;
    const expected = 1 / BACKGROUND_POOLS.reading.length;
    expect(rate).toBeGreaterThan(expected * 0.6);
    expect(rate).toBeLessThan(expected * 1.4);
  });

  it("re-rolls across days for the same child", () => {
    const days = Array.from({ length: 30 }, (_, i) => dayKey(new Date(2026, 8, 1 + i)));
    const seen = new Set(days.map((day) => pick("math", child(7), day)!.src));
    expect(seen.size).toBeGreaterThan(1);
  });

  it("keys the same child's screens independently", () => {
    // A child's Reading pick must not predict their Math pick: across many
    // children the index chosen per screen should differ often.
    let sameIndex = 0;
    for (let n = 0; n < 2000; n++) {
      const r = BACKGROUND_POOLS.reading.indexOf(pick("reading", child(n), "2026-09-27")!);
      const m = BACKGROUND_POOLS.math.indexOf(pick("math", child(n), "2026-09-27")!);
      if (r === m) sameIndex++;
    }
    expect(sameIndex / 2000).toBeLessThan(0.2);
  });

  it("returns null for an empty or missing pool so the scene keeps its default", () => {
    const empty = { reading: [], writing: [], math: [] } as Record<SceneScreen, BackgroundOption[]>;
    expect(selectBackground("reading", { childId: child(1), day: "2026-09-27" }, empty)).toBeNull();
    const missing = {} as Record<SceneScreen, BackgroundOption[]>;
    expect(selectBackground("math", { childId: child(1), day: "2026-09-27" }, missing)).toBeNull();
  });
});

describe("dayKey", () => {
  it("uses the learner's local calendar day, zero-padded", () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(dayKey(new Date(2026, 11, 31, 0, 0))).toBe("2026-12-31");
  });
});

describe("hash32", () => {
  it("is stable and unsigned", () => {
    expect(hash32("reading|a|2026-09-27")).toBe(hash32("reading|a|2026-09-27"));
    expect(hash32("")).toBeGreaterThanOrEqual(0);
    expect(hash32("x")).not.toBe(hash32("y"));
  });
});
