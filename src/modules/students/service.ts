// Student profile persistence service.
// Every profile row is scoped to the authenticated user via `user_id`.
//
// Expected Supabase schema (public.student_profiles):
//   id          uuid primary key default gen_random_uuid()
//   user_id     uuid not null unique references auth.users(id) on delete cascade
//   name        text not null
//   age         int
//   school      text
//   grade       int not null
//   board       text not null
//   avatar      text
//   created_at  timestamptz default now()
//   updated_at  timestamptz default now()
// RLS: users can select/insert/update rows where user_id = auth.uid().

import { supabase } from "@/integrations/supabase/client";
import type { StudentProfile } from "@/modules/auth/session";
import type { Board, Grade } from "@/types";
import { toBackendError, withRetry } from "@/lib/backend";

const TABLE = "student_profiles";

interface Row {
  id?: string;
  user_id: string;
  name: string;
  age: number | null;
  school: string | null;
  grade: number;
  board: string;
  avatar: string | null;
  updated_at?: string;
}

function rowToProfile(row: Row): StudentProfile {
  return {
    name: row.name,
    age: row.age,
    school: row.school ?? undefined,
    grade: row.grade as Grade,
    board: row.board as Board,
    avatar: row.avatar ?? "🦊",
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
      return data ? rowToProfile(data as Row) : null;
    });
  },

  async upsert(profile: StudentProfile): Promise<StudentProfile> {
    const userId = await requireUserId();
    const payload: Row = {
      user_id: userId,
      name: profile.name,
      age: profile.age,
      school: profile.school ?? null,
      grade: profile.grade,
      board: profile.board,
      avatar: profile.avatar ?? null,
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await supabase
      .from(TABLE)
      .upsert(payload, { onConflict: "user_id" })
      .select()
      .single();
    if (error) throw error;
    return rowToProfile(data as Row);
  },
};
