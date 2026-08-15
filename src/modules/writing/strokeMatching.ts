// Writing Practice — trace matching. Pure functions, no UI, no timers, no
// network — mirrors modules/reading/matching.ts's role in that module.
//
// These two thresholds and the band tolerance are a starting guess, not
// measured data — see modules/writing/attemptLog.ts, which logs every
// failed attempt's actual scores so real tablet/mouse attempts can inform
// whether 80/70/12 is too strict, too loose, or fine.

import type { Point } from "./strokeSampling";

/** How close (in 0–100 units) a point must be to count as "on" the other
 *  shape. Generous on purpose — a child's motor control is imprecise. */
export const MATCH_BAND_TOLERANCE = 12;
/** % of the child's traced points that must fall within the band of the
 *  guide for the trace to count as "staying broadly within" it. */
export const MATCH_CONTAINMENT_THRESHOLD = 80;
/** % of the guide's points that must have a nearby traced point, so a
 *  short scribble near the shape doesn't pass as "covering most of it". */
export const MATCH_COVERAGE_THRESHOLD = 70;

/** A single pointerdown→pointerup stroke shorter than this many points,
 *  OR (separately) shorter than this drawn length, is discarded as noise
 *  — an accidental tap or a palm resting on a tablet — rather than spent
 *  as one of the two tries. Checking length as well as point count matters:
 *  a resting palm can fire many pointermove events while barely moving,
 *  which a points-only check would miss. */
export const MIN_STROKE_POINTS = 4;
export const MIN_STROKE_LENGTH = 3;

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function minDistanceToStrokes(p: Point, strokes: Point[][]): number {
  let min = Infinity;
  for (const stroke of strokes) {
    if (stroke.length === 1) {
      min = Math.min(min, Math.hypot(p.x - stroke[0].x, p.y - stroke[0].y));
      continue;
    }
    for (let i = 0; i < stroke.length - 1; i++) {
      const d = distanceToSegment(p, stroke[i], stroke[i + 1]);
      if (d < min) min = d;
    }
  }
  return min;
}

function minDistanceToPoints(p: Point, points: Point[]): number {
  let min = Infinity;
  for (const q of points) {
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d < min) min = d;
  }
  return min;
}

export interface StrokeMatchResult {
  passed: boolean;
  containmentScore: number;
  coverageScore: number;
}

/**
 * Order-independent by design: both checks are nearest-neighbor distance
 * checks against the whole accumulated shape (per-stroke segment
 * boundaries respected on the guide side, so two disconnected strokes
 * never get a phantom segment drawn between them) — never a
 * sequence-aligned comparison. A child who draws "A"'s crossbar before
 * its diagonals scores identically to one who draws it last, as long as
 * the resulting shape is right. Stroke order is what "Show me" teaches;
 * it is never graded here.
 */
export function matchTrace(guideStrokes: Point[][], traceStrokes: Point[][]): StrokeMatchResult {
  const tracePoints = traceStrokes.flat();
  const guidePoints = guideStrokes.flat();

  if (tracePoints.length === 0 || guidePoints.length === 0) {
    return { passed: false, containmentScore: 0, coverageScore: 0 };
  }

  const withinBand = tracePoints.filter(
    (p) => minDistanceToStrokes(p, guideStrokes) <= MATCH_BAND_TOLERANCE,
  ).length;
  const containmentScore = Math.round((withinBand / tracePoints.length) * 100);

  const covered = guidePoints.filter(
    (p) => minDistanceToPoints(p, tracePoints) <= MATCH_BAND_TOLERANCE,
  ).length;
  const coverageScore = Math.round((covered / guidePoints.length) * 100);

  const passed =
    containmentScore >= MATCH_CONTAINMENT_THRESHOLD && coverageScore >= MATCH_COVERAGE_THRESHOLD;

  return { passed, containmentScore, coverageScore };
}

/** True for an accidental tap or a resting palm — a stroke this short (by
 *  either measure) is discarded silently and never counted as one of the
 *  child's two tries. */
export function isNoiseStroke(points: Point[]): boolean {
  if (points.length < MIN_STROKE_POINTS) return true;
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return length < MIN_STROKE_LENGTH;
}
