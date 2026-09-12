import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { mergeMasteries } from "./reconciliation";
import type { StudentSkillMastery } from "./types";

const schemaMigration = readFileSync(
  fileURLToPath(
    new URL("../../../supabase/migrations/202609030001_adaptive_engine_v1.sql", import.meta.url),
  ),
  "utf8",
);
const hardeningMigration = readFileSync(
  fileURLToPath(
    new URL(
      "../../../supabase/migrations/202609100001_adaptive_engine_rpc_hardening.sql",
      import.meta.url,
    ),
  ),
  "utf8",
);
const activeRpc = hardeningMigration.slice(
  hardeningMigration.lastIndexOf("create or replace function"),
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
    const conflict = hardeningMigration.indexOf("on conflict (id) do nothing");
    const duplicateReturn = hardeningMigration.indexOf("if inserted_count = 0 then");
    const masteryWrite = hardeningMigration.indexOf("insert into public.student_skill_mastery");
    expect(conflict).toBeGreaterThan(0);
    expect(duplicateReturn).toBeGreaterThan(conflict);
    expect(masteryWrite).toBeGreaterThan(duplicateReturn);
  });

  it("enforces authenticated ownership in RLS and the write RPC", () => {
    expect(schemaMigration).toContain("using (student_id = (select auth.uid()))");
    expect(hardeningMigration).toContain("authenticated_student_id uuid := auth.uid()");
    expect(activeRpc).not.toContain("p_student_id uuid");
    expect(schemaMigration).toContain("revoke insert, update, delete");
    expect(hardeningMigration).toContain("from public, anon");
  });

  it("removes client-controlled mastery totals and derives durable state from attempts", () => {
    expect(hardeningMigration).toContain("legacy adaptive RPC disabled");
    expect(hardeningMigration).not.toContain("drop function");
    expect(activeRpc).not.toContain("p_mastery_score");
    expect(activeRpc).not.toContain("p_evidence_count");
    expect(activeRpc).not.toContain("p_related_masteries");
    expect(hardeningMigration).toContain("raw_delta := case event.outcome");
    expect(hardeningMigration).toContain("new_evidence_count := base_evidence_count + case");
    expect(hardeningMigration).toContain("new_confidence := round");
  });

  it("restricts server-derived remediation updates to the authored activity registry", () => {
    expect(hardeningMigration).toContain("reading.discrimination.b_d.01");
    expect(hardeningMigration).toContain("reading.discrimination.b_p.01");
    expect(hardeningMigration).toContain("reading.discrimination.m_n.01");
    expect(hardeningMigration).toContain("invalid discrimination evidence");
    expect(hardeningMigration).toContain("case when event.success then 2 else -1 end");
  });

  it("keeps the newest mastery during reload-equivalent hydration", () => {
    const older = mastery("reading.letter.uppercase.A", 44, "2026-09-03T10:00:00.000Z");
    const newer = mastery("reading.letter.uppercase.A", 52, "2026-09-03T10:01:00.000Z");
    const localOnly = mastery("reading.letter.uppercase.B", 48, "2026-09-03T10:00:30.000Z");
    expect(mergeMasteries([older, localOnly], [newer])).toEqual([newer, localOnly]);
    expect(mergeMasteries([newer], [older])).toEqual([newer]);
  });
});
