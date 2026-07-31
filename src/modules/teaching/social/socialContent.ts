// Hardcoded Social Studies teaching content (EDURANCE.md Section 3.7
// "RIGHT PANEL — SOCIAL STUDIES" build step — content authored as data,
// not hardcoded in components, same reasoning as practiceProblems.ts).
//
// Only `modern_history` has authored content today — a real SSC Grade 10
// slug whose actual bank question is literally about the Great
// Depression, which is also EDURANCE.md's own worked example for this
// zone. Every other Social Studies concept has no entry, so
// `hasSocialTeachingContent` returns false and callers fall back to a
// non-interactive roadmap card, same pattern as Math/Science.

import type { TeachingCheckQuestion } from "../checkQuestion";

export interface SocialConceptContent {
  concept: string;
  subject: "social_studies";
  title: string;
  /** Zone 1 — context anchor: one framing sentence, narrated by the
   *  existing LessonPlayer (left panel, unchanged). */
  contextAnchor: string;
  /** Zone 2 — concept map: a chain of nodes revealed one at a time, each
   *  connected to the next by an arrow. Plain CSS/flex, no graph library. */
  mapNodes: string[];
  /** Zone 3 — inference question: requires using the concept map, not
   *  recalling it. */
  inference: TeachingCheckQuestion;
}

const MODERN_HISTORY: SocialConceptContent = {
  concept: "modern_history",
  subject: "social_studies",
  title: "The Great Depression",
  contextAnchor:
    "By 1929, American farms and factories were producing more than people could afford to buy — here's the chain reaction that followed.",
  mapNodes: [
    "Overproduction",
    "Falling prices",
    "Factory closures",
    "Mass unemployment",
    "Bank failures",
  ],
  inference: {
    prompt: "If banks had not failed, which outcome would most likely have been different?",
    options: [
      { text: "Families would have kept more of their savings", correct: true },
      {
        text: "Factories would have produced even more goods",
        correct: false,
        feedback:
          "Overproduction was what started the chain — bank failures happened after, as a result of it, not a cause of more production.",
      },
      {
        text: "Unemployment would have started sooner",
        correct: false,
        feedback: "Bank failures came after mass unemployment in this chain, not before it.",
      },
      {
        text: "Prices would have risen instead of falling",
        correct: false,
        feedback:
          "Falling prices were caused by overproduction, a step before bank failures — saving the banks wouldn't reverse that.",
      },
    ],
    correctFeedback:
      "Right — bank failures wiped out ordinary people's savings, deepening the crisis beyond just job losses.",
  },
};

const REGISTRY: Record<string, SocialConceptContent> = {
  modern_history: MODERN_HISTORY,
};

export function hasSocialTeachingContent(subject: string, concept: string): boolean {
  if (!subject.toLowerCase().includes("social")) return false;
  return concept in REGISTRY;
}

export function getSocialContent(concept: string): SocialConceptContent | null {
  return REGISTRY[concept] ?? null;
}
