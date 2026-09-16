# Parent–Student Linking System — audit findings, 2026-09-16

This was an audit, not a build: find out how a parent account is actually
tied to a child's data today, and confirm that tie is safe. **No critical
issue was found**, and no code changes were made as a result of this audit
— see "What was checked" below for why.

## 1. How is a parent account associated with a child's data?

**There is no separate parent-child link at all — a parent account and a
child's data are the same Supabase auth account.** This is not a gap; it's
the app's actual model, confirmed across three places:

- `student_profiles.user_id` is declared `unique` (`modules/students/service.ts`
  header comment, confirmed against the live schema in
  `supabase/backups/pre-chapter3-2026-09-13/schema.sql:1247`) — one auth
  user can have at most one student profile, ever.
- `modules/mastery/repository.ts`'s `hydrateCanonicalEvidence()` — the one
  function every parent-facing read ultimately goes through
  (`loadChildLearningSnapshot`) — resolves `studentId` from
  `supabase.auth.getUser()`, i.e. the *currently signed-in* user, not from
  any separate "which child does this parent manage" lookup.
- `modules/auth/session.ts`'s `MockUser.parentName` is display-only
  metadata (`user_metadata.parent_name`, set at signup) on that same
  account — it labels who's using the app, it isn't a link to a different
  record.

So "Parent Dashboard" is not a parent viewing a linked child's data — it's
the same account viewing its own data through a parent-framed lens,
exactly the way "Reading Practice" is that account's own practice screen.
There is nothing to trace through an `AuthGuard` → session → child-fetch
chain beyond: is there a valid session, and does every read filter by that
session's own `auth.uid()`. Both are true (see #2).

## 2. Data isolation — can Parent A ever reach Parent B's (or Child B's) data?

Checked every table the Parent Dashboard, Insights, Weekly Review, and
Teacher Share surfaces read from, by tracing `routes/parent.tsx` →
`loadChildLearningSnapshot` / `loadLastTeacherShareAt` → their underlying
queries, and confirming every one of `modules/parent/*.ts` (summary,
insights, weeklyReview, teacherUpdate) does no direct database read of its
own (grepped the whole `modules/parent/` directory for `supabase`/`.from(` —
the only hit was `shareTrackingService.ts`, already covered below):

| Table | RLS policy | Scope |
|---|---|---|
| `student_profiles` | `owner_select`/`owner_insert`/`owner_update`/`owner_delete` (`supabase/backups/.../schema.sql:2012-2144`) | `user_id = auth.uid()` |
| `learning_attempts` | `learning_attempts_select_own` (`supabase/migrations/202609030001_adaptive_engine_v1.sql:82`) | `student_id = auth.uid()` |
| `student_skill_mastery` | `student_skill_mastery_select_own` (same migration, line 95) | `student_id = auth.uid()` |
| `parent_teacher_share` | "Users manage their own teacher share marker" (`supabase/migrations/202609150001_parent_teacher_share.sql:25`) | `auth.uid() = user_id` |
| `reading_unmatched_transcript_log` | insert-only, no select policy at all | Not reachable by any client key, parent included — confirmed in the Child Speech Recognition System audit last round |

Every table is scoped to `auth.uid()` at the RLS layer, which is the actual
security boundary (not application code, which is good — RLS holds even if
a future screen forgets a `.eq()`). Writes to `learning_attempts` /
`student_skill_mastery` additionally only happen through
`record_learning_attempt_v1`, a `SECURITY DEFINER` RPC that itself checks
`auth.uid() = p_student_id` before writing anything
(`202609030001_adaptive_engine_v1.sql:146`) — so even a compromised client
can't write attempts under someone else's id.

**Conclusion: no path exists for Parent A's session to reach Parent B's (or
anyone else's) data.** Since a parent account and its "child" are the same
account, this is really one question — "can any signed-in user read another
user's row" — and the answer is no, enforced at the database layer on
every table in the path, not just checked at the application layer.

One non-critical note: `shareTracking.ts`'s local cache key
(`edurance.parent.teacherShare.v1`) is a plain constant, not namespaced by
uid the way the onboarding cache explicitly is
(`session.ts`'s `ONBOARDING_KEY_PREFIX + uid`). This is safe in practice —
`purgeAllUserScopedCaches()` wipes every `edurance.*` key (this one
included) on every auth-user change before the new user's session settles
— but it's inconsistent with the onboarding cache's own stricter,
explicitly-namespaced pattern. Not fixed here: it isn't a live gap (nothing
reads this key across a user switch before the purge runs), and namespacing
it "to match" would be a drive-by change outside this audit's scope. Worth
matching to the onboarding pattern next time that file is touched.

## 3. Does the model support a parent with more than one child?

**No — and this is a structural, hard-coded decision (the `unique`
constraint on `student_profiles.user_id`), not an unhandled gap that
happens to only support one child.** There's no schema for a
parent-to-multiple-children relationship to even be "missing" from; the
account model is one signup = one learner, full stop. Nothing in the
codebase's comments or commit history documents this as a deliberate
product decision in so many words, but the schema itself is unambiguous
enough that this reads as intentional design (a unique constraint isn't
something a "gap" produces by accident) rather than an oversight.

Per the instructions for this round: since supporting multiple children
would mean real schema and UI work (a parent-to-children join table, a
child switcher, splitting today's single onboarding flow, migrating every
`auth.uid()`-scoped RLS policy above to a real `parent_id`/`child_id`
model), this is **out of scope to build now** and is flagged here as a
separate feature to scope later, not attempted ad hoc in this round.

## 4. Is there any path where a child's data loads without a verified link?

No. `AuthGuard` (`modules/auth/AuthGuard.tsx`) defaults its `status` state
to `"checking"` and renders only a loader — never `children` — until a real
Supabase session is confirmed; there's no branch that falls through to
"show everything" on an unresolved or failed check. Every data read behind
it goes through `hydrateCanonicalEvidence()`, which throws if
`supabase.auth.getUser()` returns no user id — there's no default-to-a-
placeholder-student path anywhere in `modules/mastery/repository.ts`. Since
(per #1) "the link" is just "is there a signed-in user," and that check is
fail-closed everywhere it's used, there's no path that skips it.

## What was checked

- `modules/auth/AuthGuard.tsx`, `modules/auth/session.ts`,
  `modules/students/service.ts`, `modules/mastery/repository.ts`,
  `modules/parent/shareTracking.ts` + `shareTrackingService.ts` — full
  read.
- Every `.sql` file under `supabase/migrations/` and the live-schema
  backup closest to today (`supabase/backups/pre-chapter3-2026-09-13/schema.sql`,
  confirmed nothing after it touches `student_profiles`).
- Grepped the entire `modules/parent/` directory for any direct database
  access outside the two service files above — found none.

## Why no code changed

The audit's actual finding is "the isolation this app relies on already
holds, for a reason (no separate link exists to get wrong) that's stronger
than a correctly-implemented link would have been." There is no security
fix to make. The one inconsistency noted in #2 (the un-namespaced
localStorage cache key) is cosmetic/defense-in-depth, not a live gap, and
was left for a future pass rather than bundled into this audit as a
drive-by fix.
