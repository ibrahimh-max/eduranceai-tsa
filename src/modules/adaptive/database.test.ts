import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, beforeEach, describe, expect, it } from "vitest";

const schema = readFileSync("supabase/migrations/202609030001_adaptive_engine_v1.sql", "utf8");
const hardening = readFileSync(
  "supabase/migrations/202609100001_adaptive_engine_rpc_hardening.sql",
  "utf8",
);
let db: PGlite;
const student = "00000000-0000-4000-8000-000000000001";
const reading = {
  kind: "reading",
  expectedText: "A",
  transcript: "A",
  matchType: "match",
  provider: "sarvam",
};
const discrimination = {
  kind: "reading_discrimination",
  activityId: "reading.discrimination.b_d.01",
  correctChoice: "b",
  selectedChoice: "b",
  targetSkillIds: ["reading.letter.lowercase.b", "reading.letter.lowercase.d"],
  prompt: "Tap lowercase b",
  choices: ["b", "d"],
};
function args(id = 1, second = 1, overrides: Record<number, unknown> = {}) {
  const values: unknown[] = [
    `10000000-0000-4000-8000-${String(id).padStart(12, "0")}`,
    "reading.letter.uppercase.A",
    "reading",
    "reading_pronunciation",
    "2026-01-01T00:00:00Z",
    `2026-01-01T00:00:${String(second).padStart(2, "0")}Z`,
    4000,
    true,
    1,
    "none",
    "independent_success",
    reading,
  ];
  for (const [key, value] of Object.entries(overrides)) values[Number(key)] = value;
  return values;
}
const call = (values = args()) =>
  db.query(
    "select public.record_learning_attempt_v1($1::uuid,$2::text,$3::text,$4::text,$5::timestamptz,$6::timestamptz,$7::bigint,$8::boolean,$9::smallint,$10::text,$11::text,$12::jsonb) as inserted",
    values,
  );
const mastery = async () =>
  (
    await db.query(
      "select mastery_score,attempt_count,evidence_count,last_attempt_at from student_skill_mastery order by skill_id",
    )
  ).rows;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${student}');
    create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    select set_config('request.jwt.claim.sub','${student}',false);`);
  await db.exec(schema);
  // A dependency must survive replacement of the legacy overload.
  await db.exec(`create view public.legacy_dependency as select public.record_learning_attempt_v1(
    null::uuid,null::uuid,null::text,null::text,null::text,null::timestamptz,null::timestamptz,
    null::bigint,null::boolean,null::smallint,null::text,null::text,null::jsonb,null::numeric,
    null::integer,null::integer,null::integer,null::numeric,null::timestamptz,null::timestamptz,
    null::timestamptz,null::jsonb);`);
  await db.exec(hardening);
}, 30000);
beforeEach(async () => {
  await db.exec("truncate learning_attempts,student_skill_mastery");
});
afterAll(async () => {
  await db?.close();
});
describe("local PostgreSQL adaptive RPC", () => {
  it("rejects missing and JSON-null required fields", async () => {
    for (const field of ["expectedText", "provider", "matchType", "kind", "transcript"]) {
      for (const value of [undefined, null]) {
        const metadata = { ...reading, [field]: value };
        // transcript is explicitly nullable only for unmeasured/technical attempts.
        await expect(call(args(1, 1, { 11: metadata }))).rejects.toThrow();
      }
    }
    for (const field of [
      "activityId",
      "correctChoice",
      "selectedChoice",
      "targetSkillIds",
      "kind",
      "prompt",
      "choices",
    ]) {
      await expect(
        call(
          args(1, 1, {
            1: "reading.letter.lowercase.b",
            3: "reading_discrimination",
            11: { ...discrimination, [field]: null },
          }),
        ),
      ).rejects.toThrow();
    }
    await expect(
      call(
        args(1, 1, {
          3: "writing_trace",
          2: "writing",
          1: "writing.letter.uppercase.A",
          11: { kind: "writing", usedDemonstration: false, strokeCount: 2 },
        }),
      ),
    ).rejects.toThrow();
  });
  it("rejects unknown remediation IDs and mismatched targets", async () => {
    for (const metadata of [
      { ...discrimination, activityId: "invented" },
      {
        ...discrimination,
        targetSkillIds: ["reading.letter.lowercase.x", "reading.letter.lowercase.y"],
      },
    ])
      await expect(
        call(
          args(1, 1, {
            1: "reading.letter.lowercase.b",
            3: "reading_discrimination",
            11: metadata,
          }),
        ),
      ).rejects.toThrow();
    expect(await mastery()).toEqual([]);
  });
  it("rejects invalid outcome/type/domain combinations", async () => {
    for (const override of [
      { 2: "writing" },
      { 3: "unknown" },
      { 10: "unknown" },
      { 7: null },
      { 9: null },
      { 0: null },
    ])
      await expect(call(args(1, 1, override))).rejects.toThrow();
  });
  it("counts two submitted first attempts and deduplicates repeated IDs", async () => {
    // PGlite serializes requests; the separate PostgreSQL session test is still
    // required at rollout to exercise actual advisory-lock contention.
    await Promise.all([call(args(1, 1)), call(args(2, 2))]);
    expect((await mastery())[0]).toMatchObject({ attempt_count: 2, evidence_count: 2 });
    const before = await mastery();
    expect((await call(args(1, 1))).rows[0]).toEqual({ inserted: false });
    expect(await mastery()).toEqual(before);
  });
  it("replays late evidence identically to chronological arrivals", async () => {
    const failure = {
      7: false,
      10: "incorrect",
      11: { ...reading, matchType: "no_match", transcript: "B" },
    };
    await call(args(1, 1));
    await call(args(2, 2, failure));
    await call(args(3, 3));
    const expected = await mastery();
    await db.exec("truncate learning_attempts,student_skill_mastery");
    await call(args(3, 3));
    await call(args(1, 1));
    await call(args(2, 2, failure));
    expect(await mastery()).toEqual(expected);
    expect((await mastery())[0]).toMatchObject({ attempt_count: 3, evidence_count: 3 });
  });
  it("keeps neutral outcomes neutral, including stale technical failures", async () => {
    await call(args(1, 5));
    const before = (await mastery())[0] as any;
    await call(args(2, 1, { 7: null, 10: "technical_failure" }));
    await call(
      args(3, 2, {
        7: null,
        10: "unmeasured",
        11: { ...reading, matchType: "unmeasured", transcript: null },
      }),
    );
    await call(
      args(4, 3, {
        7: false,
        9: "full_support",
        10: "fallback_completed",
        11: { ...reading, matchType: "no_match", transcript: "B" },
      }),
    );
    expect((await mastery())[0]).toMatchObject({
      mastery_score: before.mastery_score,
      attempt_count: 4,
      evidence_count: 2,
      last_attempt_at: before.last_attempt_at,
    });
  });
  it("derives conservative remediation for both skills", async () => {
    await call(
      args(1, 1, {
        1: "reading.letter.lowercase.b",
        3: "reading_discrimination",
        11: discrimination,
      }),
    );
    expect(await mastery()).toHaveLength(2);
    for (const row of await mastery())
      expect(row).toMatchObject({ mastery_score: "42.00", evidence_count: 1 });
  });
  it("ignores arbitrary mastery metadata and disables the legacy interface", async () => {
    await call(
      args(1, 1, {
        11: {
          ...reading,
          masteryScore: 100,
          evidenceCount: 999,
          relatedMasteries: [{ skillId: "x" }],
        },
      }),
    );
    expect((await mastery())[0]).toMatchObject({ mastery_score: "46.79", evidence_count: 1 });
    await expect(db.query("select * from legacy_dependency")).rejects.toThrow(
      "legacy adaptive RPC disabled",
    );
    await db.exec(hardening); // repeatable, dependency-safe
  });
  it("rejects unauthenticated writes", async () => {
    await db.exec("select set_config('request.jwt.claim.sub','',false)");
    try {
      await expect(call()).rejects.toThrow("not authorized");
    } finally {
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [student]);
    }
  });
  it("is safe when the legacy overload is absent", async () => {
    await db.exec("drop view legacy_dependency");
    await db.exec(
      "drop function public.record_learning_attempt_v1(uuid,uuid,text,text,text,timestamptz,timestamptz,bigint,boolean,smallint,text,text,jsonb,numeric,integer,integer,integer,numeric,timestamptz,timestamptz,timestamptz,jsonb)",
    );
    await db.exec(hardening);
    await call();
    expect((await mastery())[0]).toMatchObject({ attempt_count: 1 });
  });
  it("refuses an ownership conflict without partially replacing functions", async () => {
    const signature =
      "public.record_learning_attempt_v1(uuid,text,text,text,timestamptz,timestamptz,bigint,boolean,smallint,text,text,jsonb)";
    await db.exec("create role other_owner");
    await db.exec("alter function " + signature + " owner to other_owner");
    try {
      await expect(db.exec(hardening)).rejects.toThrow("RPC ownership conflict");
    } finally {
      await db.exec("rollback");
      await db.exec("alter function " + signature + " owner to postgres");
    }
    await call();
    expect((await mastery())[0]).toMatchObject({ attempt_count: 1 });
  });
  it("allows own reads but rejects direct mastery writes and cross-user reads", async () => {
    await call();
    await db.exec("grant usage on schema auth to authenticated; set role authenticated");
    try {
      expect(await mastery()).toHaveLength(1);
      await expect(db.exec("update student_skill_mastery set mastery_score=100")).rejects.toThrow(
        "permission denied",
      );
      await expect(db.exec("delete from student_skill_mastery")).rejects.toThrow(
        "permission denied",
      );
      await expect(
        db.exec("insert into student_skill_mastery select * from student_skill_mastery"),
      ).rejects.toThrow("permission denied");
      await db.exec(
        "select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false)",
      );
      expect(await mastery()).toEqual([]);
      expect((await db.query("select * from learning_attempts")).rows).toEqual([]);
    } finally {
      await db.exec("reset role");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [student]);
    }
  });
  it("persists measured Writing evidence and uses UUID tie-breaking", async () => {
    const writing = {
      kind: "writing",
      containmentScore: 94,
      coverageScore: 91,
      strokeCount: 3,
      usedDemonstration: false,
    };
    const override = {
      1: "writing.letter.uppercase.A",
      2: "writing",
      3: "writing_trace",
      11: writing,
    };
    await call(args(2, 1, override));
    await call(args(1, 1, override));
    const expected = await mastery();
    await db.exec("truncate learning_attempts,student_skill_mastery");
    await call(args(1, 1, override));
    await call(args(2, 1, override));
    expect(await mastery()).toEqual(expected);
    expect((await mastery())[0]).toMatchObject({ attempt_count: 2, evidence_count: 2 });
  });
});
