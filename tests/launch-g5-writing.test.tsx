// G5 (launch fixes): Writing screens trace the right shapes, and "Watch me"
// runs the whole animation on the first press, every time.
import { act, create } from "react-test-renderer";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getWritingItems } from "../src/modules/writing";
import { sampleCharacterStrokes, sampleStrokePath, type Point } from "../src/modules/writing/strokeSampling";
import {
  SHOW_ME_DURATION_MS,
  WritingCanvas,
  type WritingCanvasHandle,
} from "../src/modules/writing/components/WritingCanvas";

const item = (label: string, kind: "letter" | "number") =>
  getWritingItems().find((i) => i.label === label && i.kind === kind)!;
const start = (label: string, kind: "letter" | "number") => sampleCharacterStrokes(item(label, kind))[0][0];
const bounds = (points: Point[]) => ({
  w: Math.max(...points.map((p) => p.x)) - Math.min(...points.map((p) => p.x)),
  h: Math.max(...points.map((p) => p.y)) - Math.min(...points.map((p) => p.y)),
});
/** Shoelace sum in screen coordinates (y down): negative = counter-clockwise
 *  on screen (the pen goes left first from the top). */
const turning = (points: Point[]) =>
  points.reduce((sum, p, i) => {
    const q = points[(i + 1) % points.length];
    return sum + (p.x * q.y - q.x * p.y);
  }, 0);
const OLD_O = "M50,10 Q90,10 90,50 Q90,90 50,90 Q10,90 10,50 Q10,10 50,10";

describe("G5 N, 9 and 0", () => {
  it("N: two strokes; the first pulled down from the top-left", () => {
    const strokes = sampleCharacterStrokes(item("N", "letter"));
    expect(strokes).toHaveLength(2);
    expect(start("N", "letter")).toEqual({ x: 20, y: 10 });
    expect(strokes[0].at(-1)).toEqual({ x: 20, y: 90 }); // down, not up
    expect(strokes[1][0]).toEqual({ x: 20, y: 10 }); // the slant starts at the top again
    expect(strokes[1].at(-1)).toEqual({ x: 80, y: 10 }); // and ends pushing up the right side
  });

  it("9: one stroke from the top right; the stem comes straight down the right side", () => {
    const [stroke] = sampleCharacterStrokes(item("9", "number"));
    expect(sampleCharacterStrokes(item("9", "number"))).toHaveLength(1);
    expect(start("9", "number")).toEqual({ x: 76, y: 24 });
    const stem = stroke.filter((p) => p.y > 55);
    expect(stem.length).toBeGreaterThan(5);
    for (const p of stem) expect(p.x).toBeCloseTo(76, 5); // vertical, on the right
    expect(stroke.at(-1)).toEqual({ x: 76, y: 90 });
  });

  it("0: its own narrower oval, labelled 0; not the letter O's path", () => {
    const zero = item("0", "number");
    const o = item("O", "letter");
    expect(zero.label).toBe("0");
    expect(zero.kind).toBe("number");
    expect(zero.strokes).toHaveLength(1);
    expect(start("0", "number")).toEqual({ x: 50, y: 10 });
    expect(zero.strokes[0].path).not.toBe(o.strokes[0].path);
    const z = bounds(sampleCharacterStrokes(zero)[0]);
    const ob = bounds(sampleCharacterStrokes(o)[0]);
    expect(z.h).toBeCloseTo(ob.h, 0); // same height
    expect(z.w).toBeLessThan(ob.w * 0.75); // clearly narrower
  });
});

describe("G5 school print conventions across every letter and digit", () => {
  it("every character's first stroke starts in the top quarter", () => {
    for (const it of getWritingItems().filter((i) => i.kind !== "word")) {
      const first = sampleCharacterStrokes(it)[0][0];
      expect(first.y, `${it.kind} ${it.label}`).toBeLessThanOrEqual(25);
    }
  });

  it("O, Q's circle and 0 go counter-clockwise (the old O went clockwise)", () => {
    const ccw = (path: string) => turning(sampleStrokePath(path)) < 0;
    expect(ccw(OLD_O)).toBe(false);
    expect(ccw(item("O", "letter").strokes[0].path)).toBe(true);
    expect(ccw(item("Q", "letter").strokes[0].path)).toBe(true);
    expect(ccw(item("0", "number").strokes[0].path)).toBe(true);
  });

  it("A, M and Y: no stroke starts at the bottom or is drawn upward first", () => {
    for (const label of ["A", "M", "Y"]) {
      for (const stroke of sampleCharacterStrokes(item(label, "letter"))) {
        expect(stroke[1].y, label).toBeGreaterThanOrEqual(stroke[0].y); // first move: down or across
      }
    }
  });
});

// ---------------------------------------------------------------- Watch me
interface Frame {
  lineTo: number;
}
let frames: Frame[] = [];
let rafQueue: Array<(t: number) => void> = [];
let clock = 1000;

function fakeCanvas() {
  const ctx: Record<string, unknown> = {
    clearRect: () => frames.push({ lineTo: 0 }),
    beginPath() {},
    arc() {},
    fill() {},
    moveTo() {},
    lineTo: () => {
      frames[frames.length - 1].lineTo++;
    },
    stroke() {},
  };
  return {
    width: 480,
    height: 480,
    getContext: () => ctx,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 480, height: 480 }),
  };
}

beforeEach(() => {
  frames = [];
  rafQueue = [];
  clock = 1000;
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as any).window = { setTimeout, clearTimeout };
  vi.stubGlobal("requestAnimationFrame", (cb: (t: number) => void) => {
    rafQueue.push(cb);
    return rafQueue.length;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.spyOn(performance, "now").mockImplementation(() => clock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Runs animation frames 16 ms apart. The FIRST frame's timestamp is earlier
 *  than the click (as browsers do: it is the frame's start time). */
function runFrames() {
  let t = clock - 12;
  let n = 0;
  while (rafQueue.length && n++ < 1000) {
    const cb = rafQueue.shift()!;
    cb(t);
    t += 16;
  }
  return n;
}

describe("G5 Watch me runs the full animation on the first press, and again", () => {
  it.each(["N", "A", "O"])("letter %s", (label) => {
    const target = item(label, "letter");
    const strokes = sampleCharacterStrokes(target);
    const ref = createRef<WritingCanvasHandle>();
    act(() => {
      create(<WritingCanvas ref={ref} item={target} disabled={false} onAttempt={() => {}} />, {
        createNodeMock: () => fakeCanvas(),
      });
    });
    for (let press = 1; press <= 2; press++) {
      frames = [];
      expect(() => ref.current!.playShowMe()).not.toThrow();
      const n = runFrames();
      // It ran for the whole duration (not stopped on the first frame).
      expect(n, `press ${press}`).toBeGreaterThanOrEqual(Math.floor(SHOW_ME_DURATION_MS / 16));
      // Every stroke was drawn in full at some point, the last one at the end.
      const maxTrail = Math.max(...frames.map((f) => f.lineTo));
      expect(maxTrail).toBe(Math.max(...strokes.map((s) => s.length - 1)));
      const animated = frames.filter((f) => f.lineTo > 0);
      expect(animated.at(-1)!.lineTo, `press ${press}`).toBe(strokes.at(-1)!.length - 1);
      expect(frames.at(-1)!.lineTo).toBe(0); // the guide is left clean afterwards
      expect(rafQueue).toHaveLength(0);
    }
  });
});
