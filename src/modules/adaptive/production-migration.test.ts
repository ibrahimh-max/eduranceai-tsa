import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, beforeEach, afterAll, describe, expect, it } from "vitest";
const forward = readFileSync("supabase/production/202609120001_adaptive_engine_atomic.sql", "utf8");
const rollback = readFileSync(
  "supabase/production/202609120001_adaptive_engine_rollback.sql",
  "utf8",
);
const historical = readFileSync(
  "supabase/migrations/202609100001_adaptive_engine_rpc_hardening.sql",
  "utf8",
);
const student = "00000000-0000-4000-8000-000000000001";
let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key); insert into auth.users values ('${student}');
    create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated;
    select set_config('request.jwt.claim.sub','${student}',false);`);
}, 30000);
beforeEach(async () => {
  // Disposable in-memory fixture only; never uses application credentials.
  await db.exec(
    "rollback; reset role; drop schema public cascade; create schema public; grant usage on schema public to anon,authenticated; create table public.existing_edurance_data(id integer primary key, note text); insert into public.existing_edurance_data values(1,'preserve me')",
  );
});
afterAll(async () => {
  await db.close();
});
const exists = async (name: string) =>
  (await db.query<{ present: boolean }>("select to_regclass($1) is not null as present", [name]))
    .rows[0].present;
const assertSentinel = async () =>
  expect((await db.query("select * from existing_edurance_data")).rows).toEqual([
    { id: 1, note: "preserve me" },
  ]);
const insertAttempt = () =>
  db.query(`select public.record_learning_attempt_v1(
 '10000000-0000-4000-8000-000000000001'::uuid,'reading.letter.uppercase.A','reading',
 'reading_pronunciation','2026-01-01'::timestamptz,'2026-01-01 00:00:04Z'::timestamptz,
 4000::bigint,true,1::smallint,'none','independent_success',
 '{"kind":"reading","expectedText":"A","transcript":"A","matchType":"match","provider":"sarvam"}'::jsonb)`);
describe("atomic production migration on disposable PostgreSQL", () => {
  it("creates only the final RPC and expected protected objects", async () => {
    await db.exec(forward);
    const functions = await db.query<{ pronargs: number; prosrc: string }>(
      "select pronargs,prosrc from pg_proc where pronamespace='public'::regnamespace and proname='record_learning_attempt_v1'",
    );
    expect(functions.rows.map((r) => r.pronargs)).toEqual([12]);
    const expectedBody = historical
      .slice(historical.lastIndexOf("create or replace function"))
      .split("as $$")[1]
      .split("$$;")[0]
      .replaceAll("\r", "");
    expect(functions.rows[0].prosrc.trim()).toBe(expectedBody.trim());
    expect(
      (await db.query("select * from pg_policies where schemaname='public'")).rows,
    ).toHaveLength(2);
    expect(
      (
        await db.query(
          "select * from pg_indexes where tablename in ('learning_attempts','student_skill_mastery')",
        )
      ).rows,
    ).toHaveLength(6);
    for (const role of ["anon", "authenticated"])
      for (const privilege of ["INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER"]) {
        const result = await db.query<{ allowed: boolean }>(
          "select has_table_privilege($1,'public.student_skill_mastery',$2) as allowed",
          [role, privilege],
        );
        expect(result.rows[0].allowed).toBe(false);
      }
    await db.exec("set role authenticated");
    await insertAttempt();
    expect((await db.query("select evidence_count from student_skill_mastery")).rows).toEqual([
      { evidence_count: 1 },
    ]);
    await db.exec("reset role");
    await assertSentinel();
  });
  it("refuses repeat installation without overwriting existing evidence", async () => {
    await db.exec(forward);
    await insertAttempt();
    await expect(db.exec(forward)).rejects.toThrow("name conflict");
    await db.exec("rollback");
    expect(
      (await db.query("select count(*)::int as count from learning_attempts")).rows[0],
    ).toEqual({ count: 1 });
    await assertSentinel();
  });
  it.each([
    "learning_attempts",
    "student_skill_mastery",
    "learning_attempts_student_completed_idx",
    "learning_attempts_pkey",
  ])("rejects reserved relation name %s", async (name) => {
    await db.exec("create table public." + name + "(sentinel text)");
    await expect(db.exec(forward)).rejects.toThrow("name conflict");
    await db.exec("rollback");
    expect(await exists(name)).toBe(true);
    await assertSentinel();
  });
  it("rejects any existing RPC overload without changing its body or dependencies", async () => {
    await db.exec(
      "create function public.record_learning_attempt_v1() returns integer language sql as $$select 7$$; create view public.existing_rpc_consumer as select public.record_learning_attempt_v1() as value",
    );
    await expect(db.exec(forward)).rejects.toThrow("RPC name conflict");
    await db.exec("rollback");
    expect((await db.query("select * from existing_rpc_consumer")).rows).toEqual([{ value: 7 }]);
    expect(await exists("learning_attempts")).toBe(false);
  });
  it("rolls back all DDL on a failure before COMMIT", async () => {
    await expect(
      db.exec(
        forward.replace(/commit;\s*$/i, "select missing_rollout_verification_function(); commit;"),
      ),
    ).rejects.toThrow();
    await db.exec("rollback");
    expect(await exists("learning_attempts")).toBe(false);
    expect(
      (
        await db.query(
          "select oid from pg_proc where pronamespace='public'::regnamespace and proname='record_learning_attempt_v1'",
        )
      ).rows,
    ).toEqual([]);
    await assertSentinel();
  });
  it("removes only an empty marked installation and tolerates repeat rollback", async () => {
    await db.exec(forward);
    await db.exec(rollback);
    await db.exec(rollback);
    expect(await exists("learning_attempts")).toBe(false);
    expect(await exists("student_skill_mastery")).toBe(false);
    await assertSentinel();
  });
  it("refuses rollback when adaptive evidence exists", async () => {
    await db.exec(forward);
    await insertAttempt();
    await expect(db.exec(rollback)).rejects.toThrow("Adaptive data exists");
    await db.exec("rollback");
    expect(
      (await db.query("select count(*)::int as count from learning_attempts")).rows[0],
    ).toEqual({ count: 1 });
    await assertSentinel();
  });
  it("refuses rollback of unrecognized objects", async () => {
    await db.exec(forward);
    await db.exec("comment on table student_skill_mastery is 'different deployment'");
    await expect(db.exec(rollback)).rejects.toThrow("Unrecognized adaptive table");
    await db.exec("rollback");
    expect(await exists("student_skill_mastery")).toBe(true);
  });
  it("preserves dependencies and restores earlier drops when rollback fails", async () => {
    await db.exec(forward);
    await db.exec("create view public.existing_consumer as select * from learning_attempts");
    await expect(db.exec(rollback)).rejects.toThrow();
    await db.exec("rollback");
    expect(await exists("existing_consumer")).toBe(true);
    expect(await exists("student_skill_mastery")).toBe(true);
    await insertAttempt(); // RPC drop was rolled back too
    await assertSentinel();
  });
  it("refuses rollback after an unrelated index is added", async () => {
    await db.exec(forward);
    await db.exec("create index unrelated_new_index on learning_attempts(skill_id)");
    await expect(db.exec(rollback)).rejects.toThrow("policies/indexes changed");
    await db.exec("rollback");
    expect(await exists("unrelated_new_index")).toBe(true);
  });
  it("refuses rollback after the function body changes", async () => {
    await db.exec(forward);
    const original = forward.slice(forward.indexOf("create function")).split("comment on table")[0];
    await db.exec(
      original
        .replace("create function", "create or replace function")
        .replace("invalid attempt metadata", "modified metadata error"),
    );
    await expect(db.exec(rollback)).rejects.toThrow("RPC definition changed");
    await db.exec("rollback");
    expect(await exists("learning_attempts")).toBe(true);
  });
});
