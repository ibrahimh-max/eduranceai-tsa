// Adaptive engine — placeholder logic, easily swappable.
//
// Rules (v0):
//  - Start at "easy".
//  - On correct: bump difficulty (easy → medium → hard).
//  - On incorrect: drop difficulty and, if possible, serve an easier question
//    from the SAME concept before moving on.
//  - Prefer un-asked questions. Break ties by matching current difficulty,
//    then any question, then null (engine returns undefined → engine stops).

import type { Difficulty, Question } from "@/modules/content";
import type { DiagnosticAnswer, DiagnosticState } from "./types";

const ORDER: Difficulty[] = ["easy", "medium", "hard"];

export function nextDifficulty(current: Difficulty, correct: boolean): Difficulty {
  const idx = ORDER.indexOf(current);
  if (correct) return ORDER[Math.min(idx + 1, ORDER.length - 1)];
  return ORDER[Math.max(idx - 1, 0)];
}

export function pickNextQuestion(
  pool: Question[],
  state: DiagnosticState,
): Question | undefined {
  const askedSet = new Set(state.asked);
  const unasked = pool.filter((q) => !askedSet.has(q.id));
  if (unasked.length === 0) return undefined;

  const last = state.answers[state.answers.length - 1];

  // Remediation: if last answer wrong, try easier question from same concept.
  if (last && !last.correct) {
    const easier = unasked.find(
      (q) =>
        q.conceptId === last.conceptId &&
        ORDER.indexOf(q.difficulty) <= ORDER.indexOf(last.difficulty),
    );
    if (easier) return easier;
  }

  // Prefer matching current difficulty.
  const target = state.currentDifficulty;
  const match = unasked.find((q) => q.difficulty === target);
  if (match) return match;

  // Fallback: closest difficulty.
  const byDelta = [...unasked].sort(
    (a, b) =>
      Math.abs(ORDER.indexOf(a.difficulty) - ORDER.indexOf(target)) -
      Math.abs(ORDER.indexOf(b.difficulty) - ORDER.indexOf(target)),
  );
  return byDelta[0];
}

/** Grade an answer against the question's `correctAnswer`. */
export function isAnswerCorrect(
  q: Question,
  answer: string | string[] | Record<string, string> | null,
): boolean {
  if (answer == null) return false;
  const expected = q.correctAnswer;
  if (typeof expected === "string") return expected === answer;
  if (Array.isArray(expected)) {
    if (!Array.isArray(answer)) return false;
    if (q.type === "sort" || q.type === "order") {
      return (
        expected.length === answer.length &&
        expected.every((id, i) => answer[i] === id)
      );
    }
    // drag_drop: set equality
    if (expected.length !== answer.length) return false;
    const set = new Set(answer);
    return expected.every((id) => set.has(id));
  }
  // record (match)
  if (typeof answer !== "object" || Array.isArray(answer)) return false;
  const keys = Object.keys(expected);
  return keys.every((k) => (answer as Record<string, string>)[k] === expected[k]);
}

export function summarizeByConcept(
  answers: DiagnosticAnswer[],
  conceptNameById: (id: string) => string,
) {
  const map = new Map<string, ReturnType<typeof emptyConcept>>();
  for (const a of answers) {
    const bucket =
      map.get(a.conceptId) ?? emptyConcept(a.conceptId, conceptNameById(a.conceptId));
    bucket.attempts += 1;
    bucket.totalTimeSec += a.timeTakenSec;
    bucket.avgConfidence =
      (bucket.avgConfidence * (bucket.attempts - 1) + a.confidence) /
      bucket.attempts;
    if (a.correct) bucket.correct += 1;
    else bucket.incorrect += 1;

    const b = (bucket.byBloom[a.bloom] ??= { correct: 0, incorrect: 0 });
    if (a.correct) b.correct += 1;
    else b.incorrect += 1;

    const d = (bucket.byDifficulty[a.difficulty] ??= { correct: 0, incorrect: 0 });
    if (a.correct) d.correct += 1;
    else d.incorrect += 1;

    map.set(a.conceptId, bucket);
  }
  return Array.from(map.values());
}

function emptyConcept(conceptId: string, conceptName: string) {
  return {
    conceptId,
    conceptName,
    attempts: 0,
    correct: 0,
    incorrect: 0,
    totalTimeSec: 0,
    avgConfidence: 0,
    byBloom: {} as Record<string, { correct: number; incorrect: number }>,
    byDifficulty: {} as Record<string, { correct: number; incorrect: number }>,
  };
}
