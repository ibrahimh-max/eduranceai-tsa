// Today's plan for an early learner: 6 to 7 short activities, built only from
// the activities that already exist (Reading's listen-and-repeat and say-it,
// Writing's tracing, Math's numbers and counting). Pure and tested; the
// dashboard renders it.

/** A learner's day is 6 or 7 short activities. */
export const DAY_PLAN_MIN = 6;
export const DAY_PLAN_MAX = 7;

export type DayActivityKind =
  | "warm_up_review"
  | "listen_and_repeat"
  | "say_numbers"
  | "say_it"
  | "tracing"
  | "counting"
  | "mini_review"
  | "celebration";

export type DayActivityRoute = "/reading" | "/math" | "/writing";

export interface DayActivity {
  kind: DayActivityKind;
  title: string;
  detail: string;
  /** Where it happens; null for the closing celebration. */
  to: DayActivityRoute | null;
  minutes: number;
}

export interface DayPlanInputs {
  /** Letters/words finished so far (any stage of Reading). */
  readingDone: number;
  writingDone: number;
  numbersDone: number;
  /** Items marked for review today (skipped earlier, see lessonFlow). */
  dueReviews: number;
  /** The next few items, for friendlier lines ("A, B, C and D"). */
  nextLetters?: readonly string[];
  nextNumbers?: readonly string[];
  /** False for stages where the early-years Numbers scene isn't offered. */
  includeNumbers?: boolean;
}

function list(labels: readonly string[] | undefined, fallback: string): string {
  const shown = (labels ?? []).slice(0, 4);
  if (shown.length === 0) return fallback;
  if (shown.length === 1) return shown[0];
  return `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
}

/** A new learner (nothing finished, nothing to review) gets 6 activities; a
 *  returning learner starts with a warm-up review, 7 in all. */
export function isReturningLearner(input: DayPlanInputs): boolean {
  return input.readingDone + input.writingDone + input.numbersDone + input.dueReviews > 0;
}

export function buildDayPlan(input: DayPlanInputs): DayActivity[] {
  const numbers = input.includeNumbers ?? true;
  const plan: DayActivity[] = [];
  if (isReturningLearner(input)) {
    plan.push({
      kind: "warm_up_review",
      title: "Warm-up review",
      detail:
        input.dueReviews > 0
          ? `${input.dueReviews} from last time, plus a few you know`
          : "A few letters you already know",
      to: "/reading",
      minutes: 2,
    });
  }
  plan.push({
    kind: "listen_and_repeat",
    title: "Listen and repeat",
    detail: `New letters: ${list(input.nextLetters, "the next letters")}`,
    to: "/reading",
    minutes: 4,
  });
  plan.push(
    numbers
      ? {
          kind: "say_numbers",
          title: "Say it: numbers",
          detail: `Numbers: ${list(input.nextNumbers, "the next numbers")}`,
          to: "/math",
          minutes: 3,
        }
      : {
          kind: "say_it",
          title: "Say it",
          detail: "Say each letter out loud",
          to: "/reading",
          minutes: 3,
        },
  );
  plan.push({
    kind: "tracing",
    title: "Tracing",
    detail: "Trace letters and numbers with your finger",
    to: "/writing",
    minutes: 3,
  });
  if (numbers) {
    plan.push({
      kind: "counting",
      title: "Counting objects",
      detail: "Count the shapes and say how many",
      to: "/math",
      minutes: 3,
    });
  } else {
    // Without the Numbers scene, a second tracing round keeps the day full.
    plan.push({
      kind: "tracing",
      title: "More tracing",
      detail: "A few more to trace",
      to: "/writing",
      minutes: 3,
    });
  }
  plan.push({
    kind: "mini_review",
    title: "Mini review",
    detail: "A quick look back at today's letters",
    to: "/reading",
    minutes: 2,
  });
  plan.push({
    kind: "celebration",
    title: "Celebrate!",
    detail: "You finished today's plan",
    to: null,
    minutes: 1,
  });
  return plan;
}
