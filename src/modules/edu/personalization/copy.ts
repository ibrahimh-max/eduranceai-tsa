// What Edu's bubble says at the two moments the learner's name is used. One
// table keyed by learning stage — not a second dialogue system. This text is
// visual only: the prerecorded teacher audio is unchanged and stays generic
// (a name can't be spoken by a clip recorded without it).

import type { LearningStage } from "@/types";

export type PersonalizationContext = string | undefined;

const CONTEXT_NOUN: Record<string, string> = {
  letter: "letters",
  number: "numbers",
  sound: "letter sounds",
  blend: "blends",
  word: "words",
  sentence: "sentences",
  writing: "tracing",
  math: "number practice",
};

type Name = string | null;
const withName = (name: Name, named: (n: string) => string, plain: string) =>
  name ? named(name) : plain;

function contextNoun(context: PersonalizationContext): string | null {
  return context && Object.hasOwn(CONTEXT_NOUN, context) ? CONTEXT_NOUN[context]! : null;
}

export function newLearnerGreeting(name: Name, stage: LearningStage | null): string {
  switch (stage) {
    case "building_basics":
      return withName(
        name,
        (n) => `Hi ${n}! I'm Edu. Let's get started.`,
        "Hi! I'm Edu. Let's get started.",
      );
    case "growing_skills":
      return withName(
        name,
        (n) => `Hi ${n}, I'm Edu. Let's get started.`,
        "Hi, I'm Edu. Let's get started.",
      );
    case "high_school":
      return withName(
        name,
        (n) => `Hi ${n}. I'm Edu. Let's get to work.`,
        "Hi. I'm Edu. Let's get to work.",
      );
    default:
      return withName(
        name,
        (n) => `Hi ${n}! I'm Edu. Let's learn together.`,
        "Hi! I'm Edu. Let's learn together.",
      );
  }
}

/** Concrete early-learning terms are only for the stages that are learning
 *  them. Older stages never get a preschool noun: the Reading/Writing/Math
 *  contexts here are all early-literacy and early-number activities, so for
 *  them the line stays neutral rather than naming "letters" to a teenager. */
const EARLY_STAGES: ReadonlySet<LearningStage | null> = new Set([
  "starting_out",
  "building_basics",
  null,
]);

/** `context` is only used when it names something the learner genuinely is
 *  about to do and the stage is an early one; an unknown context just drops
 *  the second sentence. */
export function returningGreeting(
  name: Name,
  stage: LearningStage | null,
  context?: PersonalizationContext,
): string {
  const noun = EARLY_STAGES.has(stage) ? contextNoun(context) : null;
  switch (stage) {
    case "building_basics":
      return (
        withName(name, (n) => `Welcome back, ${n}.`, "Welcome back.") +
        (noun ? ` Let's continue with ${noun}.` : "")
      );
    case "growing_skills":
      return (
        withName(name, (n) => `Welcome back, ${n}.`, "Welcome back.") +
        " Let's pick up where you left off."
      );
    case "high_school":
      return (
        withName(name, (n) => `Welcome back, ${n}.`, "Welcome back.") +
        " Let's continue your practice."
      );
    default:
      return (
        withName(name, (n) => `Welcome back, ${n}!`, "Welcome back!") +
        (noun ? ` Let's keep going with ${noun}.` : "")
      );
  }
}

export function milestoneLine(name: Name, stage: LearningStage | null): string {
  switch (stage) {
    case "building_basics":
      return withName(
        name,
        (n) => `Nice work, ${n}. You're getting stronger at this.`,
        "Nice work. You're getting stronger at this.",
      );
    case "growing_skills":
      return withName(
        name,
        (n) => `Nice work, ${n}. You're building real skill here.`,
        "Nice work. You're building real skill here.",
      );
    case "high_school":
      return withName(
        name,
        (n) => `Good work, ${n}. That's solid progress.`,
        "Good work. That's solid progress.",
      );
    default:
      return withName(
        name,
        (n) => `Nice work, ${n}! You're getting stronger at this.`,
        "Nice work! You're getting stronger at this.",
      );
  }
}
