import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const migration = readFileSync(
  "supabase/migrations/202609270001_student_profile_learning_placement.sql",
  "utf8",
);
const userId = "00000000-0000-4000-8000-000000000001";
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${userId}');
    create table public.student_profiles (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null unique references auth.users(id) on delete cascade,
      name text not null,
      age integer,
      school text,
      grade integer not null,
      board text not null,
      avatar text,
      created_at timestamptz default now(),
      updated_at timestamptz default now()
    );
    alter table public.student_profiles enable row level security;
    insert into public.student_profiles(user_id,name,grade,board)
      values ('${userId}','Legacy learner',9,'ICSE');
  `);
  await db.exec(migration);
}, 30_000);

afterAll(async () => db?.close());

describe("student profile learning placement migration", () => {
  it("leaves row-level security enabled", async () => {
    const result = await db.query(
      "select relrowsecurity from pg_class where oid='public.student_profiles'::regclass",
    );
    expect(result.rows).toEqual([{ relrowsecurity: true }]);
  });

  it("keeps existing rows valid with null new fields", async () => {
    const result = await db.query(
      "select grade,board,learning_stage,learning_level from student_profiles where user_id=$1",
      [userId],
    );
    expect(result.rows).toEqual([
      { grade: 9, board: "ICSE", learning_stage: null, learning_level: null },
    ]);
  });

  it("accepts Starting Out and Building Basics without grade or board", async () => {
    await db.exec(`
      insert into auth.users values ('00000000-0000-4000-8000-000000000002');
      insert into auth.users values ('00000000-0000-4000-8000-000000000003');
      insert into student_profiles(user_id,name,learning_stage,learning_level)
        values ('00000000-0000-4000-8000-000000000002','Early learner','starting_out','kg');
      insert into student_profiles(user_id,name,learning_stage,learning_level)
        values ('00000000-0000-4000-8000-000000000003','Primary learner','building_basics','grade_4');
    `);
    const result = await db.query(
      "select learning_stage,learning_level,grade,board from student_profiles where user_id<>$1 order by learning_stage",
      [userId],
    );
    expect(result.rows).toEqual([
      { learning_stage: "building_basics", learning_level: "grade_4", grade: null, board: null },
      { learning_stage: "starting_out", learning_level: "kg", grade: null, board: null },
    ]);
  });

  it("accepts matching supported Grades 6–10 placement", async () => {
    await db.exec(`
      insert into auth.users values ('00000000-0000-4000-8000-000000000004');
      insert into student_profiles(user_id,name,learning_stage,learning_level,grade,board)
        values ('00000000-0000-4000-8000-000000000004','High learner','high_school','grade_10',10,'State');
    `);
    const result = await db.query(
      "select learning_stage,learning_level,grade,board from student_profiles where user_id='00000000-0000-4000-8000-000000000004'",
    );
    expect(result.rows[0]).toEqual({
      learning_stage: "high_school",
      learning_level: "grade_10",
      grade: 10,
      board: "State",
    });
  });

  it("rejects fake lower grades and unsupported diagnostic boards", async () => {
    await expect(
      db.exec(`
        insert into auth.users values ('00000000-0000-4000-8000-000000000005');
        insert into student_profiles(user_id,name,learning_stage,learning_level,grade,board)
          values ('00000000-0000-4000-8000-000000000005','Invalid','starting_out','pre_k',6,'CBSE');
      `),
    ).rejects.toThrow();
    await expect(
      db.exec(`
        insert into auth.users values ('00000000-0000-4000-8000-000000000006');
        insert into student_profiles(user_id,name,learning_stage,learning_level,grade,board)
          values ('00000000-0000-4000-8000-000000000006','Invalid','high_school','grade_9',9,'ICSE');
      `),
    ).rejects.toThrow();
  });
});
