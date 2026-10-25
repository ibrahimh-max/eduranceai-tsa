// G2: a child is never moved on, or able to skip, without learning.
// The pure rule (lessonFlow/itemFlow) and the lesson queue (lessonQueue):
// every path that leaves an item is a success or "Skip for now" after the
// third supported try, and "Skip for now" puts the item back near the end.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  INITIAL_ITEM_FLOW,
  MAX_REQUEUES_PER_ITEM,
  SUPPORTED_TRIES,
  advanceQueue,
  canGoNext,
  canSkip,
  clearReview,
  createLessonQueue,
  currentEntry,
  dueReviews,
  isLessonDone,
  markForReview,
  reduceItemFlow,
  requeueCurrent,
  reviewMarks,
  sequentialLesson,
  supportAfterWrong,
  type ItemFlowEvent,
  type ItemFlowState,
  type TryResult,
} from "../src/modules/lessonFlow";

const RESULTS: TryResult[] = ["success", "wrong", "close", "not_heard", "too_quiet", "technical"];
const EVENTS: ItemFlowEvent[] = [
  ...RESULTS.map((result) => ({ type: "result", result }) as const),
  { type: "skip" },
  { type: "next" },
];

describe("G2 the try ladder", () => {
  it("wrong 1: hint; wrong 2: Edu demonstrates; wrong 3: we'll come back to it later", () => {
    expect(SUPPORTED_TRIES).toBe(3);
    expect([0, 1, 2, 3, 4].map(supportAfterWrong)).toEqual(["none", "hint", "demonstrate", "come_back_later", "come_back_later"]);
    let s: ItemFlowState = INITIAL_ITEM_FLOW;
    const steps = [];
    for (let i = 0; i < 3; i++) {
      const r = reduceItemFlow(s, { type: "result", result: "wrong" });
      expect(r.effect).toBe("stay");
      s = r.state;
      steps.push(s.step);
    }
    expect(steps).toEqual(["hint", "demonstrate", "come_back_later"]);
  });

  it("not heard, too quiet, close and technical problems never use up a try", () => {
    for (const result of ["close", "not_heard", "too_quiet", "technical"] as const) {
      const r = reduceItemFlow(INITIAL_ITEM_FLOW, { type: "result", result });
      expect(r).toEqual({ state: INITIAL_ITEM_FLOW, effect: "stay" });
    }
  });

  it("Skip for now only after the third supported try; Next only after a success", () => {
    let s: ItemFlowState = INITIAL_ITEM_FLOW;
    for (let i = 0; i < 2; i++) {
      s = reduceItemFlow(s, { type: "result", result: "wrong" }).state;
      expect(canSkip(s)).toBe(false);
      expect(reduceItemFlow(s, { type: "skip" }).effect).toBe("stay");
      expect(reduceItemFlow(s, { type: "next" }).effect).toBe("stay");
    }
    s = reduceItemFlow(s, { type: "result", result: "wrong" }).state;
    expect(canSkip(s)).toBe(true);
    expect(canGoNext(s)).toBe(false);
    expect(reduceItemFlow(s, { type: "next" }).effect).toBe("stay");
    expect(reduceItemFlow(s, { type: "skip" }).effect).toBe("requeue");
    const won = reduceItemFlow(s, { type: "result", result: "success" });
    expect(won.effect).toBe("advance");
    expect(canGoNext(won.state)).toBe(true);
    expect(canSkip(won.state)).toBe(false);
  });

  it("exhaustive: every sequence of up to 6 events leaves the item only by success or an allowed skip", () => {
    let paths = 0;
    const walk = (state: ItemFlowState, depth: number, history: string[]) => {
      for (const event of EVENTS) {
        const { state: next, effect } = reduceItemFlow(state, event);
        const label = event.type === "result" ? event.result : event.type;
        if (effect === "advance") {
          // Only a success (or Next after a success) moves on.
          expect(event.type === "result" ? event.result === "success" : event.type === "next" && state.succeeded, [...history, label].join(" > ")).toBe(true);
        }
        if (effect === "requeue") {
          expect(event.type, [...history, label].join(" > ")).toBe("skip");
          expect(state.wrongTries, [...history, label].join(" > ")).toBeGreaterThanOrEqual(SUPPORTED_TRIES);
          expect(state.succeeded).toBe(false);
        }
        paths++;
        if (depth > 1 && effect === "stay") walk(next, depth - 1, [...history, label]);
      }
    };
    walk(INITIAL_ITEM_FLOW, 6, []);
    expect(paths).toBeGreaterThan(10_000);
  });
});

describe("G2 the lesson queue", () => {
  const lesson = (ids: string) =>
    createLessonQueue(ids.split("").map((id) => ({ itemId: id, role: "new" as const })));

  it("moves forward only through advance (success) or requeue (skip for now)", () => {
    let q = lesson("ABCDEF");
    expect(currentEntry(q)?.itemId).toBe("A");
    q = advanceQueue(q);
    expect(currentEntry(q)?.itemId).toBe("B");
    expect(q.succeeded).toEqual(["A"]);
  });

  it("Skip for now puts the item back near the end of the same lesson, not straight away", () => {
    let q = lesson("ABCDEF");
    q = requeueCurrent(q); // A skipped
    expect(currentEntry(q)?.itemId).toBe("B");
    expect(q.entries.map((e) => e.itemId)).toEqual(["B", "C", "D", "E", "A", "F"]);
    expect(q.entries.find((e) => e.itemId === "A")?.role).toBe("requeued");
    expect(q.succeeded).toEqual([]); // skipping is never a success
  });

  it("with few items left it goes to the end; a second skip carries it to tomorrow", () => {
    let q = lesson("ABC");
    q = advanceQueue(advanceQueue(q)); // on C
    q = requeueCurrent(q); // C is last: comes back at once (the end is here)
    expect(currentEntry(q)?.itemId).toBe("C");
    expect(MAX_REQUEUES_PER_ITEM).toBe(1);
    q = requeueCurrent(q); // skipped again: not put back a second time
    expect(isLessonDone(q)).toBe(true);
    expect(q.skipped).toEqual(["C", "C"]);
  });

  it("every item of a lesson is either learned or explicitly skipped by the end", () => {
    // Random walk: success or skip at each step, many seeds.
    for (let seed = 1; seed < 200; seed++) {
      let q = lesson("ABCDEFGH");
      let r = seed;
      let guard = 0;
      while (!isLessonDone(q) && guard++ < 100) {
        r = (r * 1103515245 + 12345) % 2147483648;
        q = r % 3 === 0 ? requeueCurrent(q) : advanceQueue(q);
      }
      expect(isLessonDone(q)).toBe(true);
      const accounted = new Set([...q.succeeded, ...q.skipped]);
      expect([...accounted].sort().join("")).toBe("ABCDEFGH");
    }
  });

  it("the sequential lesson takes the next items, skipping finished ones", () => {
    const ids = ["a", "b", "c", "d", "e", "f"];
    expect(sequentialLesson(ids, "b", 3, new Set(["c"])).map((e) => e.itemId)).toEqual(["b", "d", "e"]);
    expect(sequentialLesson(ids, "f", 4).map((e) => e.itemId)).toEqual(["f"]);
  });
});

describe("G2 review marks (tomorrow)", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    (globalThis as any).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
    };
  });
  afterEach(() => {
    delete (globalThis as any).window;
  });

  it("a skipped item is due the next day, not today, and cleared once learned", () => {
    const today = new Date(2026, 9, 25, 15, 0);
    markForReview("reading", "letter-k", today);
    expect(dueReviews("reading", today)).toEqual([]);
    expect(dueReviews("reading", new Date(2026, 9, 26, 8, 0))).toEqual(["letter-k"]);
    expect(reviewMarks("reading")["letter-k"].dueOn).toBe("2026-10-26");
    expect(dueReviews("math", new Date(2026, 9, 26))).toEqual([]);
    clearReview("reading", "letter-k");
    expect(dueReviews("reading", new Date(2026, 9, 27))).toEqual([]);
  });

  it("storage that throws never breaks the lesson", () => {
    (globalThis as any).window = {
      localStorage: {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {
          throw new Error("blocked");
        },
      },
    };
    expect(() => markForReview("reading", "letter-a")).not.toThrow();
    expect(dueReviews("reading")).toEqual([]);
  });
});
