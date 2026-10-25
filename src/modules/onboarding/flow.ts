import type { Board, Grade, LearningLevel, LearningStage } from "@/types";
import {
  gradeForLearningLevel,
  isBoardSpecificStage,
  learningLevelLabel,
  levelsForLearningStage,
} from "@/modules/students/learningPlacement";

export type { LearningLevel, LearningStage } from "@/types";

export const ONBOARDING_ENTRY_PATH = "/signup" as const;

/** Shown under the child's name at sign-up (docs/LAUNCH_FIXES.md, G4): the
 *  first name is sent to the voice provider so Edu can say it. Information
 *  only; it never blocks sign-up. */
export const NAME_VOICE_PRIVACY_NOTE =
  "Edu says your child's first name out loud. To do this, the first name is sent to our voice provider (ElevenLabs) once to make a short audio clip.";

export type OnboardingLevel = LearningLevel;

export type OnboardingStep =
  | "journey"
  | "level"
  | "unavailable"
  | "child"
  | "board"
  | "parent"
  | "contact"
  | "password"
  | "preparing";

export interface StageOption {
  id: LearningStage;
  label: string;
  description: string;
  levelSummary: string;
}

export interface LevelOption {
  id: OnboardingLevel;
  label: string;
}

export const STAGE_OPTIONS: readonly StageOption[] = [
  {
    id: "starting_out",
    label: "Starting out",
    description: "Letters, sounds, writing and first numbers.",
    levelSummary: "Pre-K, KG and earliest learning",
  },
  {
    id: "building_basics",
    label: "Building the basics",
    description: "Reading, writing and foundational maths.",
    levelSummary: "Grades 1–5",
  },
  {
    id: "growing_skills",
    label: "Growing skills",
    description: "Stronger maths, language and concept understanding.",
    levelSummary: "Grades 6–8",
  },
  {
    id: "high_school",
    label: "High school",
    description: "Find learning gaps and build a personalized roadmap.",
    levelSummary: "Grades 9–10",
  },
] as const;

const LEVELS: Record<LearningStage, readonly LevelOption[]> = {
  starting_out: levelsForLearningStage("starting_out").map((id) => ({
    id,
    label: learningLevelLabel(id),
  })),
  building_basics: levelsForLearningStage("building_basics").map((id) => ({
    id,
    label: learningLevelLabel(id),
  })),
  growing_skills: levelsForLearningStage("growing_skills").map((id) => ({
    id,
    label: learningLevelLabel(id),
  })),
  high_school: levelsForLearningStage("high_school").map((id) => ({
    id,
    label: learningLevelLabel(id),
  })),
};

export const SUPPORTED_DIAGNOSTIC_BOARDS: readonly {
  id: Extract<Board, "CBSE" | "State">;
  label: string;
  description: string;
}[] = [
  { id: "CBSE", label: "CBSE", description: "Central Board of Secondary Education" },
  { id: "State", label: "Telangana SSC", description: "Telangana State curriculum" },
] as const;

export function levelsForStage(stage: LearningStage): readonly LevelOption[] {
  return LEVELS[stage];
}

export function gradeForOnboardingLevel(level: OnboardingLevel | undefined): Grade | null {
  return level ? gradeForLearningLevel(level) : null;
}

export function stageNeedsBoard(stage: LearningStage | undefined): boolean {
  return stage ? isBoardSpecificStage(stage) : false;
}

export function nextStepAfterLevel(_stage: LearningStage, _level: OnboardingLevel): OnboardingStep {
  return "child";
}

export function previousStep(
  step: OnboardingStep,
  stage: LearningStage | undefined,
): OnboardingStep | null {
  switch (step) {
    case "journey":
      return null;
    case "level":
      return "journey";
    case "unavailable":
    case "child":
      return "level";
    case "board":
      return "child";
    case "parent":
      return stageNeedsBoard(stage) ? "board" : "child";
    case "contact":
      return "parent";
    case "password":
      return "contact";
    case "preparing":
      return null;
  }
}

export type FirstScreen = "/reading" | "/diagnostic" | "/dashboard";

/** The first screen after a new profile is saved (G8, launch fixes):
 *  - Starting out and Building the basics: Reading, which starts with letters
 *    (Writing and Numbers follow from today's plan on the dashboard);
 *  - Growing skills and High school (Grades 6-10): the diagnostic.
 *  A higher-grade profile without a grade (never saved that way by the
 *  flows) falls back to the dashboard, whose main action is the diagnostic. */
export function firstRunDestination(stage: LearningStage, grade: Grade | null): FirstScreen {
  if (stage === "starting_out" || stage === "building_basics") return "/reading";
  return grade !== null && grade >= 6 ? "/diagnostic" : "/dashboard";
}

export function destinationForLearner(input: {
  firstRun: boolean;
  stage: LearningStage;
  grade: Grade | null;
}): FirstScreen {
  return input.firstRun ? firstRunDestination(input.stage, input.grade) : "/dashboard";
}

export function sanitizeInternalRedirect(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) return null;
  try {
    const parsed = new URL(trimmed, "https://edurance.local");
    if (parsed.origin !== "https://edurance.local") return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

export function transitionMotion(reducedMotion: boolean) {
  return reducedMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0 },
      }
    : {
        initial: { opacity: 0, y: 14 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -10 },
        transition: { duration: 0.24, ease: [0.22, 0.9, 0.3, 1] as const },
      };
}
