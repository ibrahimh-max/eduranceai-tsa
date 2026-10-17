# Voice attempt telemetry — schema migration (NOT APPLIED)

> The SQL below now exists as an idempotent migration file,
> `supabase/migrations/202610180001_voice_attempt_telemetry.sql`. It also
> creates the table if production lacks it. **It has not been run.** Check it
> from the app with the Database check on `/diagnostics/voice`.

`recordVoiceAttempt` (`src/modules/reading/transcriptLog.ts`) writes one row per
spoken attempt into the **existing** `public.reading_unmatched_transcript_log`
table, next to the rows `recordUnmatchedTranscript` already writes. That needs
two new columns and one relaxed constraint. **This migration has not been run**
and is deliberately not placed in `supabase/migrations/` (the table itself is
only defined in `supabase/backups/pre-adaptive-2026-09-12/schema.sql`, so
whether production has it at all is unverified — see the audit, §3/§7).

Until it is applied, nothing breaks: the telemetry insert is rejected by the
database, the client pauses remote writes for 30 seconds and then tries again
(at most one failed request per 30 s; it used to switch off for the whole page
view, which hid later attempts after a single early rejection), every skip and
failure is counted on the "Last telemetry write" panel of `/diagnostics/voice`,
and the full record is still
written to the browser console as `[voice-attempt] {...}`. The server side
already logs `[voice-stt] {...}` per attempt to the function logs regardless.

## Current table (from the 2026-09-12 schema backup)

| column       | type          | notes                   |
| ------------ | ------------- | ----------------------- |
| `id`         | uuid          | primary key             |
| `item_id`    | text          |                         |
| `transcript` | text NOT NULL |                         |
| `created_at` | timestamptz   |                         |

RLS is enabled; the only policy is `reading_unmatched_transcript_insert`
(`FOR INSERT TO authenticated, anon WITH CHECK (true)`). There is no SELECT
policy, so the browser can write rows but never read them back.

## Proposed change

```sql
-- Additive. Existing rows and the existing writer are unaffected.
alter table public.reading_unmatched_transcript_log
  add column if not exists event_type text,
  add column if not exists telemetry jsonb;

-- Telemetry rows for failures that never produced a transcript have none.
alter table public.reading_unmatched_transcript_log
  alter column transcript drop not null;

-- Lets "show me every server_config failure this week" be a cheap query.
create index if not exists idx_voice_attempt_failure_class
  on public.reading_unmatched_transcript_log ((telemetry ->> 'failureClass'), created_at desc)
  where event_type = 'voice_attempt';
```

`event_type` is `'voice_attempt'` for telemetry rows and NULL for the legacy
unmatched-transcript rows.

## What a row contains (`telemetry`, schema 1)

`itemId`, `expectedAnswer`, `attemptNumber`, `outcome` (success | mismatch |
failure), `stage` (environment → permission → recorder → capture → signal →
upload → provider → match → done), `failureClass` (one of the classes in
`src/modules/voiceTutor/voiceErrors.ts`), `failureDetail`, `matched`,
`rawTranscript`, `normalizedTranscript`, `secureContext`, `permissionState`,
`mimeRequested`, `mimeCaptured`, `bytes`, `durationMs`, `peakRms`,
`audibleFrames`, `signalAnalysis`, `userAgent`, `mimeReceivedByServer`,
`extensionSent`, `providerStatus`, `providerLatencyMs`, `providerError`,
`noSpeechProb`, `avgLogprob`, `segmentCount`, `roundTripMs`, `at`.

**Never stored:** audio (no bytes, blob, or base64), the learner's id, name or
account. The write uses the same anonymous, session-less client as the existing
log, so a row cannot be linked to a learner by the app. `userAgent` is browser
and device information and `rawTranscript` is capped at 120 characters.

## Rolling back

```sql
drop index if exists public.idx_voice_attempt_failure_class;
delete from public.reading_unmatched_transcript_log where event_type = 'voice_attempt';
alter table public.reading_unmatched_transcript_log drop column if exists telemetry;
alter table public.reading_unmatched_transcript_log drop column if exists event_type;
-- Re-adding NOT NULL on transcript is only safe after the delete above.
alter table public.reading_unmatched_transcript_log alter column transcript set not null;
```
