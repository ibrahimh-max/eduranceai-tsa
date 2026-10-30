// A returning child's lesson runs strictly forward: after item N comes item
// N+1. Earlier items are only ever met again in the labelled review block at
// the end of a lesson, capped at REVIEW_BLOCK_MAX.
//
// This is the bug a real returning user hit on the Reading letters lesson:
// i h j g k e l b m l n k o h p c q p r o s k t d u v s w n x e y x z — the
// real order with an earlier letter spliced in between every new one, and
// nothing on screen saying it was review.
import { describe, expect, it } from "vitest";
import {
  buildLesson,
  createLessonQueue,
  isInReviewBlock,
  isReviewRole,
  LESSON_MAX_ITEMS,
  LESSON_MIN_ITEMS,
  nextLessonStart,
  requeueCurrent,
  advanceQueue,
  currentEntry,
  isLessonDone,
  REVIEW_BLOCK_COPY,
  REVIEW_BLOCK_MAX,
  reviewBlockStart,
  sequentialLesson,
} from "../src/modules/lessonFlow";
import { getReadingItems } from "../src/modules/reading";
import { numberItems as mathNumberItems } from "../src/modules/math/data/numbers";
import { getWritingItems } from "../src/modules/writing";

const LETTER_IDS = getReadingItems()
  .filter((i) => i.type === "letter")
  .map((i) => i.id);
const letters = (s: string) => s.split("").map((l) => `letter-${l}`);

/** Plays whole lessons back to back, as the child does by pressing Continue,
 *  always succeeding. Returns every item shown, in order, with its role. */
function runLessons(
  orderedIds: readonly string[],
  startId: string,
  alreadyDone: readonly string[],
  dueReviews: readonly string[] = [],
  lessons = 8,
) {
  const completed = new Set(alreadyDone);
  const shown: Array<{ itemId: string; role: string; lesson: number }> = [];
  let start = startId;
  for (let n = 0; n < lessons; n++) {
    const entries = buildLesson({ orderedIds, startId: start, completed, dueReviews });
    let queue = createLessonQueue(entries);
    while (!isLessonDone(queue)) {
      const entry = currentEntry(queue)!;
      shown.push({ ...entry, lesson: n });
      completed.add(entry.itemId);
      queue = advanceQueue(queue);
    }
    start = nextLessonStart(orderedIds, entries, completed);
  }
  return shown;
}

/** Every lesson is [new items…] then [review items…] — never a review in
 *  between two new ones — and the review block is at most 3 items. */
function expectLessonShape(shown: ReturnType<typeof runLessons>) {
  const byLesson = new Map<number, typeof shown>();
  for (const s of shown) byLesson.set(s.lesson, [...(byLesson.get(s.lesson) ?? []), s]);
  for (const [lesson, items] of byLesson) {
    const roles = items.map((i) => (isReviewRole(i.role as never) ? "review" : "new"));
    const firstReview = roles.indexOf("review");
    if (firstReview >= 0) {
      expect(roles.slice(firstReview).every((r) => r === "review"), `lesson ${lesson}: ${roles.join(",")}`).toBe(true);
      expect(roles.length - firstReview, `lesson ${lesson} review block`).toBeLessThanOrEqual(REVIEW_BLOCK_MAX);
    }
    expect(items.length).toBeGreaterThanOrEqual(LESSON_MIN_ITEMS);
    expect(items.length).toBeLessThanOrEqual(LESSON_MAX_ITEMS);
    const ids = items.map((i) => i.itemId);
    expect(new Set(ids).size, `lesson ${lesson} has no duplicates`).toBe(ids.length);
  }
}

describe("a returning learner's lesson is strictly in curriculum order", () => {
  it("letters i..z come in order, with no earlier letter in between", () => {
    const shown = runLessons(LETTER_IDS, "letter-i", letters("abcdefgh"), letters("bcdefgh"));
    const fresh = shown.filter((s) => s.role === "new").map((s) => s.itemId);
    const wanted = letters("ijklmnopqrstuvwxyz");
    expect(fresh.slice(0, wanted.length)).toEqual(wanted);
    expectLessonShape(shown);
  });

  it("the bug sequence can no longer happen: no earlier letter between two new ones", () => {
    const shown = runLessons(LETTER_IDS, "letter-i", letters("abcdefgh"), letters("bcdefgh"));
    const order = (id: string) => LETTER_IDS.indexOf(id);
    const fresh = shown.filter((s) => s.role === "new");
    for (let i = 1; i < fresh.length; i++) {
      expect(order(fresh[i].itemId), `${fresh[i - 1].itemId} -> ${fresh[i].itemId}`).toBeGreaterThan(
        order(fresh[i - 1].itemId),
      );
    }
    // The reported sequence interleaved review: that pattern is gone.
    const reported = letters("ihjgkelbmlnkohpcqpros");
    const shownIds = shown.map((s) => s.itemId);
    expect(shownIds.join(" ")).not.toContain(reported.slice(0, 4).join(" "));
  });

  it("every review item is inside a labelled block the child is told about", () => {
    const entries = buildLesson({
      orderedIds: LETTER_IDS,
      startId: "letter-i",
      completed: new Set(letters("abcdefgh")),
      dueReviews: letters("bcd"),
    });
    let queue = createLessonQueue(entries);
    expect(reviewBlockStart(queue)).toBe(entries.filter((e) => e.role === "new").length);
    const labelled: string[] = [];
    while (!isLessonDone(queue)) {
      if (isInReviewBlock(queue)) labelled.push(currentEntry(queue)!.itemId);
      queue = advanceQueue(queue);
    }
    expect(labelled).toEqual(letters("bcd"));
    expect(REVIEW_BLOCK_COPY.label).toBe("Quick review");
    expect(REVIEW_BLOCK_COPY.eduLine.toLowerCase()).toContain("review");
  });

  it("a skipped item comes back only at the end, in the review block", () => {
    const entries = buildLesson({
      orderedIds: LETTER_IDS,
      startId: "letter-i",
      completed: new Set(letters("abcdefgh")),
    });
    let queue = createLessonQueue(entries);
    const first = currentEntry(queue)!.itemId;
    queue = requeueCurrent(queue);
    // Not next, not a few ahead: last.
    expect(queue.entries.at(-1)).toEqual({ itemId: first, role: "requeued" });
    expect(currentEntry(queue)!.itemId).not.toBe(first);
    // And when it comes round again the screen calls it review.
    while (currentEntry(queue) && currentEntry(queue)!.itemId !== first) queue = advanceQueue(queue);
    expect(isInReviewBlock(queue)).toBe(true);
  });

  it("numbers run in order too, with the review block at the end", () => {
    const ids = [...new Set(mathNumberItems.map((i) => i.id))];
    const done = ids.slice(0, 6);
    const shown = runLessons(ids, ids[6], done, done.slice(0, 3), 3);
    const fresh = shown.filter((s) => s.role === "new").map((s) => s.itemId);
    expect(fresh).toEqual(ids.slice(6, 6 + fresh.length));
    expectLessonShape(shown);
  });

  it("writing items are sequential with no review mixed in", () => {
    const ids = getWritingItems()
      .filter((i) => i.supportLevel === "trace" && i.kind !== "word")
      .map((i) => i.id);
    const lesson = sequentialLesson(ids, ids[4], 4, new Set(ids.slice(0, 4)));
    expect(lesson.map((e) => e.itemId)).toEqual(ids.slice(4, 8));
    expect(lesson.every((e) => e.role === "new")).toBe(true);
  });
});
