// Hardcoded Social Studies teaching content (EDURANCE.md Section 3.7
// "RIGHT PANEL — SOCIAL STUDIES" build step — content authored as data,
// not hardcoded in components, same reasoning as practiceProblems.ts).
//
// `modern_history` (SSC Grade 10) and `resources` (CBSE Grade 10) have
// authored content today. `modern_history`'s bank question is literally
// about the Great Depression, which is also EDURANCE.md's own worked
// example for this zone. `resources` was picked for CBSE Grade 10
// because it's the only CBSE Social Studies concept with more than 3
// bank questions (6) — CBSE Grade 10 doesn't use the `modern_history`
// slug at all. Every other Social Studies concept has no entry, so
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

const RESOURCES: SocialConceptContent = {
  concept: "resources",
  subject: "social_studies",
  title: "Resources & Conservation",
  contextAnchor:
    "India's coal, water and forests aren't unlimited — here's the chain that connects how we use them today to what's left for future generations.",
  mapNodes: [
    "Resources get used — renewable (solar, water) and non-renewable (coal, petroleum)",
    "Over-extraction — using a resource faster than it can replenish",
    "Depletion & scarcity — even a renewable resource runs short",
    "Conservation — deliberately using less so it lasts",
    "Sustainable development — meeting today's needs without ruining tomorrow's",
  ],
  inference: {
    prompt:
      "Groundwater is technically renewable, but over-extraction has caused water scarcity in many parts of India. What does this show?",
    options: [
      {
        text: "Even a renewable resource becomes scarce if it's used faster than it can replenish",
        correct: true,
      },
      {
        text: "Renewable resources can never run out",
        correct: false,
        feedback:
          "That's the opposite of what happened here — \"renewable\" means it can replenish, not that it can't be over-used faster than it does.",
      },
      {
        text: "Water scarcity has nothing to do with conservation",
        correct: false,
        feedback:
          "Conservation is exactly the response to this problem — using less so the resource has time to replenish.",
      },
      {
        text: "Sustainable development only applies to non-renewable resources like coal",
        correct: false,
        feedback:
          "This example is about water, a renewable resource — sustainable development applies to both kinds.",
      },
    ],
    correctFeedback:
      "Right — \"renewable\" describes whether a resource can replenish, not that it's unlimited. Over-extraction can deplete it anyway.",
  },
};

const REGISTRY: Record<string, SocialConceptContent> = {
  modern_history: MODERN_HISTORY,
  resources: RESOURCES,
};

export function hasSocialTeachingContent(subject: string, concept: string): boolean {
  if (!subject.toLowerCase().includes("social")) return false;
  return concept in REGISTRY;
}

export function getSocialContent(concept: string): SocialConceptContent | null {
  return REGISTRY[concept] ?? null;
}
