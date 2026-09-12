// Explicit local binaries only. Never reads .env or a database connection URL.
import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { createServer } from "node:net";
import pg from "pg";

const bin = process.env.ADAPTIVE_TEST_PG_BIN;
if (!bin) throw new Error("Set ADAPTIVE_TEST_PG_BIN to local PostgreSQL bin directory");
const dir = mkdtempSync(join(tmpdir(), "edurance-adaptive-test-"));
const data = join(dir, "data");
let port,
  admin,
  first,
  second,
  started = false;
const user = "00000000-0000-4000-8000-000000000001";
const migration = readFileSync(
  "supabase/production/202609120001_adaptive_engine_atomic.sql",
  "utf8",
);
const rollback = readFileSync(
  "supabase/production/202609120001_adaptive_engine_rollback.sql",
  "utf8",
);
function command(name, args) {
  const result = spawnSync(join(bin, name + (process.platform === "win32" ? ".exe" : "")), args, {
    encoding: "utf8",
    windowsHide: true,
    timeout: 30000,
  });
  assert.equal(result.status, 0, result.error?.message ?? result.stderr ?? result.stdout);
}
async function client() {
  const c = new pg.Client({
    host: "127.0.0.1",
    port,
    user: "postgres",
    database: "postgres",
    connectionTimeoutMillis: 5000,
    application_name: "edurance-local-concurrency-test",
  });
  await c.connect();
  await c.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
  return c;
}
function attempt(id, second = 1) {
  return [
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
    { kind: "reading", expectedText: "A", transcript: "A", matchType: "match", provider: "sarvam" },
  ];
}
const call = (c, args) =>
  c.query(
    "select public.record_learning_attempt_v1($1::uuid,$2::text,$3::text,$4::text,$5::timestamptz,$6::timestamptz,$7::bigint,$8::boolean,$9::smallint,$10::text,$11::text,$12::jsonb) as inserted",
    args,
  );
async function waitUntilBlocked(pid) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const { rows } = await admin.query("select wait_event from pg_stat_activity where pid=$1", [
      pid,
    ]);
    if (rows[0]?.wait_event === "advisory") return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.fail("second session never waited on the advisory lock");
}
before(async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  command("initdb", [
    "-D",
    data,
    "-U",
    "postgres",
    "-A",
    "trust",
    "--no-locale",
    "--encoding=UTF8",
  ]);
  command("pg_ctl", [
    "-D",
    data,
    "-l",
    join(dir, "postgres.log"),
    "-o",
    `-h 127.0.0.1 -p ${port}`,
    "-w",
    "start",
  ]);
  started = true;
  admin = await client();
  await admin.query(`create role anon;create role authenticated;create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${user}');
    create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
  await admin.query(migration);
  first = await client();
  second = await client();
});
after(async () => {
  for (const c of [first, second, admin]) if (c) await c.end();
  if (started) command("pg_ctl", ["-D", data, "-m", "fast", "-w", "stop"]);
});
test("concurrent first attempts wait, then retain both evidence updates", async () => {
  await first.query("begin");
  await call(first, attempt(1));
  const pending = call(second, attempt(2, 2));
  try {
    await waitUntilBlocked(second.processID);
    await first.query("commit");
    await pending;
  } finally {
    await first.query("rollback");
  }
  const { rows } = await admin.query(
    "select attempt_count,evidence_count,mastery_score from student_skill_mastery",
  );
  assert.deepEqual(rows, [{ attempt_count: 2, evidence_count: 2, mastery_score: "53.11" }]);
});
test("concurrent duplicate UUID persists exactly once", async () => {
  await first.query("begin");
  await call(first, attempt(3, 3));
  const pending = call(second, attempt(3, 3));
  try {
    await waitUntilBlocked(second.processID);
    await first.query("commit");
    assert.equal((await pending).rows[0].inserted, false);
  } finally {
    await first.query("rollback");
  }
  assert.equal(
    (await admin.query("select attempt_count from student_skill_mastery")).rows[0].attempt_count,
    3,
  );
});
test("repeatable-read snapshots are rejected explicitly", async () => {
  await first.query("begin isolation level repeatable read");
  try {
    await assert.rejects(call(first, attempt(4, 4)), /requires read committed/);
  } finally {
    await first.query("rollback");
  }
});

test("atomic rollout publishes only the final RPC at COMMIT", async () => {
  // This is the harness's disposable localhost cluster, never production.
  await admin.query("truncate learning_attempts,student_skill_mastery");
  await admin.query(rollback);
  await admin.query(migration.replace(/commit;\s*$/i, ""));
  try {
    const lookup =
      "select pronargs from pg_proc where pronamespace='public'::regnamespace and proname='record_learning_attempt_v1'";
    assert.deepEqual((await second.query(lookup)).rows, []);
    assert.deepEqual(
      (await second.query("select to_regclass('public.learning_attempts') as name")).rows,
      [{ name: null }],
    );
    await admin.query("commit");
    assert.deepEqual((await second.query(lookup)).rows, [{ pronargs: 12 }]);
  } finally {
    await admin.query("rollback");
  }
});
