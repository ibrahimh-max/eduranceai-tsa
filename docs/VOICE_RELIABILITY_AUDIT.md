# Voice reliability audit — speech, voice and lesson flow

Branch `feature/voice-reliability-audit`, from `main` at `e26a46b` (PR #40).
Scope: find the exact production failure points. **No learning logic, mastery,
scoring, adaptive behaviour or state machine was changed.** The only code changes
are additive instrumentation (§B) and one deliberately failing test (§C).

Evidence labels used throughout:

- **Confirmed** — read in code, or observed by running it (headless Chrome with
  a fake microphone, or a unit test).
- **Inferred** — follows from the code but was not observed.
- **Unverified** — cannot be known from this repository or this machine.

Line numbers are for this branch. Files that the instrumentation touched are
marked (+) because their line numbers moved by the additions.

---

## 1. The speech path, stage by stage

Every place a failure is swallowed or collapsed into a generic outcome is marked
**⚠ swallowed**. Before this branch, none of them was distinguishable in
production.

| # | Stage | Where | What happens | Failure handling |
|---|-------|-------|--------------|------------------|
| 1 | Support check | `useMicRecorder.ts:108-111` (+) | `supported` = `navigator.mediaDevices.getUserMedia` and `MediaRecorder` exist. Plain HTTP makes `mediaDevices` undefined, so this is also the secure-context check. | **⚠ swallowed.** `supported:false` → `record()` returns `null` (`:138-142`). The route then shows the generic retry banner; `showManualFallback` is true once `!voice.supported` (`reading.tsx` `showManualFallback`). No message says "needs HTTPS" vs "browser can't record". |
| 2 | Permission | `useMicRecorder.ts:157-169` | `getUserMedia({audio:true})` raced against `withSpeechTimeout` (15 s, `speechTimeout.ts:8-17`). | **⚠ swallowed.** Denied, no device, device busy, and "prompt never answered within 15 s" all throw into the one `catch` (`:338-347`) and return `null`. A grant that arrives after the 15 s is stopped immediately (`:162-166`). |
| 3 | Recorder start | `useMicRecorder.ts:195-206`, `:295` | `new MediaRecorder(stream, {mimeType})`, `ondataavailable` collects chunks, `start()`. MIME chosen by `pickMimeType()` (`:52`). | **⚠ swallowed.** A constructor/`start()` throw lands in the same `catch` → `null`. `recorder.onerror` → `finish(null)`. |
| 4 | Capture | `useMicRecorder.ts:300-304` | Fixed `MAX_RECORD_MS = 4500` (`:20`). No end-of-speech detection; a timer stops the recorder. | Not a failure, but a design limit — see ranked cause 4. |
| 5 | Stop + silence gate | `useMicRecorder.ts:218-264` | `onstop` builds the `Blob`, runs `classifyRecordingSignal` (`audioSignal.ts:29-40`): `empty` (no chunks), `muted` (track unhealthy), `silent` (analyser ran and heard no frame ≥ RMS 0.002, `audioSignal.ts:5`), else `usable`. | **⚠ swallowed.** Any non-`usable` result → `finish(null)` (`:260-264`). `empty`, `muted`, `silent` all look identical to the caller. Web Audio failing to start is *not* a failure (`:326-333`): the clip is kept and STT decides. |
| 6 | Encode + upload | `useVoiceTutor.ts` `transcribe` → `audioEncoding.ts:8-21` | `FileReader` → base64, then the server function via `useServerFn`, raced against 15 s. | **⚠ swallowed.** A thrown error (network, 4xx/5xx from the function, timeout) goes to `reading.tsx:574` `catch`, which reports `technicalFailureReason:"unknown"` and the generic banner. Timeout and offline are not distinguished. |
| 7 | Server function | `readingSpeech.functions.ts:99-184` (+) | Validates input (zod), reads `GROQ_API_KEY` (`:120`), builds multipart (`:129-140`), `fetch` to Groq with `AbortSignal.timeout(12000)` (`:143-148`). | Returns `{transcript:null, errorCategory}` instead of throwing: `missing_configuration` (`:121`), `empty_audio`, `upstream_rejected` (`!res.ok`, `:155`), `empty_transcript`, `timeout`, `request_failed`. The category is **⚠ swallowed one hop later** — the route only logs it in dev (`debugReadingSpeech`) and treats every one as `technical_failure`. Before this branch the server also logged nothing, so a missing key or a 401 left no trace anywhere. |
| 8 | STT provider | Groq `whisper-large-v3-turbo`, `language=en`, no `prompt` | Format is inferred from the **filename extension** (`extensionFor`, `:70-76`), not the Content-Type. | An HTTP rejection is mapped to `upstream_rejected` and the response body (the only thing that says *why*: bad key, rate limit, bad format) was discarded. Now captured as `providerError`. |
| 9 | Normalise | `matching.ts:8-12` | lower-case, strip everything that is not `[a-z0-9]`. So `"A."` → `"a"`. | A transcript with no letter or digit (`"..."`) is `technical_failure` (`speechEvidence.ts:10-12`) and indistinguishable from a network error to the learner. |
| 10 | Match | `matching.ts:37-39`, `:50-62` | Exact match against normalised aliases, else edit distance ≤ tolerance. **Tolerance is 0 for any target of length ≤ 2.** | A wrong-but-plausible transcript (`"hey"`, `"eh"`, `"ay"` for A) is a plain mismatch → counts as a genuine wrong answer. |
| 11 | UI state | `reading.tsx:405-430` (no clip), `:468-484` (technical failure), `:574-605` (throw), `:533` (2nd miss → say-it-together) | `reportTechnicalFailure` (`:360-370`) sets banner "I couldn't hear you. Let's try again." and `technicalFailureStreak+1`. | **⚠ swallowed.** Every row above except a real mismatch ends in the same banner. The manual fallback only appears at streak ≥ 2 or when the browser can't record. |

**The central finding:** stages 1-8 can each fail for a different reason, and
the learner-facing result, the stored attempt (`technicalFailureReason` is only
`microphone` / `transcription` / `unknown`) and the logs were identical for all
of them.

---

## 2. Are the MIME-parameter fix and the `audio/wav` removal on `main` and in the deployed build?

**On `main`: confirmed.**

| Change | Commit | Date | Ancestor of `origin/main` |
|--------|--------|------|---------------------------|
| Strip `;codecs=…` from the multipart Content-Type; remove `audio/wav` from the recorder's preference list | `d66e3b5` | 2026-09-15 | yes |
| Move to Groq; Content-Type kept as `baseContentType()` (`readingSpeech.functions.ts:82-84`); format keyed on extension | `f486a99` | 2026-09-21 | yes |

(`git merge-base --is-ancestor d66e3b5 origin/main` and the same for `f486a99`
both succeed.) Current preference order is
`audio/ogg;codecs=opus`, `audio/mp4`, `audio/webm;codecs=opus`, `audio/webm`
(`useMicRecorder.ts:28-33`); `audio/wav` is absent.

**In the build that deploys: unverified from here.** The Vercel project's
Production branch is `main` (`docs/vercel-deployment.md`), so a deployment of
`main` includes both. Whether the *currently live* deployment is on a recent
`main` commit cannot be read from the repo. `GET /api/health/voice` (new, §B1)
returns `commitSha` from `VERCEL_GIT_COMMIT_SHA`; one request against the live
URL settles it.

**A consequence worth knowing (confirmed):** headless Chrome 155 reports
`isTypeSupported` → `audio/mp4 = true`, `audio/webm;codecs=opus = true`,
`audio/ogg;codecs=opus = false`, `audio/wav = false`. Because `audio/mp4` comes
before `webm` in the list, **current Chrome records fragmented AAC in an MP4
container, not webm**, and Safari does the same. The server then sends it to
Groq as `attempt.m4a`. That is a format Groq lists as supported, and the
earlier end-to-end harness transcribed correctly, but which container that run
used was not logged. Per-attempt telemetry now records `mimeCaptured` and
`providerError`, so this stops being a question.

---

## 3. Environment variables vs. what a Vercel deployment needs

Names only. "Runtime" = read by code that runs in the deployed app.

| Variable | Read at | Needed for | Required on Vercel? | Seen in the Vercel project (2026-10-17, names only) |
|----------|---------|-----------|---------------------|-----------------------------------------------------|
| `GROQ_API_KEY` | `readingSpeech.functions.ts:120` (server) | All speech-to-text (Reading, Math) | **Yes — hard dependency.** Absent ⇒ every attempt is `missing_configuration`. | Present, **Production scope only**, Sensitive |
| `LOVABLE_API_KEY` | `lesson.functions.ts:100`, `doubt.functions.ts:56` (server) | AI lesson / doubt generation (not the literacy flow) | Yes for those features | **Absent** |
| `VITE_SUPABASE_URL` | `integrations/supabase/client.ts:13` (build) | Supabase project URL | No — a hard-coded fallback exists (`client.ts:14`) | Absent (fallback in use) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `client.ts:16` (build) | Supabase anon key | No — hard-coded fallback (`client.ts:17`) | Absent (fallback in use) |
| `VERCEL_GIT_COMMIT_SHA` | `lib/voiceHealth.ts` (server, new) | Commit SHA in the health endpoint | Provided automatically by Vercel when "Automatically expose System Environment Variables" is on (the default) | n/a |
| `ELEVENLABS_API_KEY` | `scripts/generate-audio.ts:32`; presence-only in `voiceHealth.ts` | Offline clip generation | **No** — never needed at runtime; MP3s are pre-generated into `public/audio` | Absent (correct) |
| `ELEVENLABS_VOICE_ID` | `scripts/generate-audio.ts:33` | Offline only | No | Absent |
| `SUPABASE_SERVICE_ROLE_KEY` | `scripts/reading-speech-accuracy.ts` | Offline analysis script only | No | Absent |
| `VITE_ENABLE_VOICE_DIAGNOSTICS` | `routes/diagnostics.voice.tsx` (build, new) | Opt-in self-test page | No; leave unset for normal prod | n/a |
| `SARVAM_API_KEY` | not read by any code (`.env.example`: "no code reads that variable anymore") | — | No | Present (stale; harmless) |

Two things in that table matter:

1. **`GROQ_API_KEY` is Production-scoped.** Any Vercel **Preview** deployment
   (every PR, every non-`main` branch) has no key. On those URLs every spoken
   attempt returns `missing_configuration` and the learner sees "I couldn't
   hear you" — confirmed mechanism, see ranked cause 1.
2. The ElevenLabs key is a red herring for runtime. Audio problems come from
   missing/failed MP3s and the browser-TTS fallback (§4), not from that key.

### Runtime, region and limits

| Item | Value | Evidence |
|------|-------|----------|
| Serverless runtime | Node.js 24 (`nodejs24.x`), streaming function via Nitro (`node-server` preset) | `docs/vercel-deployment.md`; build output |
| Framework preset | `tanstack-start` | `vercel.json` (the only setting in it) |
| Region | **Unverified.** `vercel.json` sets no `regions`, so the project/team default applies (Vercel's default is `iad1`, Washington D.C.). Learners are in India (`en-IN` voice). | no config in repo |
| Max duration | **Unverified.** No `maxDuration` in `vercel.json` or Nitro config. The plan/Fluid-Compute default applies. | no config in repo |
| Request body | Vercel's documented function limit is **4.5 MB**. A 4.5 s clip is roughly 20-60 KB, ~30-80 KB as base64 — about 1-2 % of the limit. Not a plausible failure. The recorder cap (`MAX_RECORD_MS`) bounds it. | `useMicRecorder.ts:20`; Vercel docs (not re-verified here) |
| Timeouts in our code | client 15 s (`speechTimeout.ts`), Groq fetch 12 s (`readingSpeech.functions.ts:147`), permission prompt 15 s | code |

The region/duration rows need a look at the Vercel dashboard (Project →
Settings → Functions). Region only affects latency (Mumbai → Washington adds
roughly 250 ms per round trip), not correctness.

---

## 4. Every path that can call `speechSynthesis` for an Edu line

`speechSynthesis` is reached through exactly one wrapper, `speak()`
(`modules/voiceTutor/speak.ts:14`; lang `en-IN`, rate 0.85, pitch 1.05). The
paths into it:

| Path | Trigger | Edu line? |
|------|---------|-----------|
| `browserTeacherAudio.play` (`edu/dialogue/useTeacherDialogue.ts:11`) | `entry.clipExists ? playClip(id) : speak(entry.text)` | Yes — the main teacher path |
| `teacherController.ts:82` | A line carrying a personalised `spokenText` is rewritten with `clipExists:false`, so it **always** goes to `speak()` | **Yes — every name-bearing line** |
| `playClip` (`audio/player.ts:41-47`) | Falls back to `speak(clip.text)` when `clip.available === false`, or when the MP3 fails to load/play | Yes, for any teacher line whose file errors |
| `speakWithFallback` (`speak.ts:69-86`, via `useVoiceTutor`) | "Say it together" fallback; speaks `fallbackText` if the audio file errors | Item audio, not a dialogue line |
| `components/teaching/VoiceTutor.tsx`, `modules/teaching/**` | Separate legacy lesson players with their own `speechSynthesis` calls | Not the literacy Edu |

### Dialogue lines: name placeholders and clip coverage

- `src/data/edu/dialogue.json` has **61 lines and none contains a name
  placeholder** (checked by script). Names are never in the JSON bank.
- **60 of 61 are played as clips** (`available` not false, MP3 present under
  `public/audio/`). The exception is **`edu.demonstration.writing.01`**
  ("Watch me trace it first.", `available:false`, `dialogue.json:247-253`),
  which is spoken by browser TTS (Writing only).
- Name-bearing lines are generated in `modules/edu/personalization/copy.ts`
  and are **never** clips, by construction (a clip cannot contain a name):

| Moment | Template (`copy.ts`) | Audio clip? |
|--------|----------------------|-------------|
| New learner, per stage | `Hi ${n}! I'm Edu. Let's get started.` / `Hi ${n}, I'm Edu. Let's get started.` / `Hi ${n}. I'm Edu. Let's get to work.` / `Hi ${n}! I'm Edu. Let's learn together.` (`:29-55`) | **No — browser TTS** |
| Returning learner | `Welcome back, ${n}.` / `Welcome back, ${n}!` + optional ` Let's continue with ${noun}.` (`:71-98`) | **No — browser TTS** |
| Milestone | `Nice work, ${n}. You're getting stronger at this.` / `…building real skill here.` / `Good work, ${n}. That's solid progress.` / `Nice work, ${n}! …` (`:101-127`) | **No — browser TTS** |

  Each has a no-name variant (`withName(name, named, plain)`, `:22-23`) that is
  also not a clip (only the personalised sentence is routed through `spokenText`).

**Consequence (confirmed by the Chrome run):** at lesson start the browser
spoke `"Hi Ria! I'm Edu. Let's learn together."` through `speechSynthesis`
(en-IN). Voice quality, availability (iOS/Android without an en-IN voice) and
the first-use `getVoices()` delay therefore vary by device for the most
emotionally important lines.

---

## 5. How `complete` is triggered; letter order; skill-graph clusters; lesson units

### `complete`

`reading.tsx:721-725`:

```ts
const finishedThisSession = sessionLog.length;
const lessonComplete =
  finishedThisSession > 0 &&
  finishedThisSession % LESSON_LENGTH === 0 &&
  acknowledgedSteps !== finishedThisSession;
```

- `LESSON_LENGTH = 4` (`reading.tsx:105`). `sessionLog` is **in-memory
  component state** — it resets on reload, so "complete" counts attempts
  finished *this page load*, not curriculum progress.
- It is purely a counter: the Reading route can say "lesson complete" after any
  four finished items regardless of which items they were.
- It feeds `phase = "complete"` first in the precedence (`reading.tsx:744-745`)
  and the `lesson_completed` / `milestone` teacher events (`:778-786`). Every
  8th item is a `milestone`.
- Findings from the earlier flow audit that still stand: Writing never reaches
  a completion state of its own, and the name milestone is gated once per
  session by `sessionGuard.ts`.

### Letter order (confirmed by dumping `getReadingItems()`; 121 items)

`order` 10…260 `letter-a … letter-z` (strict A→Z, step 10); 270-520
`lowercase-a … z`; 530-620 `number-0 … 9`; 630-880 `sound-a … z`; 900-1040
`blend-cat, sun, dog, hat, pig, bus, cup, box, red, hen, log, mat, run, bag,
fan`; 1050-1190 `word-…` (same 15); 1200-1230 four sentences. Stage order is
`letter → number → sound → blend → word → sentence`
(`reading/index.ts:18-25`) with items sorted by `order` (`:31-36`). The
"lowercase" items are interleaved by `order` after the uppercase block.

### Skill-graph clusters

`buildReadingPrerequisites` (`adaptive/skillGraphRegistry.ts:8-31`): 86 of the
121 items carry prerequisites.

- **lowercase-X ← uppercase-X** (`reading.letter.uppercase.X`).
- **word/blend ← its distinct letters** (derived from the label when not
  authored, `:19-29`).
- **sentence ← its word(s)** (e.g. `sentence-a-pig-is-big` → `reading.word.cvc.pig`).
- **Discrimination clusters** (`adaptive/discrimination.ts:18-80`):
  `reading.discrimination.b_d.01/.02`, `b_p.01/.02`, `m_n.01/.02`. Candidates of
  `kind:"discrimination"` are interleaved by the adaptive selector, and
  `reading.tsx` branches on that kind (`:206`).

### Three lesson-unit structures that exist in the code

1. **Flat sequential list presented in fours.** One continuous 121-item
   progression; the "lesson" is just 4 consecutive finished items
   (`LESSON_LENGTH`, above). No unit has a goal or an assessment.
2. **Prerequisite graph.** Lowercase gates on uppercase, words on letters,
   sentences on words (`skillGraphRegistry.ts`). This is the only real
   curricular structure, and it is invisible in the UI.
3. **Discrimination units.** Six paired contrast activities (b/d, b/p, m/n),
   a different interaction (choose, not speak), injected by the selector.

---

## 6. The replay guard — every state that renders replay, and whether its handler runs

All three controls call the same handler, `handleListen` (`reading.tsx:372`),
which begins `if (!currentItem || busy) return;`. Which control shows in which
phase is `PrimaryInteractionArea.tsx:150-171` and `:185-198`; the phase itself
is derived at `reading.tsx:744-754`.

| Phase | Control rendered | `busy` in that phase | Handler runs? | Test |
|-------|------------------|----------------------|---------------|------|
| `intro` | primary **"Listen"** (`:185-198`) | false | ✅ yes | passes |
| `ready` | **"Hear it again"** (`:151-155`) | false | ✅ yes | passes |
| `incorrect` | **"Listen again"** (`:156-160`) | false | ✅ yes | passes |
| `remediation` ("say it together") | **"Hear it again"** (`:151-155`) | **true** (`sayItTogetherAndAdvance` → `setBusy(true)`, `reading.tsx:345`; phase rule `:747` returns `remediation` only when `busy`) | ❌ **no — silently ignored** | **FAILS** |
| `technical-failure` | none (fallback link only when `showManualFallback`) | false | n/a | — |
| `listening` / `processing` / `listen` (prompt playing) / `correct` / `complete` | none / status only | — | n/a | — |

So there is exactly one inconsistency: **the replay control is drawn in
`remediation`, where its handler is guarded off by the very flag that defines
that state.** The learner sees a tappable "Hear it again", taps it, and nothing
happens — in the state reached after two wrong answers, i.e. precisely when
they need to hear the item most. Confirmed by the earlier browser run (zero
audio events in remediation vs. `audio.play letter-a.mp3` + `ended` in `ready`)
and by the new test (§C).

`math.tsx` renders the same shared `PrimaryInteractionArea` with the same
`if (!currentItem || busy) return;` guard (`math.tsx:318`); the new test covers
Reading only, so Math is the same pattern but **not separately proven**.

---

## B. Instrumentation added (all additive)

### B1. `GET /api/health/voice`

`src/routes/api.health.voice.ts` → `src/lib/voiceHealth.ts`. Returns only:

```json
{ "sttKeyPresent": true, "elevenLabsKeyPresent": false,
  "providerReachable": true, "commitSha": "abc1234…" }
```

`providerReachable` is a real authenticated `GET /openai/v1/models` call to Groq
with a 4 s timeout (non-billable). No key value, length, prefix, or error text is
ever returned. The unit test asserts the serialised output does not contain the
key.

### B2. Per-attempt telemetry

`voiceTelemetry.ts` builds one record per attempt; `reportVoiceAttempt`
(`reading/transcriptLog.ts`) ships it. Fields: stage reached, mime requested and
captured, mime and extension seen by the server, bytes, duration, peak RMS and
audible-frame count, user agent, provider HTTP status and latency, a distinct
failure class, raw and normalised transcript, expected answer, matched flag,
client round-trip time.

- **Never stored:** audio, a learner id or name. Transcript capped at 120
  characters. A unit test asserts no audio/identity-shaped keys exist.
- Wired into both `reading.tsx` and `math.tsx` at the three exits of
  `handleYourTurn` (no clip / transcription result / thrown). Behaviour and
  return values are unchanged; the call cannot throw or be awaited.
- Sinks: browser console `[voice-attempt]`; server log `[voice-stt]` (one JSON
  line per call, in Vercel function logs; failures under `[voice-stt-failure]`,
  see §7a); and the existing transcript-log table
  once the migration in `docs/VOICE_TELEMETRY_MIGRATION.md` is applied.
  **The migration is not applied.** Until then the remote insert is rejected
  and writes pause for 30 s before retrying (originally: switched off for the
  page view -- changed on `feature/voice-ux-fixes`; see the "Last telemetry
  write" panel on `/diagnostics/voice`).
- Server function now returns an optional `diagnostics` object (provider
  status, latency, bytes, mime received, extension sent, provider error code).

### B3. Client error classes

`src/modules/voiceTutor/voiceErrors.ts` — the twelve requested
(`permission_denied`, `no_device`, `insecure_context`, `recorder_unsupported`,
`silence`, `too_short`, `network`, `server_config`, `provider_rejected`,
`provider_timeout`, `no_speech`, `mismatch`) plus five the code can genuinely
tell apart: `permission_timeout`, `device_busy`, `recorder_error`, `cancelled`,
`unknown`. The recorder records its class and the stage it reached in
`lastCapture()` at every exit. `record()`'s return value is unchanged
(`RecordedClip | null`).

Deliberately **not** done: surfacing these classes to the child. Learner-facing
copy is a product decision and would change the UX; the classes are available
via `voice.lastCapture()` when that decision is made.

### B4. `/diagnostics/voice`

`routes/diagnostics.voice.tsx` → `VoiceSelfTest.tsx` / `selfTest.ts`. Gated:
available in dev, and in a deployment only when
`VITE_ENABLE_VOICE_DIAGNOSTICS=true` at build time; otherwise it 404s. One
button runs the real path on the real device: secure context → APIs → device
count → health endpoint → permission → capture → signal → STT → match, with a
PASS/FAIL/— row and the reason for each. It writes nothing and touches no lesson
state.

---

## C. Proof of the replay bug

`tests/simple-literacy.test.tsx`, `describe("replay control works in every state
that renders it")` — one case per state (intro, ready, incorrect, remediation);
each reaches the state through the real UI, clicks the replay control, and
asserts the item's audio was requested exactly once more. Result today:
**3 pass, `remediation` fails** (`expected 2 to be 3`). Not fixed, as instructed.

Also: the existing `reading/transcriptLog` mock in that file now exports
`reportVoiceAttempt` (a one-line addition needed because the route calls it).

---

## 7. Ranked most-likely production failure causes

Ranked by (likelihood that it is hurting real users) × (how badly), with the
strength of the evidence stated honestly. The honest summary: **the first two
are configuration and design facts we can see; nothing in this repository can
tell us which one a given user actually hit — that is exactly what the new
telemetry will answer.**

1. **No `GROQ_API_KEY` in the environment being tested (any Preview URL).**
   *Evidence — confirmed mechanism, scope confirmed, impact inferred.* The key
   exists only for the **Production** scope (`vercel env ls`). On a Preview
   deployment `process.env.GROQ_API_KEY` is empty →
   `errorCategory:"missing_configuration"` (`readingSpeech.functions.ts:121`)
   → `technical_failure` → "I couldn't hear you". Before this branch that
   category was not logged anywhere. Also, as recently as 2026-09-08 the
   project had *zero* variables. `/api/health/voice` reports it in one request.
2. **Whisper on isolated single letters with zero fuzzy tolerance.**
   *Evidence — design confirmed, real-child frequency unobserved.* STT gets no
   `prompt`/hint (`readingSpeech.functions.ts:129-140`); for targets of length
   ≤ 2 the matcher accepts only exact normalised aliases
   (`matching.ts:37-39`). A child saying "A" can come back as "eh", "hey", "ay"
   or "a." The last is fine (normalised to `a`); the others are a *wrong
   answer*, spend one of the two attempts, and after the second the lesson
   says it "together". Controlled harness runs transcribed clean speech
   correctly (`A`→`A`, `B`→`B.`), so this is about messy real speech. The
   telemetry's `rawTranscript` vs `expectedAnswer` is the direct measure.
3. **Every distinct failure looks the same.** *Confirmed.* Permission denied,
   insecure origin, no mic, a busy mic, a muted tab, silence, an unanswered
   prompt, a 401, a timeout and offline all produce `null`/`technical_failure`
   and one banner (§1). It does not cause failures — it hides all of them, and
   is why the previous audit could only find "plumbing works locally". Fixed
   for diagnosis by §B2/B3; left unchanged for the learner.
4. **Fixed 4.5 s window with no end-of-speech detection, and a 15 s permission
   race.** *Confirmed in code, impact inferred.* The recorder always runs the
   full 4.5 s (`MAX_RECORD_MS`), so a hesitant child who starts late, or a
   slow first-time permission prompt (15 s timeout, then the grant is
   discarded, `useMicRecorder.ts:162-166`) produces silence/null. The silence
   gate (`MIN_AUDIBLE_RMS = 0.002`) can also reject a quiet child on a
   low-gain mic as `silent`.
5. **Container/format risk on current Chrome and Safari.** *Confirmed that
   Chrome picks `audio/mp4`; whether Groq always decodes MediaRecorder's
   fragmented MP4 is unverified.* Worked in the local harness; a provider-side
   decode failure would surface as `upstream_rejected` with a `providerError`
   code the telemetry now captures.
6. **Dead "Hear it again" in the say-it-together state.** *Confirmed and
   reproduced by test.* Not a speech failure, but a flow failure that hits
   exactly the learners who are struggling, and reads as "the app is broken".
7. **Edu's name lines depend on device TTS.** *Confirmed.* All personalised
   greetings/milestones and one dialogue line are browser speech, not clips
   (§4); quality and availability vary by device, and iOS needs a user gesture.
8. **Unknowns we could not close from here.** The live deployment's commit
   (`commitSha` answers it); whether the transcript-log table even exists in
   production (it is defined only in a schema *backup*, not in migrations); the
   Vercel region and max duration (§3).

## 7a. Addendum — server logging, Whisper confidence, and what counts as a learning attempt

### Server-side failure logging (`readingSpeech.functions.ts`)

Every call now emits exactly one line. A **failure** goes to `console.error`
under the tag `[voice-stt-failure]`; a success goes to `console.log` under
`[voice-stt]`. Both are JSON:
`{ ok, category, httpStatus, transcriptLength, providerStatus, providerLatencyMs,
audioBytes, mimeReceived, extensionSent, providerError, noSpeechProb, avgLogprob,
segmentCount, at }`. `httpStatus` is Groq's status (null when no response was
received, e.g. a missing key, a timeout or a network error); `providerError` is
Groq's error `code`/`type` when it rejected. A test asserts that the key, the
base64 audio and the transcript text never appear in any log line.

### `verbose_json` and no-speech probability

The request now asks for `response_format=verbose_json` (a superset of `json`;
`text` is unchanged). From its `segments` we record, **for diagnosis only**:
`noSpeechProb` (highest per-segment value), `avgLogprob` (lowest per-segment
value) and `segmentCount`. They flow into `diagnostics`, the `[voice-stt]` log
line and the attempt telemetry. Nothing reads them to make a decision.
`verbose_json` on Groq's `whisper-large-v3-turbo` returning these fields is
taken from Groq's API documentation; it was **not** exercised against the live
API from here (no key on this machine), so the first real attempts after deploy
will confirm the field names — a body without them simply yields nulls.

### Is a wrong or empty transcript recorded as a real learning attempt?

Confirmed by code and by a test that runs the real evaluator, attempt factory,
evidence classifier and mastery update with no mocks
(`tests/voice-reliability.test.ts`, last `describe`).

| Transcript | Stored as | Measured? | Mastery / confusion / review | Counts as a "real" attempt? |
|------------|-----------|-----------|------------------------------|-----------------------------|
| `null`, `""`, whitespace, punctuation-only (`"..."`) | outcome `technical_failure`, `success:null`, `transcript:null` (`attempts.ts:555-566`, `speechEvidence.ts:10-12`) | No | **None.** `classifyAttemptEvidence` → neutral, weight 0, `affectsMastery:false` (`attempts.ts:286-302`); `OUTCOME_BASE_DELTA.technical_failure = 0` | **No for learning.** But the row *is* persisted and **still increments `attemptCount`** (`mastery.ts` `attemptCount: base.attemptCount + 1`) and the parent summary's "attempts" total ("including neutral/technical ones", `parent/summary.ts:86,191`). It does not advance the lesson's retry counter (`reading.tsx` never calls `setAttempts` on this path). |
| Any non-empty wrong transcript (`"eh"`, `"thank you"`, `"you"`) | outcome `incorrect`, `success:false`, transcript stored | **Yes** | **Negative:** −6 base delta, affects confusion and review (`attempts.ts:303-311`, `constants.ts:41`). Consumes one of the two attempts; the 2nd miss becomes `fallback_completed` (delta 0, neutral) | **Yes — a genuine failed attempt.** |

**The gap this exposes:** Whisper routinely returns short filler such as
"Thank you." or "you" for silence or background noise. That is a non-empty
transcript, so it is scored exactly like a child's real wrong answer, and it
can even attribute a confusion to a different letter (`confusedWithSkillId`).
The silence gate only catches clips with *no* audible frame; a clip with a
cough or room noise passes it. `noSpeechProb` is the right signal to separate
these, and is now captured — using it to gate scoring would be a learning-logic
change and was deliberately not made.

Minor: parent-facing "attempts" counts include technical failures, so a
broken-microphone session reads as activity. Measured attempts are counted
separately (`measuredAttemptCount`).

---

## 8. Verification

`tsc --noEmit`, `npm test`, and `npm run build` were run on this branch; results
are in the commit message and the final report. The one expected test failure is
the remediation replay case above; three `dialogueBank` failures predate this
work and are unrelated.

## 9. A note on how the Vercel facts were obtained

`vercel env ls production` was run to read variable **names** (no values are
shown for Sensitive variables and none were retrieved). The CLI was not logged
in, so that command started a browser device-login, which succeeded. The session
was then ended with `vercel logout`. Nothing was changed in the Vercel project.
