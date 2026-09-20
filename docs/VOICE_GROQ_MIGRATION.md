# Sarvam → Groq migration, 2026-09-21

A provider swap for speech-to-text, not a redesign. Both Reading and Math
(Number Recognition & Counting) share one call site
(`src/lib/readingSpeech.functions.ts`'s `transcribeReadingAttempt`), so
one change covers both — confirmed by grepping the whole codebase for
Sarvam references before starting (see "Call sites found" below).

## Call sites found

Exactly one place ever called Sarvam's API: `transcribeReadingAttempt` in
`src/lib/readingSpeech.functions.ts`. Both `routes/reading.tsx` and
`routes/math.tsx` call this same `createServerFn` via
`useVoiceTutor().transcribe()` — Math never had its own transcription
call, by design (see `docs/MATH_NUMBER_DOMAIN.md`: `useVoiceTutor.transcribe()`
takes the transcribe function as a parameter specifically so a new domain
never needs its own copy). Everything else that mentioned "Sarvam" was a
comment or a `provider: "sarvam" | "manual"` metadata literal, not a
second call site.

## What changed

- **Endpoint**: `https://api.sarvam.ai/speech-to-text` →
  `https://api.groq.com/openai/v1/audio/transcriptions`.
- **Auth**: `api-subscription-key` header → `Authorization: Bearer <key>`
  (confirmed against Groq's own API reference, not assumed from the OpenAI
  convention it resembles).
- **Key**: `SARVAM_API_KEY` → `GROQ_API_KEY`, server-only, read via
  `process.env` in the same file, never exposed to the client. Updated in
  `.env.example` and `docs/vercel-deployment.md`.
- **Model**: `saaras:v3` → `whisper-large-v3-turbo` (Groq's low-latency
  Whisper variant — content here is single letters/numbers, so latency
  matters more than the marginal accuracy gain of the non-turbo
  `whisper-large-v3`; easy to swap if real usage shows otherwise).
- **Language**: `language_code: "en-IN"` → `language: "en"` — Groq expects
  bare ISO-639-1, confirmed against its API reference rather than reusing
  Sarvam's BCP-47-ish format unchanged.
- **Response field**: `json.transcript` → `json.text` (Groq's
  `{text, x_groq:{id}}` shape, confirmed against its docs).

## The MIME-handling lesson, applied — and found to be a *different* bug shape

The brief specifically asked not to assume Groq behaves like Sarvam here,
given the project already got burned once by exactly this kind of
assumption. Checked Groq's docs and its own reported issues (GitHub
issues against the Vercel AI SDK and other Groq clients) rather than
guessing:

- **Sarvam** validated the multipart file part's **Content-Type header**
  by exact string match — `audio/mp4;codecs=opus` was rejected even
  though bare `audio/mp4` was fine. The fix was `uploadContentType()`, an
  explicit allow-list with a safe fallback.
- **Groq validates by the FILENAME EXTENSION on the multipart part**, not
  the Content-Type header. A missing or unrecognized extension is
  rejected with `invalid_request_error`/`unsupported_audio_format`
  regardless of what Content-Type says; conversely a correct extension is
  accepted regardless of the exact Content-Type string. This is a
  different failure mode from Sarvam's, not the same one under a new
  name — an assumption that "the old fix carries over" would have been
  wrong in a new way.

What this meant for the code: `extensionFor()` (webm/wav/ogg/m4a/mp3,
unchanged from the Sarvam version) already produces exactly the
extensions Groq's docs list as accepted (`flac, mp3, mp4, mpeg, mpga, m4a,
ogg, opus, wav, webm` — every MediaRecorder output this app produces is
covered), so it was kept as-is. What was *removed*: Sarvam's
`SARVAM_ACCEPTED_CONTENT_TYPES` allow-list and its `application/octet-stream`
fallback — that machinery existed only because Sarvam's Content-Type
check was fussy; Groq doesn't have the equivalent failure mode, so keeping
that allow-list would have been dead complexity solving a problem the new
provider doesn't have. A much simpler `baseContentType()` (strip
`;codecs=...`, nothing else) replaced it.

## Neutral-failure matrix — re-verified unchanged

`ReadingTranscriptionResult`'s `errorCategory` union
(`missing_configuration | empty_audio | upstream_rejected | empty_transcript
| timeout | request_failed | null`) is untouched — every category is
generic, none named "sarvam_*", so nothing needed renaming to stay honest.
Traced each path against the new implementation:

| Scenario | Path | Outcome |
|---|---|---|
| No `GROQ_API_KEY` set | Early return before any fetch | `missing_configuration` — neutral |
| Empty/zero-byte audio | Checked before upload | `empty_audio` — neutral |
| Groq returns non-2xx | `!res.ok` | `upstream_rejected` — neutral |
| Groq returns 2xx with blank/whitespace `text` | Trimmed empty string | `empty_transcript` — neutral |
| Request exceeds 12s | `AbortSignal.timeout` → `TimeoutError`/`AbortError` | `timeout` — neutral |
| Network failure / malformed JSON | Caught in `catch` | `request_failed` — neutral |
| Mic permission denied | Unchanged — `modules/voiceTutor/useMicRecorder.ts` never reaches the server call at all in this case; `routes/reading.tsx`/`math.tsx`'s existing `!clip` branch reports a `technicalFailureReason: "microphone"` attempt | neutral, unchanged code path |

None of these paths auto-pass, none skip the explicit-action-only manual
fallback (`provider: "manual"`, unchanged), and none were touched beyond
the provider call itself. This table was built by re-reading the actual
code after the change, not carried over by assumption from the Sarvam
version.

## `provider` field — extended, not renamed

`ReadingPronunciationAttemptMetadata.provider` and
`MathAttemptMetadata.provider` were `"sarvam" | "manual"`; now
`"groq" | "sarvam" | "manual"`. `"sarvam"` is kept in the type rather than
removed — it's what every attempt recorded before 2026-09-21 actually has
stored in `learning_attempts.metadata_json`, and rewriting history to
claim those rows used Groq would be dishonest. New attempts default to
`"groq"` (`createReadingAttempt`/`createMathSpokenAttempt`'s
`input.provider ?? "groq"`). No logic anywhere branches on the literal
value beyond `=== "manual"`, so this is purely a provenance label, not a
behavior change.

## `reading_unmatched_transcript_log` / accuracy script

No schema change needed and none made: the table has no `provider`
column (`id, item_id, transcript, created_at`), so it was never
Sarvam-specific to begin with — `modules/reading/transcriptLog.ts` logs to
the exact same table under the new provider with zero code changes beyond
a stale comment. `scripts/reading-speech-accuracy.ts` still reads the same
two tables (`learning_attempts`, `reading_unmatched_transcript_log`) the
same way; its one Sarvam-specific line was a report label
("Technical failures (mic/upload/Sarvam call itself)") updated to the
generic "STT call itself" so the script's output doesn't misname the
active provider going forward. `docs/CHILD_SPEECH_RECOGNITION_SYSTEM.md`
was annotated (not rewritten) to mark its Sarvam-era claims as historical.

## Verification performed — and its real limit, stated plainly

- `tsc --noEmit` and ESLint clean on every touched file.
- Full test suite: **432/432 pass** — none of these tests exercise the
  actual network call (they were already written against the generic
  `ReadingTranscriptionResult` contract, not Sarvam specifically), so a
  green suite here was expected and is not being presented as proof the
  live Groq integration works.
- **Real human-speech verification was not performed, and this needs to
  be said plainly rather than glossed over.** Two independent blockers,
  neither fixable from inside this session:
  1. **No `GROQ_API_KEY` is configured anywhere in this environment.**
     The local `.env` has the old `SARVAM_API_KEY` but no Groq key —
     without one, every real request short-circuits to
     `missing_configuration` before ever reaching the network.
  2. **This session's browser automation has no microphone input
     capability at all**, independent of any API key — it cannot produce
     real recorded human speech, only synthetic event dispatch, which the
     brief explicitly (and correctly) rules out as a valid test. This is
     the same limitation noted in every prior voice-related round
     (`docs/VOICE_TUTOR_SYSTEM.md`'s "Verification performed" section);
     it hasn't changed with this migration.
  Static verification — types, the full test suite, a line-by-line
  re-derivation of the neutral-failure matrix above against the actual
  new code, and confirming Groq's documented format-detection behavior
  against its own docs and reported client issues rather than assuming —
  is what stands in for a live test here. **To actually close this out**:
  set a real `GROQ_API_KEY`, sign in as a real user, and speak into the
  mic on both `/reading` and `/math` — that single manual step is the one
  thing this round could not do for you.
