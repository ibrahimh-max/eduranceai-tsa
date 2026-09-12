import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const atomic = readFileSync("supabase/production/202609120001_adaptive_engine_atomic.sql", "utf8");
const chapter3 = readFileSync(
  "supabase/production/202609120002_chapter3_literacy_systems.sql",
  "utf8",
);
const rollback = readFileSync(
  "supabase/production/202609120002_chapter3_literacy_systems_rollback.sql",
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
}, 30_000);

beforeEach(async () => {
  await db.exec(
    `rollback; reset role; drop schema public cascade; create schema public;
     grant usage on schema public to anon,authenticated;
     create table public.reading_item_progress(
       user_id uuid not null references auth.users(id),
       item_id text not null,
       item_type text not null constraint reading_item_progress_item_type_check
         check(item_type in ('letter','number','word')),
       primary key(user_id,item_id)
     );
     create table public.writing_item_progress(
       user_id uuid not null references auth.users(id),
       item_id text not null,
       item_kind text not null constraint writing_item_progress_item_kind_check
         check(item_kind in ('letter','number')),
       primary key(user_id,item_id)
     );
     alter table reading_item_progress enable row level security;
     alter table writing_item_progress enable row level security;
     create policy "own reading progress select" on reading_item_progress for select to authenticated using(user_id=auth.uid());
     create policy "own reading progress insert" on reading_item_progress for insert to authenticated with check(user_id=auth.uid());
     create policy "own reading progress update" on reading_item_progress for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
     create policy "own reading progress delete" on reading_item_progress for delete to authenticated using(user_id=auth.uid());
     create policy "own writing progress select" on writing_item_progress for select to authenticated using(user_id=auth.uid());
     create policy "own writing progress insert" on writing_item_progress for insert to authenticated with check(user_id=auth.uid());
     create policy "own writing progress update" on writing_item_progress for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
     create policy "own writing progress delete" on writing_item_progress for delete to authenticated using(user_id=auth.uid());`,
  );
  await db.exec(atomic);
  await db.exec(
    `insert into reading_item_progress values('${student}','legacy-letter-a','letter');
     insert into writing_item_progress values('${student}','legacy-writing-a','letter')`,
  );
  await db.exec(chapter3);
});

afterAll(async () => db.close());

function call(input: {
  id: string;
  skill: string;
  domain: "reading" | "writing";
  activity: string;
  metadata: Record<string, unknown>;
  outcome?: string;
  success?: boolean | null;
}) {
  return db.query(
    `select public.record_learning_attempt_v1(
      $1::uuid,$2,$3,$4,'2026-09-12 10:00:00Z'::timestamptz,
      '2026-09-12 10:00:04Z'::timestamptz,4000::bigint,$5,1::smallint,
      'none',$6,$7::jsonb) as inserted`,
    [
      input.id,
      input.skill,
      input.domain,
      input.activity,
      input.success ?? true,
      input.outcome ?? "independent_success",
      JSON.stringify(input.metadata),
    ],
  );
}

const readingMetadata = {
  kind: "reading",
  expectedText: "cat",
  transcript: "cat",
  matchType: "match",
  provider: "sarvam",
  activityId: "blend-cat",
  learningLevel: "simple_blending",
};

describe("Chapter 3 Adaptive RPC migration on disposable PostgreSQL", () => {
  it("persists the expanded Reading and Writing taxonomy through the existing RPC", async () => {
    await db.exec("set role authenticated");
    await call({
      id: "10000000-0000-4000-8000-000000000001",
      skill: "reading.blend.cat",
      domain: "reading",
      activity: "blend_word",
      metadata: readingMetadata,
    });
    await call({
      id: "20000000-0000-4000-8000-000000000001",
      skill: "writing.word.cat",
      domain: "writing",
      activity: "writing_word_copy",
      metadata: {
        kind: "writing",
        containmentScore: 94,
        coverageScore: 91,
        strokeCount: 6,
        usedDemonstration: false,
        activityId: "word-cat",
        supportLevel: "word_copy",
        copiedText: "CAT",
      },
    });
    expect(
      (await db.query("select skill_id from learning_attempts order by skill_id")).rows,
    ).toEqual([{ skill_id: "reading.blend.cat" }, { skill_id: "writing.word.cat" }]);
    expect(
      (await db.query("select evidence_count from student_skill_mastery order by skill_id")).rows,
    ).toEqual([{ evidence_count: 1 }, { evidence_count: 1 }]);
  });

  it("accepts every new activity only with its matching skill and level metadata", async () => {
    await db.exec("set role authenticated");
    const readingCases = [
      ["speak_symbol", "reading.letter.uppercase.A", "symbol_recognition"],
      ["choose_symbol", "reading.number.1", "symbol_recognition"],
      ["listen_and_repeat", "reading.sound.a", "letter_sound"],
      ["choose_sound", "reading.sound.b", "letter_sound"],
      ["blend_word", "reading.blend.cat", "simple_blending"],
      ["speak_word", "reading.word.cvc.cat", "word_recognition"],
      ["word_choice", "reading.word.cvc.dog", "word_recognition"],
      ["simple_sentence_reading", "reading.fluency.i-see-a-cat", "early_fluency"],
    ] as const;
    for (const [index, [activity, skill, learningLevel]] of readingCases.entries()) {
      await call({
        id: `30000000-0000-4000-8000-${(index + 1).toString().padStart(12, "0")}`,
        skill,
        domain: "reading",
        activity,
        metadata: {
          ...readingMetadata,
          activityId: `chapter3-reading-${index}`,
          learningLevel,
        },
      });
    }
    const writingCases = [
      ["writing_faded_guide", "faded"],
      ["writing_guided_formation", "guided"],
      ["writing_independent_formation", "independent"],
    ] as const;
    for (const [index, [activity, supportLevel]] of writingCases.entries()) {
      await call({
        id: `40000000-0000-4000-8000-${(index + 1).toString().padStart(12, "0")}`,
        skill: "writing.letter.uppercase.A",
        domain: "writing",
        activity,
        metadata: {
          kind: "writing",
          containmentScore: 90,
          coverageScore: 90,
          strokeCount: 3,
          usedDemonstration: false,
          activityId: `letter-a-${supportLevel}`,
          supportLevel,
        },
      });
    }
    expect(
      (await db.query("select count(*)::int as count from learning_attempts")).rows[0],
    ).toEqual({
      count: 11,
    });
    await db.exec("reset role");
    await db.exec(
      `insert into reading_item_progress values
        ('${student}','sound-a','sound'),('${student}','blend-cat','blend'),('${student}','sentence-cat','sentence');
       insert into writing_item_progress values('${student}','word-cat','word')`,
    );
  });

  it("rejects mismatched taxonomy and required Chapter 3 metadata", async () => {
    await db.exec("set role authenticated");
    await expect(
      call({
        id: "10000000-0000-4000-8000-000000000002",
        skill: "reading.sound.a",
        domain: "reading",
        activity: "blend_word",
        metadata: { ...readingMetadata, learningLevel: "letter_sound" },
      }),
    ).rejects.toThrow("activity does not match skill taxonomy");
    await expect(
      call({
        id: "10000000-0000-4000-8000-000000000003",
        skill: "reading.blend.cat",
        domain: "reading",
        activity: "blend_word",
        metadata: { ...readingMetadata, activityId: undefined },
      }),
    ).rejects.toThrow("invalid Chapter 3 reading metadata");
  });

  it("is repeat-safe, keeps idempotency, and preserves dependencies", async () => {
    await db.exec("reset role");
    await db.exec(
      "create view chapter3_rpc_dependency as select public.record_learning_attempt_v1(null,null,null,null,null,null,null,null,null,null,null,null)",
    );
    await db.exec(chapter3);
    await db.exec("set role authenticated");
    const input = {
      id: "10000000-0000-4000-8000-000000000004",
      skill: "reading.blend.cat",
      domain: "reading" as const,
      activity: "blend_word",
      metadata: readingMetadata,
    };
    expect((await call(input)).rows[0]).toEqual({ inserted: true });
    expect((await call(input)).rows[0]).toEqual({ inserted: false });
    expect(
      (await db.query("select count(*)::int as count from learning_attempts")).rows[0],
    ).toEqual({
      count: 1,
    });
  });

  it("rolls the RPC contract back without deleting Chapter 3 evidence", async () => {
    await db.exec("set role authenticated");
    await call({
      id: "10000000-0000-4000-8000-000000000005",
      skill: "reading.blend.cat",
      domain: "reading",
      activity: "blend_word",
      metadata: readingMetadata,
    });
    await db.exec("reset role");
    await db.exec(rollback);
    await db.exec("set role authenticated");
    await expect(
      call({
        id: "10000000-0000-4000-8000-000000000006",
        skill: "reading.blend.cat",
        domain: "reading",
        activity: "blend_word",
        metadata: readingMetadata,
      }),
    ).rejects.toThrow("disabled by rollback");
    expect(
      (await db.query("select count(*)::int as count from learning_attempts")).rows[0],
    ).toEqual({
      count: 1,
    });
    await db.exec("reset role");
    await db.exec(chapter3);
    await db.exec("set role authenticated");
    expect(
      (
        await call({
          id: "10000000-0000-4000-8000-000000000006",
          skill: "reading.blend.cat",
          domain: "reading",
          activity: "blend_word",
          metadata: readingMetadata,
        })
      ).rows[0],
    ).toEqual({ inserted: true });
  });

  it("refuses rollback rather than deleting or coercing Chapter 3 completion", async () => {
    await db.exec(
      `insert into reading_item_progress values('${student}','sound-a','sound');
       insert into writing_item_progress values('${student}','word-cat','word')`,
    );
    await expect(db.exec(rollback)).rejects.toThrow("explicit data-retention plan");
    await db.exec("rollback");
    expect(
      (await db.query("select item_type from reading_item_progress where item_id='sound-a'")).rows,
    ).toEqual([{ item_type: "sound" }]);
    expect(
      (await db.query("select item_kind from writing_item_progress where item_id='word-cat'")).rows,
    ).toEqual([{ item_kind: "word" }]);
  });

  it("rolls back every Chapter 3 DDL change when a later statement fails", async () => {
    await db.exec(rollback);
    const broken = chapter3.replace(/commit;\s*$/i, "select missing_chapter3_check(); commit;");
    await expect(db.exec(broken)).rejects.toThrow();
    await db.exec("rollback");
    await expect(
      db.exec(`insert into reading_item_progress values('${student}','sound-a','sound')`),
    ).rejects.toThrow();
    expect(
      (
        await db.query<{ comment: string }>(
          `select obj_description(
            'public.record_learning_attempt_v1(uuid,text,text,text,timestamp with time zone,timestamp with time zone,bigint,boolean,smallint,text,text,jsonb)'::regprocedure,
            'pg_proc') as comment`,
        )
      ).rows[0].comment,
    ).toBe("edurance-adaptive-chapter3-rollback-compat-20260912");
  });
});
