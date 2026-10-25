// Edu Tutor Interaction System — the one place that decides which Edu
// expression an interaction state maps to. Screens report what happened
// (a right/wrong answer, an overall standing); this module says what Edu
// should show. Screens never invent this mapping themselves anymore — see
// docs/EDU_TUTOR_SYSTEM.md for the before/after map.
//
// Edu is never sad or disappointed, everywhere in this app — there is no
// "sad" pose in EduAvatar's registry at all, on purpose. Nothing in this
// module may ever select one.

import type { EduExpression } from "@/components/eduArtwork";
import type { LearnerPhase } from "@/modules/learnerScene/types";

/** Edu's character state inside the learner scene — what he is *doing*,
 *  independent of how he is drawn. This is the stable interface a renderer
 *  consumes: the current image renderer maps each state to a pose image,
 *  and a future Rive renderer would map each one to a state-machine input
 *  of the same name. A subset of EduExpression so the image renderer can
 *  look the pose up in the one existing registry. */
export type EduState = Extract<
  EduExpression,
  | "idle"
  | "talking"
  | "pointing"
  | "listening"
  | "thinking"
  | "encouraging"
  | "helping"
  | "celebrating"
>;

const EDU_STATE_FOR_PHASE: Record<LearnerPhase, EduState> = {
  intro: "idle",
  listen: "pointing",
  ready: "idle",
  listening: "listening",
  processing: "thinking",
  correct: "celebrating",
  // A wrong answer is met with encouragement, never disappointment.
  incorrect: "encouraging",
  // A technical failure is not the learner's fault — Edu just waits calmly.
  "technical-failure": "idle",
  remediation: "helping",
  // Tap practice: Edu points at the choices.
  practice: "pointing",
  // "We'll come back to this one later": warm, never disappointed.
  later: "encouraging",
  complete: "celebrating",
};

/** What Edu is doing during each learner-scene phase. */
export function eduStateForPhase(phase: LearnerPhase): EduState {
  return EDU_STATE_FOR_PHASE[phase];
}

export type PracticeOutcome = "correct" | "incorrect" | "celebrate";

/** What Edu shows in reaction to a single practice event — a right or
 *  wrong answer during interactive practice (Reading, Math/Science/Social
 *  scratchpads), or a "you finished this" celebration (Writing's item
 *  completion, a lesson's overall "understood" moment). Confirmed
 *  identical across every one of those call sites before this
 *  consolidation. "incorrect" maps to "confused" — curious, not upset. */
export function expressionForOutcome(outcome: PracticeOutcome): EduExpression {
  switch (outcome) {
    case "correct":
      return "excited";
    case "incorrect":
      return "confused";
    case "celebrate":
      return "greatjob";
  }
}

export type StandingLevel = "confident" | "needs_practice";

/** The shared "how is the child doing overall" mapping used by both the
 *  Parent Dashboard summary and the Learning Roadmap. Confident wins over
 *  needs_practice; anything else falls back to a caller-supplied neutral
 *  expression, since that fallback is screen-specific framing (the
 *  roadmap's "here's a plan" vs. the parent summary's "a quiet week"),
 *  not shared decision logic. */
export function expressionForStanding(
  levels: readonly StandingLevel[],
  neutralFallback: EduExpression,
): EduExpression {
  if (levels.includes("confident")) return "greatjob";
  if (levels.includes("needs_practice")) return "focused";
  return neutralFallback;
}

/** A short line for Edu's speech bubble, keyed by the same EduExpression
 *  a screen already has on hand — no separate state to track. One entry
 *  per pose so any future consumer (not just Reading) gets a sensible
 *  default; a screen with a more specific moment (e.g. "the mic is
 *  listening right now") layers its own override on top rather than this
 *  module inventing states it has no way to know about (recording status
 *  is Voice Tutor's concern, not an expression). */
const SPEECH_BUBBLE_MESSAGE: Record<EduExpression, string> = {
  happy: "Nice and easy!",
  thinking: "Take your time.",
  idea: "Here's an idea!",
  focused: "Let's focus in.",
  excited: "Great job!",
  greatjob: "Great job!",
  confused: "Let's try that again!",
  awesome: "Awesome work!",
  solve: "Let's figure this out!",
  wave: "Hi there!",
  study: "Let's study this.",
  reading: "Let's read together!",
  talking: "Let's read this together!",
  idle: "Ready when you are.",
  pointing: "Look at this one.",
  encouraging: "You can do it!",
  listening: "I'm listening…",
  celebrating: "Great job!",
  waiting: "Let's try again.",
  helping: "Let's say it together.",
};

export function speechBubbleMessage(expression: EduExpression): string {
  return SPEECH_BUBBLE_MESSAGE[expression];
}
