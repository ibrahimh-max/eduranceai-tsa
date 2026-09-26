import type { Board, Grade } from "@/types";

export const ONBOARDING_ENTRY_PATH = "/signup" as const;

export type LearningStage =
  | "starting_out"
  | "building_basics"
  | "growing_skills"
  | "high_school";

export type EarlyLearningLevel =
  | "pre_k"
  | "kindergarten"
  | "grade_1"
  | "grade_2"
  | "grade_3"
  | "grade_4"
  | "grade_5";

export type OnboardingLevel = EarlyLearningLevel | Grade;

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
  starting_out: [
    { id: "pre_k", label: "Pre-K" },
    { id: "kindergarten", label: "Kindergarten" },
  ],
  building_basics: [1, 2, 3, 4, 5].map((grade) => ({
    id: `grade_${grade}` as EarlyLearningLevel,
    label: `Grade ${grade}`,
  })),
  growing_skills: [6, 7, 8].map((grade) => ({ id: grade as Grade, label: `Grade ${grade}` })),
  high_school: [9, 10].map((grade) => ({ id: grade as Grade, label: `Grade ${grade}` })),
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

export function isPersistableLevel(level: OnboardingLevel | undefined): level is Grade {
  return typeof level === "number" && level >= 6 && level <= 10;
}

export function stageNeedsBoard(stage: LearningStage | undefined): boolean {
  return stage === "growing_skills" || stage === "high_school";
}

export function nextStepAfterLevel(
  _stage: LearningStage,
  level: OnboardingLevel,
): OnboardingStep {
  return isPersistableLevel(level) ? "child" : "unavailable";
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

export function firstRunDestination(stage: LearningStage, grade: Grade): "/dashboard" | "/diagnostic" {
  return stage === "high_school" && grade >= 9 ? "/diagnostic" : "/dashboard";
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
