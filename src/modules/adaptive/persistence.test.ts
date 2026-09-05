import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { mergeMasteries } from "./reconciliation";
import type { StudentSkillMastery } from "./types";

const migration = readFileSync(
  fileURLToPath(
    new URL("../../../supabase/migrations/202609030001_adaptive_engine_v1.sql", import.meta.url),
  ),
  "utf8",
);

function mastery(
  skillId: StudentSkillMastery["skillId"],
  score: number,
  updatedAt: string,
): StudentSkillMastery {
  return {
    studentId: "00000000-0000-4000-8000-000000000001",
    skillId,
    domain: "reading",
    masteryScore: score,
    attemptCount: 1,
    successfulAttemptCount: 1,
    evidenceCount: 1,
    confidence: 0.1,
    lastAttemptAt: updatedAt,
    lastSuccessAt: updatedAt,
    updatedAt,
  };
}

describe("adaptive persistence contracts", () => {
  it("makes attempt retries idempotent before any mastery update", () => {
    const conflict = migration.indexOf("on conflict (id) do nothing");
    const duplicateReturn = migration.indexOf("if inserted_count = 0 then");
    const masteryWrite = migration.indexOf("insert into public.student_skill_mastery");
    expect(conflict).toBeGreaterThan(0);
    expect(duplicateReturn).toBeGreaterThan(conflict);
    expect(masteryWrite).toBeGreaterThan(duplicateReturn);
  });

  it("enforces authenticated ownership in RLS and the write RPC", () => {
    expect(migration).toContain("using (student_id = (select auth.uid()))");
    expect(migration).toContain("auth.uid() <> p_student_id");
    expect(migration).toContain("revoke insert, update, delete");
    expect(migration).toContain("from public, anon");
  });

  it("keeps the newest mastery during reload-equivalent hydration", () => {
    const older = mastery("reading.letter.uppercase.A", 44, "2026-09-03T10:00:00.000Z");
    const newer = mastery("reading.letter.uppercase.A", 52, "2026-09-03T10:01:00.000Z");
    const localOnly = mastery("reading.letter.uppercase.B", 48, "2026-09-03T10:00:30.000Z");
    expect(mergeMasteries([older, localOnly], [newer])).toEqual([newer, localOnly]);
    expect(mergeMasteries([newer], [older])).toEqual([newer]);
  });
});
