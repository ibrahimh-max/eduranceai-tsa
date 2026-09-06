# Adaptive Engine V1 Implementation Report

## 1. What Was Built

A deterministic shared adaptive engine now receives typed Reading and Writing attempts, updates item mastery with evidence/confidence, detects repeated known confusions, checks prerequisites, and selects the next real activity with an explainable reason. Activity completion remains separate from mastery.

## 2. Files Created

- `src/modules/adaptive/types.ts`
- `src/modules/adaptive/constants.ts`
- `src/modules/adaptive/skills.ts`
- `src/modules/adaptive/attempts.ts`
- `src/modules/adaptive/mastery.ts`
- `src/modules/adaptive/confusion.ts`
- `src/modules/adaptive/prerequisites.ts`
- `src/modules/adaptive/selector.ts`
- `src/modules/adaptive/storage.ts`
- `src/modules/adaptive/service.ts`
- `src/modules/adaptive/debug.ts`
- `src/modules/adaptive/index.ts`
- `src/modules/adaptive/mastery.test.ts`
- `src/modules/adaptive/selector.test.ts`
- `src/modules/adaptive/integrations.test.ts`
- `supabase/migrations/202609030001_adaptive_engine_v1.sql`
- `docs/ADAPTIVE_ENGINE_V1.md`
- `vitest.config.ts`

## 3. Files Modified

- Reading and Writing item types/data now carry canonical skill IDs.
- `/reading` emits unified attempts and consumes adaptive selections.
- `/writing` emits unified attempts and consumes adaptive selections.
- `WritingCanvas` reports timing and stroke count with its existing scores.
- `package.json`, `package-lock.json`, and `tsconfig.json` add the focused Vitest baseline.

## 4. Database Migrations Created

`supabase/migrations/202609030001_adaptive_engine_v1.sql` is additive and has not been applied to any remote database.

## 5. New Tables

- `learning_attempts`: immutable typed-event history with JSONB only for domain metadata.
- `student_skill_mastery`: latest item-level score, counts, confidence, and timestamps.

Legacy Reading/Writing completion tables are not modified or backfilled.

## 6. RLS Policies

Authenticated users can select only their own attempts/mastery. Direct writes and deletes are revoked. `record_learning_attempt_v1` validates `auth.uid()` and atomically writes one idempotent attempt plus its mastery state. No parent or teacher access is granted.

## 7. How Mastery Works

Mastery starts at 40 with zero confidence. Independent, retry, assisted, incorrect, fallback, unmeasured, and technical outcomes have centralized conservative effects. Assistance reduces positive evidence. Reading speed has a small bounded influence. Writing containment/coverage remain available and modestly affect strength. Technical failures and unmeasured actions do not alter mastery evidence.

## 8. How Selection Works

The selector prioritizes repeated confusion, weak current performance, unresolved prerequisites, due-review extension points, sufficient mastery, response-speed behavior, and safe progression. Every decision has a reason code and human explanation. Static order remains the universal fallback.

## 9. Reading Changes

Reading records accepted first attempts, accepted retries, mismatches, fallback completion, manual/unmeasured actions, and technical microphone/STT/encoding failure separately. It measures response time from Your Turn to result. Sarvam, matching, retry, audio, and UI behavior remain intact.

## 10. Writing Changes

Writing records every settled valid trace, not only failures. Containment, coverage, stroke count, timing, attempt number, and demonstration use are retained. The canvas algorithm, thresholds, noise filtering, pointer handling, and stroke-order-independent grading remain intact.

## 11. Existing Behaviour Preserved

- Child-facing UI and calm banners.
- Reading microphone, Sarvam, transcript matching, and Listen playback.
- Writing canvas, Show Me animation, scoring, noise rejection, and legacy failure telemetry.
- Local completion indicators and existing progress-table mirrors.
- Two-attempt support and never-block advancement.
- Manual Next as an explicit static-order escape hatch.

## 12. Tests Added

Focused tests cover mastery deltas/clamping, technical/fallback neutrality, writing score quality, weak-skill revisit, strong advancement, prerequisite blocking, discrimination priority, Rohan's no-activity content gap, static fallback, and all required Reading/Writing outcome mappings.

## 13. Validation Results

- `npm test`: passed — 3 test files, 22 tests.
- `npx tsc --noEmit`: passed.
- ESLint on all touched TypeScript/TSX files plus `vitest.config.ts`: passed.
- `npm run build`: passed for the client and SSR bundles. Existing Vite warnings remain for the redundant `vite-tsconfig-paths` plugin and large generated chunks.
- Reading audio manifest validation: passed — all 61 referenced clips are present.
- Browser smoke test: the local app booted successfully; `/reading` and `/writing` both reached the expected authentication boundary and redirected to `/login` with their return paths intact. Lesson interaction could not be exercised because no test account credentials were provided.
- `npm audit`: 8 existing/transitive findings (3 moderate, 5 high, 0 critical). No automatic dependency upgrades were applied because they are outside this feature's scope and may be breaking.

## 14. Known Limitations

- Database schema and RLS cannot be verified remotely until the migration is reviewed/applied.
- Authenticated browser flows still need a staging/test-account smoke test after the migration is applied.
- Simultaneous cross-device writes use timestamp-based latest-state reconciliation.
- Writing speed is recorded but deliberately disabled as a mastery input.
- There is no server-side attempt replay/recalculation endpoint in V1.
- The local outbox depends on browser localStorage.

## 15. Content Gaps

- No real discrimination activity exists for B/D, B/P, or M/N.
- No lowercase Reading/Writing content exists.
- No Writing prerequisite graph exists.
- No early Mathematics activities are added in this task.

## 16. Migration/Application Instructions

1. Review `supabase/migrations/202609030001_adaptive_engine_v1.sql` against the live project's existing names and grants.
2. Apply it separately with the team's normal Supabase migration workflow (for example, Supabase CLI database push after linking to the intended project).
3. Do not manually backfill legacy completion rows as mastery.
4. Regenerate Supabase database types after applying the migration if generated types are introduced later. This repository currently has no generated database type file.
5. Verify authenticated SELECT and RPC behavior in a staging account before production rollout.

Until the migration is applied, Reading and Writing continue through local adaptive state and static fallback; remote adaptive writes remain queued.

## 17. What Must Be Built Next

- Staging migration/RLS verification and multi-device conflict tests.
- Real discrimination activities for validated confusion pairs.
- A canonical curriculum/skill catalog beyond the current in-code registries.
- Server-authoritative mastery replay/versioning if scoring rules change.
- Parent/teacher relationship tables and read policies before reporting UI.
- Calibrated spacing/decay rules using observed longitudinal data.
