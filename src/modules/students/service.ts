// Student profile persistence service.
// Every profile row is scoped to the authenticated user via `user_id`.
//
// Expected Supabase schema (public.student_profiles):
//   id          uuid primary key default gen_random_uuid()
//   user_id     uuid not null unique references auth.users(id) on delete cascade
//   name        text not null
//   age         int
//   school      text
//   grade       int (nullable only for Pre-K through Grade 5)
//   board       text (nullable only where board-specific content is not used)
//   learning_stage text
//   learning_level text
//   avatar      text
//   created_at  timestamptz default now()
//   updated_at  timestamptz default now()
// RLS: users can select/insert/update rows where user_id = auth.uid().

import { supabase } from "@/integrations/supabase/client";
import type { Board, Grade, LearningLevel, LearningStage, StudentProfile } from "@/types";
import { toBackendError, withRetry } from "@/lib/backend";
import {
  gradeForLearningLevel,
  isBoardSpecificStage,
  isLearningLevel,
  isLearningStage,
  learningLevelForGrade,
  learningStageForGrade,
  stageAllowsLevel,
} from "@/modules/students/learningPlacement";

const TABLE = "student_profiles";

export interface StudentProfileRow {
  id?: string;
  user_id: string;
  name: string;
  age: number | null;
  school: string | null;
  grade: number | null;
  board: string | null;
  learning_stage: string | null;
  learning_level: string | null;
  avatar: string | null;
  updated_at?: string;
}

function isGrade(value: unknown): value is Grade {
  return typeof value === "number" && [6, 7, 8, 9, 10].includes(value);
}

function isSupportedDiagnosticBoard(value: unknown): value is Extract<Board, "CBSE" | "State"> {
  return value === "CBSE" || value === "State";
}

function resolvePlacement(row: StudentProfileRow): {
  learningStage: LearningStage;
  learningLevel: LearningLevel;
  grade: Grade | null;
} {
  if (isLearningStage(row.learning_stage) && isLearningLevel(row.learning_level)) {
    if (!stageAllowsLevel(row.learning_stage, row.learning_level)) {
      throw new Error("Student profile has an inconsistent learning stage and level.");
    }
    const expectedGrade = gradeForLearningLevel(row.learning_level);
    if (row.grade !== expectedGrade) {
      throw new Error("Student profile grade does not match its learning level.");
    }
    return {
      learningStage: row.learning_stage,
      learningLevel: row.learning_level,
      grade: expectedGrade,
    };
  }

  // Backward compatibility: pre-migration profiles have neither new field.
  if (row.learning_stage == null && row.learning_level == null && isGrade(row.grade)) {
    return {
      learningStage: learningStageForGrade(row.grade),
      learningLevel: learningLevelForGrade(row.grade),
      grade: row.grade,
    };
  }

  throw new Error("Student profile is missing a valid learning placement.");
}

export function studentProfileFromRow(row: StudentProfileRow): StudentProfile {
  const placement = resolvePlacement(row);
  const hasExplicitPlacement = row.learning_stage != null || row.learning_level != null;
  if (
    isBoardSpecificStage(placement.learningStage) &&
    (hasExplicitPlacement ? !isSupportedDiagnosticBoard(row.board) : !row.board)
  ) {
    throw new Error("Student profile is missing a supported board for board-specific learning.");
  }
  if (hasExplicitPlacement && !isBoardSpecificStage(placement.learningStage) && row.board) {
    throw new Error("Foundational student profiles must not carry a curriculum board.");
  }
  return {
    name: row.name,
    age: row.age,
    school: row.school ?? undefined,
    ...placement,
    board: row.board as Board | null,
    avatar: row.avatar ?? "🦊",
  };
}

export function studentProfileToRow(
  profile: StudentProfile,
  userId: string,
  updatedAt = new Date().toISOString(),
): StudentProfileRow {
  if (!stageAllowsLevel(profile.learningStage, profile.learningLevel)) {
    throw new Error("Student profile has an inconsistent learning stage and level.");
  }
  const expectedGrade = gradeForLearningLevel(profile.learningLevel);
  if (profile.grade !== expectedGrade) {
    throw new Error("Student profile grade does not match its learning level.");
  }
  if (isBoardSpecificStage(profile.learningStage) && !isSupportedDiagnosticBoard(profile.board)) {
    throw new Error("A supported board is required for Grades 6–10.");
  }
  return {
    user_id: userId,
    name: profile.name,
    age: profile.age,
    school: profile.school ?? null,
    grade: profile.grade,
    board: isBoardSpecificStage(profile.learningStage) ? profile.board : null,
    learning_stage: profile.learningStage,
    learning_level: profile.learningLevel,
    avatar: profile.avatar ?? null,
    updated_at: updatedAt,
  };
}

async function requireUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  const uid = data.user?.id;
  if (!uid) throw new Error("Not authenticated");
  return uid;
}

export const studentService = {
  async get(): Promise<StudentProfile | null> {
    return withRetry(async () => {
      const userId = await requireUserId();
      const { data, error } = await supabase
        .from(TABLE)
        .select("*")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw toBackendError(error);
      return data ? studentProfileFromRow(data as StudentProfileRow) : null;
    });
  },

  async upsert(profile: StudentProfile): Promise<StudentProfile> {
    const userId = await requireUserId();
    const payload = studentProfileToRow(profile, userId);
    const { data, error } = await supabase
      .from(TABLE)
      .upsert(payload, { onConflict: "user_id" })
      .select()
      .single();
    if (error) throw error;
    return studentProfileFromRow(data as StudentProfileRow);
  },
};
