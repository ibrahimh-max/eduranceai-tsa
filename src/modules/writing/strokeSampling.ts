// Restricted SVG path parser + sampler — turns a WritingStroke's `path`
// string (M/L/Q/C only, absolute coordinates, 0–100 viewBox) into a dense
// array of points. This is the one place that data format gets resolved;
// everything downstream (the dotted guide, the "Show me" animation, the
// tolerance match) works on plain point arrays and knows nothing about
// SVG path syntax.
//
// Deliberately hand-rolled rather than an external SVG-path library — the
// supported command set is tiny (4 letters, no arcs, no relative
// commands), so a full parser would be solving a much bigger problem than
// this app actually has.

import type { WritingItem } from "./types";

export interface Point {
  x: number;
  y: number;
}

const SAMPLES_PER_LINE = 12;
const SAMPLES_PER_CURVE = 24;

function parseNumbers(str: string): number[] {
  return (str.match(/-?\d*\.?\d+/g) ?? []).map(Number);
}

function tokenize(d: string): Array<{ cmd: string; args: number[] }> {
  const tokens: Array<{ cmd: string; args: number[] }> = [];
  const regex = /([MLQC])([^MLQC]*)/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(d))) {
    tokens.push({ cmd: m[1], args: parseNumbers(m[2]) });
  }
  return tokens;
}

/** Parses one stroke's path string into a dense, ordered point array. */
export function sampleStrokePath(d: string): Point[] {
  const tokens = tokenize(d);
  const points: Point[] = [];
  let cur: Point = { x: 0, y: 0 };

  for (const { cmd, args } of tokens) {
    if (cmd === "M") {
      cur = { x: args[0], y: args[1] };
      points.push(cur);
    } else if (cmd === "L") {
      const end = { x: args[0], y: args[1] };
      for (let i = 1; i <= SAMPLES_PER_LINE; i++) {
        const t = i / SAMPLES_PER_LINE;
        points.push({ x: cur.x + (end.x - cur.x) * t, y: cur.y + (end.y - cur.y) * t });
      }
      cur = end;
    } else if (cmd === "Q") {
      const [cx, cy, x, y] = args;
      for (let i = 1; i <= SAMPLES_PER_CURVE; i++) {
        const t = i / SAMPLES_PER_CURVE;
        const mt = 1 - t;
        points.push({
          x: mt * mt * cur.x + 2 * mt * t * cx + t * t * x,
          y: mt * mt * cur.y + 2 * mt * t * cy + t * t * y,
        });
      }
      cur = { x, y };
    } else if (cmd === "C") {
      const [x1, y1, x2, y2, x, y] = args;
      for (let i = 1; i <= SAMPLES_PER_CURVE; i++) {
        const t = i / SAMPLES_PER_CURVE;
        const mt = 1 - t;
        points.push({
          x: mt * mt * mt * cur.x + 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t * x,
          y: mt * mt * mt * cur.y + 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t * y,
        });
      }
      cur = { x, y };
    }
  }
  return points;
}

/** One dense point array per stroke, in the item's authored (teaching)
 *  order — callers that don't care about order (the matcher) can flatten
 *  it; callers that do (the "Show me" animation) can walk it as-is. */
export function sampleCharacterStrokes(item: WritingItem): Point[][] {
  return item.strokes.map((s) => sampleStrokePath(s.path));
}
