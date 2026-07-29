# Phase 4 — Speed-run / suspect-attempt validation

Apply this SQL in your Supabase project's **SQL Editor**. It is idempotent
and safe to re-run.

## What ships

`public.diagnostic_attempts` (Phase 2) gains two new outcomes so a fast or
suspicious attempt is recoverable for admin review instead of silently
producing (or silently discarding) a report:

- `status` gains `'suspect'` and `'invalid_speed_run'` alongside the
  existing `in_progress` / `completed` / `abandoned`.
- `suspect_count int` — number of individual questions answered in under
  10 seconds, for admin visibility. `0` for a clean attempt.

`duration_sec` is repurposed to store **active engagement seconds** as
computed by `validateDiagnosticAttempt` (`src/lib/diagnostic-validation.functions.ts`)
— summed, per-question-capped deltas — never raw wall-clock
`completed_at - started_at`. A resumed session (tab closed for two hours,
then finished) must not be misread as a two-hour attempt, so the stored
duration reflects engagement time, not elapsed calendar time.

## Migration SQL

```sql
-- =============================================================================
-- Edurance — Phase 4: Speed-run / suspect-attempt validation (idempotent)
-- =============================================================================

alter table public.diagnostic_attempts
  drop constraint if exists diagnostic_attempts_status_check;

alter table public.diagnostic_attempts
  add constraint diagnostic_attempts_status_check
  check (status in ('in_progress', 'completed', 'abandoned', 'suspect', 'invalid_speed_run'));

alter table public.diagnostic_attempts
  add column if not exists suspect_count int not null default 0;

create index if not exists idx_diag_attempts_flagged
  on public.diagnostic_attempts (user_id, status)
  where status in ('suspect', 'invalid_speed_run');
```

## Notes

- Written by `src/modules/diagnostic/attemptService.ts`, called from the
  diagnostic submit path in `src/routes/diagnostic.tsx` after
  `validateDiagnosticAttempt` returns its verdict — for every outcome
  (`completed`, `suspect`, `invalid_speed_run`), not only rejections.
- The write is best-effort: if this migration hasn't been applied yet,
  the insert fails silently (same fallback convention as
  `phase-3d-mri-persistence.md`) and the diagnostic flow keeps working —
  the student still sees the correct pass/reject outcome either way, this
  table is purely for admin recoverability.
- The admin console's "Flagged Attempts" screen does **not** read this
  table yet — it ships with in-memory seed data only, consistent with
  every other admin screen today. Wiring it to live Supabase data is a
  follow-up.
