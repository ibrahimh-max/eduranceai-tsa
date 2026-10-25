// The tracing surface. Owns pointer capture (touch + mouse via the
// Pointer Events API, so both work through one code path), the dotted
// guide render, the live trace, the "Show me" stroke-order animation, and
// turning a settled trace into a StrokeMatchResult. Everything about
// *what to do* with that result (attempt counting, banners, advancing) is
// the route's job — this component only reports raw attempts upward,
// same separation modules/reading kept between matching.ts and the route.

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { WritingItem } from "../types";
import { sampleCharacterStrokes, type Point } from "../strokeSampling";
import { matchTrace, isNoiseStroke, type StrokeMatchResult } from "../strokeMatching";

export interface WritingCanvasHandle {
  /** Wipes the child's trace (not the guide) — used by the Clear button,
   *  and by the route when it wants a fresh surface for a retry. */
  clear: () => void;
  /** Plays the correct stroke order once, one stroke at a time. */
  playShowMe: () => void;
}

export interface WritingCanvasAttempt extends StrokeMatchResult {
  startedAt: string;
  completedAt: string;
  responseTimeMs: number;
  strokeCount: number;
}

export const SHOW_ME_DURATION_MS = 2200;
const SETTLE_DELAY_MS = 1200;
const CANVAS_BUFFER = 480; // internal pixel buffer — CSS sizing is separate, see the className below

// Canvas fillStyle/strokeStyle can't resolve CSS custom properties, so
// these mirror src/styles.css's --mint / --forest tokens directly.
const TRACE_COLOR = "#2dd4a8";
const SHOW_ME_COLOR = "#2dd4a8";
const GUIDE_COLOR = "27, 67, 50";

export const WritingCanvas = forwardRef<
  WritingCanvasHandle,
  {
    item: WritingItem;
    disabled: boolean;
    onAttempt: (result: WritingCanvasAttempt) => void;
    /** Presentation-only signal; scoring and attempt ownership stay above. */
    onTraceStart?: () => void;
  }
>(function WritingCanvas({ item, disabled, onAttempt, onTraceStart }, ref) {
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const guideStrokesRef = useRef<Point[][]>([]);
  const traceStrokesRef = useRef<Point[][]>([]);
  const currentStrokeRef = useRef<Point[]>([]);
  const drawingRef = useRef(false);
  const attemptStartedAtRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const animRafRef = useRef<number | null>(null);
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;
  const onAttemptRef = useRef(onAttempt);
  onAttemptRef.current = onAttempt;

  function redraw(animatedTrail?: Point[]) {
    const canvas = canvasElRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const scale = canvas.width / 100;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Dotted guide — always visible underneath everything else.
    ctx.fillStyle = `rgba(${GUIDE_COLOR}, ${0.28 * (item.guideOpacity ?? 1)})`;
    for (const stroke of guideStrokesRef.current) {
      for (let i = 0; i < stroke.length; i += 3) {
        const p = stroke[i];
        ctx.beginPath();
        ctx.arc(p.x * scale, p.y * scale, Math.max(1.5, scale * 0.9), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (item.showStartHint) {
      const start = guideStrokesRef.current[0]?.[0];
      const next = guideStrokesRef.current[0]?.[4];
      if (start) {
        ctx.fillStyle = SHOW_ME_COLOR;
        ctx.beginPath();
        ctx.arc(start.x * scale, start.y * scale, Math.max(5, scale * 1.6), 0, Math.PI * 2);
        ctx.fill();
        if (next) {
          ctx.strokeStyle = SHOW_ME_COLOR;
          ctx.lineWidth = Math.max(2, scale);
          ctx.beginPath();
          ctx.moveTo(start.x * scale, start.y * scale);
          ctx.lineTo(next.x * scale, next.y * scale);
          ctx.stroke();
        }
      }
    }

    // The child's own trace, drawn live.
    ctx.strokeStyle = TRACE_COLOR;
    ctx.lineWidth = Math.max(4, scale * 3.2);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const stroke of [...traceStrokesRef.current, currentStrokeRef.current]) {
      if (stroke.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(stroke[0].x * scale, stroke[0].y * scale);
      for (let i = 1; i < stroke.length; i++) ctx.lineTo(stroke[i].x * scale, stroke[i].y * scale);
      ctx.stroke();
    }

    // "Show me" demo trail, only while animating.
    if (animatedTrail && animatedTrail.length > 1) {
      ctx.strokeStyle = SHOW_ME_COLOR;
      ctx.lineWidth = Math.max(4, scale * 3.2);
      ctx.beginPath();
      ctx.moveTo(animatedTrail[0].x * scale, animatedTrail[0].y * scale);
      for (let i = 1; i < animatedTrail.length; i++) {
        ctx.lineTo(animatedTrail[i].x * scale, animatedTrail[i].y * scale);
      }
      ctx.stroke();
      const tip = animatedTrail[animatedTrail.length - 1];
      ctx.fillStyle = SHOW_ME_COLOR;
      ctx.beginPath();
      ctx.arc(tip.x * scale, tip.y * scale, Math.max(5, scale * 1.6), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Recompute the guide whenever the item changes, and reset the trace —
  // starting a new character always starts from a clean surface.
  useEffect(() => {
    guideStrokesRef.current = sampleCharacterStrokes(item);
    traceStrokesRef.current = [];
    currentStrokeRef.current = [];
    attemptStartedAtRef.current = null;
    if (settleTimerRef.current) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    if (animRafRef.current) {
      cancelAnimationFrame(animRafRef.current);
      animRafRef.current = null;
    }
    redraw();
  }, [item]);

  function toUnitSpace(clientX: number, clientY: number): Point {
    const canvas = canvasElRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 100,
      y: ((clientY - rect.top) / rect.height) * 100,
    };
  }

  /** Fires ~SETTLE_DELAY_MS after the child's pen last went up. If they're
   *  mid-stroke again by the time it fires (still touching, or a fresh
   *  stroke started), it politely re-arms instead of grading mid-draw or
   *  grading nothing — this is also what makes an accidental palm tap
   *  harmless: a noise stroke never re-arms or cancels this timer itself
   *  (see endStroke below), so a pending grade of the real strokes before
   *  it always eventually runs, just possibly a little later. */
  function armSettleTimer() {
    if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = window.setTimeout(checkSettle, SETTLE_DELAY_MS);
  }

  function checkSettle() {
    settleTimerRef.current = null;
    if (drawingRef.current) {
      armSettleTimer(); // still touching — wait and check again
      return;
    }
    if (traceStrokesRef.current.length === 0) return; // nothing real was drawn
    const result = matchTrace(guideStrokesRef.current, traceStrokesRef.current);
    const completedAtMs = Date.now();
    const startedAtMs = attemptStartedAtRef.current ?? completedAtMs;
    const strokeCount = traceStrokesRef.current.length;
    // The attempt is over either way — clear for whatever comes next
    // (a retry on the same item, or the next item). The route decides
    // what happens from here.
    traceStrokesRef.current = [];
    currentStrokeRef.current = [];
    attemptStartedAtRef.current = null;
    redraw();
    onAttemptRef.current({
      ...result,
      startedAt: new Date(startedAtMs).toISOString(),
      completedAt: new Date(completedAtMs).toISOString(),
      responseTimeMs: Math.max(0, completedAtMs - startedAtMs),
      strokeCount,
    });
  }

  function endStroke() {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const stroke = currentStrokeRef.current;
    currentStrokeRef.current = [];
    if (isNoiseStroke(stroke)) {
      redraw();
      return; // accidental tap / palm rest — discarded, no effect on any pending timer
    }
    traceStrokesRef.current.push(stroke);
    redraw();
    armSettleTimer();
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (disabledRef.current) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Some pointer sources/environments can't grant capture — drawing
      // should still work without it, just without the "keeps tracking
      // even if the finger slides off the canvas edge" guarantee.
    }
    if (attemptStartedAtRef.current === null) attemptStartedAtRef.current = Date.now();
    drawingRef.current = true;
    currentStrokeRef.current = [toUnitSpace(e.clientX, e.clientY)];
    onTraceStart?.();
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current || disabledRef.current) return;
    e.preventDefault();
    currentStrokeRef.current.push(toUnitSpace(e.clientX, e.clientY));
    redraw();
  }

  useImperativeHandle(ref, () => ({
    clear() {
      if (settleTimerRef.current) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      if (animRafRef.current) {
        cancelAnimationFrame(animRafRef.current);
        animRafRef.current = null;
      }
      traceStrokesRef.current = [];
      currentStrokeRef.current = [];
      attemptStartedAtRef.current = null;
      drawingRef.current = false;
      redraw();
    },
    playShowMe() {
      if (animRafRef.current) cancelAnimationFrame(animRafRef.current);
      const strokes = guideStrokesRef.current;
      const flat: Array<{ point: Point; strokeIndex: number }> = [];
      strokes.forEach((s, si) => s.forEach((p) => flat.push({ point: p, strokeIndex: si })));
      if (flat.length === 0) return;

      // The clock starts at the FIRST frame: a frame's timestamp can be
      // earlier than performance.now() read at the click, which made the
      // first frame's index negative and threw, so the first "Watch me"
      // never ran (G5).
      let start: number | null = null;
      const perPoint = SHOW_ME_DURATION_MS / flat.length;
      const step = (now: number) => {
        start ??= now;
        const elapsed = Math.max(0, now - start);
        const idx = Math.min(flat.length - 1, Math.floor(elapsed / perPoint));
        const activeStroke = flat[idx].strokeIndex;
        // Only draw points from the CURRENT stroke — makes strokes appear
        // one at a time rather than as one connected scribble, so the
        // teaching order is actually visible.
        const trail = flat
          .filter((f, i) => i <= idx && f.strokeIndex === activeStroke)
          .map((f) => f.point);
        redraw(trail);
        if (elapsed < SHOW_ME_DURATION_MS) {
          animRafRef.current = requestAnimationFrame(step);
        } else {
          animRafRef.current = null;
          redraw();
        }
      };
      animRafRef.current = requestAnimationFrame(step);
    },
  }));

  useEffect(
    () => () => {
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
      if (animRafRef.current) cancelAnimationFrame(animRafRef.current);
    },
    [],
  );

  return (
    <canvas
      ref={canvasElRef}
      width={CANVAS_BUFFER}
      height={CANVAS_BUFFER}
      className="writing-canvas touch-none"
      style={{ touchAction: "none" }}
      aria-label={`Trace ${item.kind} ${item.label}`}
      aria-disabled={disabled || undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endStroke}
      onPointerCancel={endStroke}
    />
  );
});
