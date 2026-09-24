# Adaptive Engine atomic production rollout

Base Adaptive Engine status: applied and verified on 2026-09-12; see `20260912_application_record.md`. Project `puxscqufuccztrwmibsk` is production.

Chapter 3 status: applied and verified on 2026-09-13. See `20260913_chapter3_application_record.md`. Final browser verification remains required; the application was not deployed.

Reading provider patch status: **prepared, NOT applied.** `202609250001_reading_provider_groq.sql` awaits explicit production authorization.

## Reading provider allowlist patch (2026-09-25)

`record_learning_attempt_v1` validates reading metadata with `metadata->>'provider' in ('sarvam','manual')`. STT migrated from Sarvam to Groq on 2026-09-21 (commit `f486a99`), and `createReadingAttempt` has stamped `provider: "groq"` ever since, so the RPC rejects **every** measured reading attempt — letters, words and sentences identically — with `invalid reading metadata`, SQLSTATE `22023`. Only the manual "I said it" fallback (`provider: "manual"`) still persists.

The forward artifact is a byte-exact copy of the applied Chapter 3 function with exactly one line changed, the allowlist widened to `('groq','sarvam','manual')`. Its preflight refuses to run unless the live function is the known Chapter 3 revision (comment marker `edurance-adaptive-chapter3-20260912` and `md5(prosrc)=929025e21d02a0e0b4e7983b4d9455af`), and a post-application check inside the same transaction asserts the resulting fingerprint is `6d478d92e931261a1203c1100411e4b8` before committing.

Apply exactly one file, in one SQL session, only after explicit production authorization:

`supabase db query --linked --file supabase/production/202609250001_reading_provider_groq.sql`

Backward compatible: `sarvam` and `manual` stay accepted, no stored row is read or rewritten, and the signature, ownership, `security definer`, `search_path` and grants are unchanged. Every other validation rule still rejects exactly what it rejected before.

The paired rollback is `202609250001_reading_provider_groq_rollback.sql`. Note that reverting re-narrows the allowlist, which immediately resumes rejecting every measured reading attempt; rows written while the patch was live remain valid.

## Chapter 3 controlled application

Apply exactly one file, in one SQL session, only after explicit production authorization:

`supabase db query --linked --file supabase/production/202609120002_chapter3_literacy_systems.sql`

Before executing, reconfirm the linked project reference is `puxscqufuccztrwmibsk` and preserve a current backup/recovery point. Do not use `supabase db push`, `supabase migration up`, a migrations-directory glob, or the dashboard's split-statement execution. Those paths can include superseded historical Adaptive migrations or defeat this file's transaction boundary.

Do not apply these historical files to production:

- `supabase/migrations/202609030001_adaptive_engine_v1.sql`
- `supabase/migrations/202609100001_adaptive_engine_rpc_hardening.sql`

The Chapter 3 forward migration requires the already-applied atomic V1 function marker and exact source fingerprint. It widens only the existing Reading/Writing completion checks and replaces the existing 12-argument RPC in place. Any preflight, lock, DDL, or final-statement failure rolls back the whole transaction.

The paired rollback is `supabase/production/202609120002_chapter3_literacy_systems_rollback.sql`; it is a recovery artifact, not part of forward application. It refuses to narrow completion constraints when Chapter 3 completion rows exist. When safe to run, it disables new Chapter 3 submissions while retaining Chapter 3-aware evidence replay, so existing mastery cannot drift.

## Rollout artifacts

- Forward: `202609120001_adaptive_engine_atomic.sql`
- Rollback: `202609120001_adaptive_engine_rollback.sql`

For this fresh production installation, the forward file replaces the historical two-step procedure. Do not run the historical files in `supabase/migrations` first, and do not use a bulk migration command that automatically includes them. Those files remain for existing development installations and regression tests. The production forward script contains only the final 12-argument evidence RPC; it never creates the insecure legacy overload or its compatibility stub.

Execute the entire forward artifact in one SQL session only after authenticated production pre-flight and explicit application authorization. It contains one BEGIN/COMMIT pair. Do not split statements across dashboard executions or wrap it in a runner with incompatible transaction management. Any error requires ROLLBACK in that session before continuing; do not resume halfway. Preserve the exact file checksum and execution result in the rollout record.

## Pre-flight gates

Authenticated catalog access and project backup/PITR metadata are still unavailable in the agent's current session. The dashboard redirects to sign-in, and the local application configuration contains only a publishable key. Public API absence is not an authoritative catalog audit.

Before application, verify the following under the actual migration role:

- Correct project reference and production database identity.
- No public relation/type/index conflicts for the objects below. No overload named record_learning_attempt_v1, including its existing dependencies.
- auth.users primary key and auth.uid() semantics, anon/authenticated role memberships, default privileges, schema permissions, and any DDL event triggers.
- Current migration role can create the objects and becomes their intended owner; the RPC needs table-owner authority under SECURITY DEFINER. Existing auth users are referenced, never rewritten.
- Current scheduled backup status, last successful backup time, retention, and PITR availability/recovery window. Verify a usable recovery point; project plan alone is insufficient. Record who can perform recovery and its operational impact.

The forward script independently rejects reserved relation/index names and every existing RPC overload before creating objects. CREATE operations remain strict, so unexpected type/permission conflicts also abort. Existing unrelated tables/policies/functions are never replaced. A repeat installation fails without changes; it does not silently adopt existing data.

## Object manifest

Tables:

- public.learning_attempts
- public.student_skill_mastery

Indexes (including primary-key indexes):

- learning_attempts_pkey
- learning_attempts_student_completed_idx
- learning_attempts_student_skill_idx
- learning_attempts_student_domain_idx
- student_skill_mastery_pkey
- student_skill_mastery_student_domain_idx

Policies:

- learning_attempts_select_own
- student_skill_mastery_select_own

Function:

- public.record_learning_attempt_v1(uuid,text,text,text,timestamptz,timestamptz,bigint,boolean,smallint,text,text,jsonb)

Table-owned foreign keys/check constraints, ownership, grants and deployment comments are included. RLS is enabled on both tables. PUBLIC/anon/authenticated default table privileges are cleared; authenticated gets SELECT only. The final function grants EXECUTE to authenticated and revokes PUBLIC/anon. Ownership comes from auth.uid(); the client cannot pass student IDs or mastery projections.

## Recovery

Before COMMIT, failure is recovered with transaction ROLLBACK; no adaptive object should remain visible to other sessions. The local native test checks visibility before and after commit.

After COMMIT, execute the paired rollback only for an empty, unchanged installation created by this artifact. It verifies deployment markers, ownership, RPC source fingerprint, expected policy/index names and counts, and absence of custom triggers; takes exclusive table locks; and rejects any adaptive data. It drops only the exact final RPC and the two new tables using RESTRICT. Their owned indexes/policies/constraints/grants disappear with those tables. Any external dependency or failed check aborts the entire rollback, restoring earlier drops. Repeat rollback after complete removal is a no-op.

If attempts or mastery exist, rollback deliberately stops. Preserve/export that evidence and choose a reviewed forward repair or recovery procedure. Do not remove the guard, use CASCADE, or restore the whole production database casually: that could destroy unrelated changes. The rollback is not a substitute for verified backups.

## Local validation

`npm test` executes PGlite/PostgreSQL tests of the atomic artifacts, existing hardened SQL semantics, conflict handling, rollback guards, partial failure, and unrelated-data preservation. A source-body comparison prevents drift between the tested hardened RPC and the atomic production copy.

`npm run test:adaptive:postgres` uses the atomic forward artifact in a disposable native PostgreSQL cluster. Set ADAPTIVE_TEST_PG_BIN to a local PostgreSQL bin directory. The harness chooses an ephemeral localhost port, reads no application environment credentials, and stops its cluster afterward. It checks actual two-session concurrency, duplicate UUIDs, isolation-level rejection and atomic schema visibility.

Production catalog/RLS compatibility and backup verification are separate from these local results. Until those checks pass, the production recommendation remains NO-GO.
