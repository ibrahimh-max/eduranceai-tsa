import {
  LEARNING_LEVELS,
  LEARNING_STAGES,
  type Grade,
  type LearningLevel,
  type LearningStage,
} from "@/types";

const GRADE_BY_LEVEL: Partial<Record<LearningLevel, Grade>> = {
  grade_6: 6,
  grade_7: 7,
  grade_8: 8,
  grade_9: 9,
  grade_10: 10,
};

const LEVELS_BY_STAGE: Record<LearningStage, readonly LearningLevel[]> = {
  starting_out: ["pre_k", "kg"],
  building_basics: ["grade_1", "grade_2", "grade_3", "grade_4", "grade_5"],
  growing_skills: ["grade_6", "grade_7", "grade_8"],
  high_school: ["grade_9", "grade_10"],
};

export function isLearningStage(value: unknown): value is LearningStage {
  return typeof value === "string" && LEARNING_STAGES.includes(value as LearningStage);
}

export function isLearningLevel(value: unknown): value is LearningLevel {
  return typeof value === "string" && LEARNING_LEVELS.includes(value as LearningLevel);
}

export function levelsForLearningStage(stage: LearningStage): readonly LearningLevel[] {
  return LEVELS_BY_STAGE[stage];
}

export function stageAllowsLevel(stage: LearningStage, level: LearningLevel): boolean {
  return LEVELS_BY_STAGE[stage].includes(level);
}

export function gradeForLearningLevel(level: LearningLevel): Grade | null {
  return GRADE_BY_LEVEL[level] ?? null;
}

export function learningLevelForGrade(grade: Grade): LearningLevel {
  return `grade_${grade}` as LearningLevel;
}

export function learningStageForGrade(
  grade: Grade,
): Extract<LearningStage, "growing_skills" | "high_school"> {
  return grade >= 9 ? "high_school" : "growing_skills";
}

export function isBoardSpecificStage(stage: LearningStage): boolean {
  return stage === "growing_skills" || stage === "high_school";
}

export function isDiagnosticEligibleStage(stage: LearningStage): boolean {
  return stage === "growing_skills" || stage === "high_school";
}

export function learningLevelLabel(level: LearningLevel): string {
  if (level === "pre_k") return "Pre-K";
  if (level === "kg") return "Kindergarten";
  return `Grade ${level.slice("grade_".length)}`;
}
