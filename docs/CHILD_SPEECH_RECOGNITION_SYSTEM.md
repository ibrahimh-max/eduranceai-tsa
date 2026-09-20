# Child Speech Recognition System — honest state, as of 2026-09-16

The original handover left this at "partial." This document says plainly
what's actually true today: what's proven, what's measured, and what's
still unknown. It is not a reliability rating, and it makes no claim this
system doesn't earn.

> **2026-09-21 update**: the STT provider changed from Sarvam to Groq
> (Whisper). The MIME-bug section below is kept as an accurate historical
> record of what actually happened under Sarvam — it is not a claim about
> Groq, which has its own different content-negotiation behavior (see
> `src/lib/readingSpeech.functions.ts`'s current header comment). The
> "proven end-to-end" and real-speech verification claims were re-checked
> against Groq this round; see `docs/VOICE_GROQ_MIGRATION.md` for that
> round's findings rather than assuming this section still applies
> verbatim to the current provider.

## What's proven (as of the original Sarvam integration)

- **The Sarvam integration worked end-to-end.** Record → encode → upload →
  transcribe → match against the target letter/word was a real, complete
  path (`modules/voiceTutor/`, `src/lib/readingSpeech.functions.ts`,
  `modules/reading/matching.ts`), exercised by 23 passing UI tests in
  `tests/simple-literacy.test.tsx` and confirmed live in earlier manual
  testing this project. See `docs/VOICE_GROQ_MIGRATION.md` for the current
  provider's equivalent verification.
- **Neutral-failure handling is correct.** No path in this system can make
  a child feel like they got something "wrong" because of a technical
  problem: missing API key, empty/silent audio, upstream rejection, empty
  transcript, timeout, and network failure all resolve to the same neutral
  "try again / continue without a speech check" outcome
  (`src/lib/readingSpeech.functions.ts`'s `errorCategory` values,
  `modules/reading/speechEvidence.ts`'s `evaluateSpeech`). This is verified
  by dedicated tests, not just asserted.
- **The MIME bug is fixed.** Chromium's `MediaRecorder` always appends a
  `;codecs=...` parameter Sarvam's own upload-format allow-list doesn't
  recognise (e.g. `audio/mp4;codecs=opus` was rejected even though bare
  `audio/mp4` is accepted and the bytes decode fine). Fixed 2026-09-15
  (`d66e3b5`, `uploadContentType()` in `src/lib/readingSpeech.functions.ts`)
  by matching against the base MIME type and falling back to
  `application/octet-stream` for anything unrecognised. Before this fix,
  any Chromium user's real speech attempts were being silently rejected by
  Sarvam as a technical failure — not a recognition-accuracy problem, an
  upload-format bug that made the pipeline appear worse than the
  recognition itself actually was.

## What's measured

**Nothing yet, and this section says so rather than guessing.**

The fix shipped less than a day before this document was written. There
has not been enough real usage since then for `reading_unmatched_transcript_log`
or `learning_attempts` to say anything meaningful about accuracy — and this
investigation could not query the production database directly in any
case (no database credentials are available in this environment; the
tables' own RLS policies also correctly refuse to expose this data to the
app's normal client key — see "Why an admin script, not a query here"
below).

Separately, and worth stating plainly: `reading_unmatched_transcript_log`
**cannot support an accuracy figure by itself even with data**, no matter
how much accumulates. It only logs *non-matches* (see its own header
comment) — it has a numerator (mismatches) with no denominator (total
attempts). A real accuracy figure needs `learning_attempts` (which records
every attempt, matched or not) as the denominator. The script below
(`scripts/reading-speech-accuracy.ts`) queries both, for exactly this
reason.

**Action for whoever picks this up next**: run
`node scripts/reading-speech-accuracy.ts` (see below) once a real
week or two of post-fix usage has accumulated, and replace this section
with the real numbers. Until then, no percentage belongs in this document
or anywhere parent/teacher-facing.

## What's still unknown

- **Single-phoneme / isolated-letter accuracy.** A 5-year-old saying a
  single letter ("B") is a much harder STT case than a full word — short,
  low-information audio, no language-model context to lean on. Nothing in
  this codebase has measured whether Sarvam's isolated-letter accuracy
  differs meaningfully from its word-level accuracy.
- **Performance across accents.** `language_code: "en-IN"` is hardcoded
  (`src/lib/readingSpeech.functions.ts`); there is no data on whether
  recognition quality holds steady across the range of accents actual
  users have.
- **Performance in noisy/real classroom conditions.** All testing to date
  has been in quiet, controlled conditions. The mic-capture layer has a
  silence/mute gate (`modules/voiceTutor/audioSignal.ts`) but no evidence
  either way on recognition quality once background noise (other children,
  a TV, a fan) is actually present.

## Not built here (by design)

- **No confidence score or reliability rating UI.** This system's job
  right now is honest documentation of state, not a new user-facing
  capability. Nothing here changes what a parent, teacher, or child sees.
- **No new speech vendor evaluation beyond the 2026-09-21 Groq migration.**
  That move (see `docs/VOICE_GROQ_MIGRATION.md`) was an explicit, separate
  request, not a comparative vendor evaluation — no accuracy comparison
  between Sarvam and Groq was performed.
- **No claim of coverage beyond Reading.** Writing has no speech
  recognition today; nothing in this document should be read as describing
  Writing.

## Why an admin script, not a query in this document

An accuracy figure computed from real usage is legitimate internal
tooling — a script an admin runs, not something surfaced to a parent or
teacher. `scripts/reading-speech-accuracy.ts` (added alongside this
document) does exactly that: it reads `learning_attempts` (the full
attempt ledger — has both matches and non-matches) and
`reading_unmatched_transcript_log` (the specific mismatched transcripts,
for vocabulary-tuning purposes), and prints a plain-text report. It
requires `SUPABASE_SERVICE_ROLE_KEY` (see `.env.example`) because both
tables' RLS policies correctly restrict normal reads (per-owner for
`learning_attempts`, insert-only with no select policy at all for
`reading_unmatched_transcript_log`) — an aggregate, cross-user report is
an admin operation, not something the running app itself ever does.
