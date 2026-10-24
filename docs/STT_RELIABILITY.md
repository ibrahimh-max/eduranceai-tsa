# Speech recognition reliability (isolated letters, numbers, short words)

Branch `feature/stt-reliability`, from `main` at `577a740`.

The production problem: for a child saying "A", a child saying "C" on purpose,
and a silent child, Groq Whisper returned **"Thank you."**, **"Okay."**,
**"Yes."** — stock phrases Whisper invents on silence, quiet speech and very
short clips — and every one was scored as a wrong answer.

> **Round 2 (S1-S8, after preview testing) changed several Round 1 decisions.**
> Start with [Round 2](#round-2--measure-then-trust-s1s8); the Round 1 sections
> below are kept for history and carry a note where they were superseded.

This document records what changed per milestone, every threshold and why it
is where it is, the matching table, the problems hit along the way, and how to
tune each number.

---

## M1 — An invented filler means "not heard", not "wrong"

### What changed

- `src/modules/voiceTutor/heardCheck.ts` (new, pure): `assessHeard(transcript,
  signals)` decides whether we actually heard the child **before** anything is
  scored.
- `evaluateSpeech` (Reading) and `evaluateMathSpeech` (Math) take the signals
  and return a new verdict, `kind: "not_heard"`, alongside the existing
  `technical_failure` / `incorrect` / `success`.
- Reading and Math route a `not_heard` verdict to the existing "I couldn't hear
  you, try again" state: a neutral `technical_failure` attempt
  (`technicalFailureReason: "not_heard"`, `success: null`). It never counts
  against the child, does not use up one of the two tries, and after two in a
  row the existing gentle fallback is offered.
- Telemetry: new failure class `not_heard`; `failureDetail` records which
  filler and which weak signals, e.g. `filler:thank you;weak:whisper_no_speech`.
- `matching.ts`: **no fuzzy tolerance for letter items.** Found while writing
  the required test "'see' for B must be wrong": it was scored **correct**,
  because `see` is one edit from the alias `bee` and every alias of length 3–5
  allowed one edit. Letter names are one edit apart from each other
  (bee/see/dee/pee/tee/vee/zee), so for letters only exact aliases count now.
  Words keep their fuzzy tolerance.

### The rule

`not_heard` when the transcript is **entirely** a known filler (whole-transcript
match, repetition allowed, never a substring) **and at least one** weak-signal
condition holds. Empty / punctuation-only transcripts stay the existing neutral
`technical_failure` (already never scored).

Fillers: `thank you`, `thank you very much`, `thank you so much`,
`thank you for watching`, `thanks for watching`, `thanks`, `you`, `okay`, `ok`,
`yes`, `yeah`, `bye`, `bye bye`, `yay`, `hello`, `hmm`, `hm`, `mm`, `mhm`, `uh`,
`um`. The ones beyond the brief's list are Whisper's other well-known
inventions. `oh` is deliberately **not** a filler (it is the letter O).

Weak-signal conditions (`HEARD_THRESHOLDS`), any one is enough:

| Signal | Threshold | Why |
| --- | --- | --- |
| Whisper reference rule | `no_speech_prob > 0.6` **and** `avg_logprob < -1.0` | Whisper's own upstream silence rule (`no_speech_threshold`, `logprob_threshold`), kept as is |
| `no_speech_prob_high` | `>= 0.4` | Looser than Whisper's pair, because here it only ever turns a filler into "try again", which costs the child nothing |
| `avg_logprob_low` | `<= -0.8` | Same reasoning; Whisper's confident hallucinations sit around −0.3 to −1.0 |
| `quiet_recording` | peak RMS `< 0.02` | The silence gate (0.002) rejects near-total silence before upload; 0.002–0.02 is the "quiet but not silent" band where fillers come from. Normal close-mic speech peaks around 0.05–0.3 |
| `short_clip` | clip `< 400 ms` | A spoken filler phrase cannot fit in less |
| `short_voiced` | voiced time `< 200 ms` | A blip, not speech (voiced = audible analyser frames × 30 ms; replaced by measured speech time in M3) |

An input that is unknown (for example no `segments` from Whisper, or the Web
Audio analyser did not run) is simply not counted.

### Deliberate choices

- **A filler on a strong, clean recording is left to the matcher.** "You." said
  clearly for the letter **U** is the right answer; "Thank you." said clearly for
  A is scored as wrong. The brief requires a weak signal, and a strong signal
  plus a stock phrase is most likely real speech.
- **A weak-signal "you" for U is `not_heard`**, even though "you" is an accepted
  answer for U. That is exactly the signature of Whisper inventing "you" on
  silence; asking for a retry is better than awarding a pass on doubtful
  evidence.
- Without signals (older callers, tests), the verdict is exactly what it was.

### Tuning

All numbers live in `HEARD_THRESHOLDS` in `heardCheck.ts`. Raise
`noSpeechProbHigh` / lower `avgLogprobLow` if children who did speak are being
asked to repeat too often; the `/diagnostics/voice` panel and the telemetry
`failureDetail` show which signal fired. Each condition has its own test.

---

## M2 — What we send to Whisper

> **Superseded by S2:** the hint is no longer sent by default. Preview showed
> Whisper repeating it back as the answer. It stays only behind the `hint-on`
> configuration for experiments.

### What changed

- Every transcription request now sends `temperature=0` (deterministic
  decoding: no sampling, so a short clip cannot drift into a made-up phrase) and,
  when the item has one, a `prompt` hint built from **that attempt's own item**.
  `language=en` is unchanged.
- Hints are configured per item type in `STT_HINT_TEMPLATES`
  (`src/modules/voiceTutor/sttHint.ts`):

  | Item type | Hint sent |
  | --- | --- |
  | letter (upper and lower case) | `A. B. C. The letter K.` |
  | number (Reading) | `1. 2. 3. The number 7.` |
  | Math number (recognise / count) | `1. 2. 3. The number 13.` |
  | word | `Cat. Dog. Sun. The word cat.` |
  | sound, blend, sentence | none (a phoneme or a whole sentence in the prompt is close to dictating the answer) |

- No leakage: the hint is computed inside the attempt handler from the current
  item and passed as a field of that one request; the server has no state
  between requests. Tests send three requests in a row (hint A, hint 7, no hint)
  and check each request carries only its own; a Reading test does R then S.
- The server treats the hint as untrusted text: control characters removed,
  whitespace collapsed, capped at 120 characters (Whisper's own limit is about
  224 tokens). It is never logged.
- Telemetry: expected answer, heard text, `no_speech_prob`, `avg_logprob`, peak
  RMS and clip duration were already recorded per attempt (M1 and the earlier
  audit), so nothing new was added to the row. The `/diagnostics/voice` "Recent
  attempts" list now shows all six per attempt, e.g.
  `letter-a: failure (not_heard) - inserted (HTTP 201) | expected "A", heard
  "Thank you." | no_speech 0.72, logprob -1.31, peak RMS 0.0121, 4500 ms`.

### Risk: the hint names the answer

As specified, the hint contains the expected answer. Whisper's prompt is
"previous text", and it can pull the decoder toward words it contains, so a
wrong answer might come back as the right one (a false pass). The leading
neighbours (`A. B. C.`, `1. 2. 3.`) are there so the hint primes the **kind** of
answer, not just the one answer. This cannot be measured without real child
audio. If telemetry shows children passing items they should not, remove
`${answer}` from the template first (keep the neighbour run) — one line per
type in `STT_HINT_TEMPLATES`.

---

## M3 — Fix the audio before it is sent

### What changed

1. **End-of-speech detection** (`src/modules/voiceTutor/endpointing.ts`, pure),
   fed one analyser frame (30 ms) at a time by the recorder. The fixed 4.5 s
   window is gone: recording stops about 700 ms after the child stops speaking,
   with a hard maximum of 4 s. If no speech onset is found (or the analyser
   never runs), it records to the 4 s maximum, which is the old behaviour.
2. **Processing before upload** (`src/modules/voiceTutor/clipProcessing.ts`):
   the recorded clip is decoded and resampled to **16 kHz mono** by the
   browser's own `OfflineAudioContext`. It is then trimmed to the speech plus
   pre-roll and post-roll, brought to a normal level with a hard gain limit,
   and sent as 16-bit PCM **WAV**.
3. **Fallback:** if decoding is unavailable, fails, or takes longer than 1.5 s,
   the **original recording is sent in its original container**, exactly as
   before (`audio/mp4;codecs=opus` on Chrome, webm/ogg elsewhere). The
   recorder's MIME preference list and the server's extension mapping are
   unchanged; the server already maps `audio/wav` to `.wav`, which Groq accepts.
4. **A second silence gate on the decoded clip** (found while testing, below).

### Thresholds

| Number | Value | Why |
| --- | --- | --- |
| `ENDPOINT.frameMs` | 30 ms | The recorder's existing sampler interval |
| `ENDPOINT.minSpeechRms` | 0.005 | Lets a soft child start an utterance; the live silence gate stays at 0.002 |
| `ENDPOINT.noiseMultiplier` | 3 | In a noisy room, speech must be 3x the quietest frame seen |
| `ENDPOINT.maxSpeechThreshold` | 0.02 | Caps that, so a loud room can't make speech undetectable (worst case is the 4 s maximum) |
| `ENDPOINT.speechStartFrames` | 2 (60 ms) | One loud frame is a click; two is speech starting |
| `ENDPOINT.endSilenceMs` | 700 ms | As specified; a 400 ms pause inside "dou-ble u" does not end it (tested) |
| `ENDPOINT.minClipMs` | 800 ms | Never stop earlier, so there is context around a very short word |
| `ENDPOINT.maxMs` | 4000 ms | As specified ("about 4 s") |
| `CLIP.preRollMs` | 250 ms | Kept before the first speech frame so a soft first consonant ("b" in "bee") is not cut. The recorder captures from the start, so this is a margin kept when trimming, not a buffer |
| `CLIP.postRollMs` | 300 ms | Kept for the word's decay. Long silent tails are where Whisper invents "Thank you.", so short |
| `CLIP.targetPeak` | 0.89 (-1 dBFS) | Normalise the loudest sample here |
| `CLIP.maxGain` | 8x (+18 dB) | Safe limit: a quiet child is brought up, noise is not blown up |
| `CLIP.minSpeechToNoise` | 2 | No boost at all unless speech is at least 2x the noise floor (a noise-only clip is never amplified into "speech") |
| `CLIP.minOutputMs` | 600 ms | Whisper does badly on tiny clips; a very short sound is padded with its own surrounding audio |
| `CLIP.processTimeoutMs` | 1500 ms | Then send the original |

Loud input is never boosted; a clipping clip is brought **down** to the target.

### Problem found and fixed: silent recordings were being uploaded

Running the real recorder in headless Chrome with a fake microphone fed a silent
WAV showed **"Audible signal: peak RMS 0.0000, 0 audible frames"** yet the clip
was still uploaded. Root cause: the live silence gate only applies when the Web
Audio analyser starts within 100 ms of recording (`MAX_UNOBSERVED_AUDIO_MS`).
When it starts later, as it did here, the gate switches itself off, because it
cannot prove the first moments were silent. So a fully silent recording went to
Whisper, which is exactly where Whisper invents "Yes." and "Thank you.". This is
very likely part of the production "silent → Yes." case.

Fix: a second gate on the **decoded** clip (`isSilentAfterDecode`). If no 20 ms
frame of the whole clip reaches 0.002 RMS (the same threshold as the live
gate), it is classed `silence` and not sent. An undecodable clip is never called
silent; it is sent as before. Telemetry now records `analyserStartMs` and
`decodedPeakRms`, so the field data will show how often the live gate was off.

### Verified in a real browser

Headless Chrome 155, fake microphone fed from WAV files (1.2 s silence, the
app's own "A" recording, then silence), running the real `/diagnostics/voice`
self-test against the dev server:

| Input | Stopped | Sent | Result |
| --- | --- | --- | --- |
| "A" at normal level | 2.34 s, ~700 ms after speech (351 ms speech) | 16 kHz WAV, 890 ms (from 2.2 s), gain x0.88 | Groq returned "A." (one real call; see below) |
| "A" at 2 % volume (peak RMS 0.016) | 2.27 s (237 ms speech) | 16 kHz WAV, 790 ms, **gain x8** | STT blocked in the harness |
| "A" at 3x (clipping) | 2.34 s | WAV, 910 ms, gain x0.87 (brought down) | STT blocked |
| Silence | 4.0 s limit, no onset | **Not sent**: "silence" after decode | No Whisper call |

The first run used the dev server's configured Groq key, which made one real
transcription call. After that, the harness blocked the transcription request
in the browser, so no further provider calls were made.

### Why 16 kHz WAV is feasible here

Chrome decodes its own `audio/mp4;codecs=opus` and `audio/webm;codecs=opus`
recordings into 16 kHz mono through `OfflineAudioContext` (probed directly:
decoded OK, `sampleRate=16000`, one channel). Safari and Firefox implement the
same API. Where they cannot decode a given container, the fallback sends the
original. Size is not a concern: 16 kHz 16-bit mono is 32 KB/s, and a trimmed
clip is usually under a second (about 30–60 KB, or 40–80 KB as base64), far
below Vercel's 4.5 MB body limit.

### Tuning

Endpointing: `ENDPOINT` in `endpointing.ts`. Raise `endSilenceMs` if children
are cut off mid-word, and lower `minSpeechRms` if soft speech is not detected
(the "Prepared for speech-to-text" row says "no speech onset found"). Clip
processing is set in `CLIP` in `clipProcessing.ts`. The `/diagnostics/voice`
self-test shows the stop reason, speech length, trim, gain and what was sent on
one line, and so does each "Recent attempts" entry.

---

## M4 — Smarter matching for letters and numbers

> **Changed by S4:** the "fillers at the edges are ignored" rule is gone. Matching
> is whole-answer only, and a longer transcript that merely contains the answer
> is "not heard", never accepted. S4 also added "ey" for A.

### What changed

- **One table** of spoken forms: `src/data/speech/spokenForms.ts`. Reading
  letters (upper and lower case), Reading numbers 0–9 and Math numbers 0–20 now
  all take their accepted answers from it. The per-item lists that used to be
  spread over four data files are gone, so there is one place to review.
- A form is applied **only to the item being asked**, on **whole normalised
  tokens** (never a substring):
  1. the whole transcript is one of that item's forms ("you" for U, "double u"
     for W), or
  2. what is left after removing filler phrases at the start or end is a form
     ("A. Thank you." counts as A; "Okay, B." counts as B), or
  3. the same form said twice ("A. A.", "you you").

  Nothing left after removing fillers is never a match: "Thank you." is not U,
  "Okay" is not K, "Bye" is not B.
- **No fuzzy tolerance for letters or numbers.** Writing the tests showed the
  old one-edit allowance made different answers match each other:
  - letters: "see" matched B (one edit from "bee"); fixed in M1;
  - numbers (Math): **"seven" matched 11** ("eleven", two edits, and a 6-letter
    form allowed two), and **"fifteen" and "sixteen" matched each other**.

  Words keep their existing fuzzy tolerance ("bat" is still close to "cat").
- A transcript that is entirely a filler is never fuzzy-matched into a word.

### The table (for review)

| Letter | Accepted forms |
| --- | --- |
| A | a, ay, eh |
| B | b, bee, be |
| C | c, see, sea, cee |
| D | d, dee |
| E | e, ee |
| F | f, eff, ef |
| G | g, gee, jee |
| H | h, aitch, eitch, **haitch** |
| I | i, eye, ai, **aye** |
| J | j, jay |
| K | k, kay |
| L | l, el, ell, **elle** |
| M | m, em |
| N | n, en |
| O | o, oh, **owe** |
| P | p, pee, **pea** |
| Q | q, cue, queue |
| R | r, are, ar |
| S | s, es, ess |
| T | t, tee, **tea** |
| U | u, you, yoo |
| V | v, vee |
| W | w, double u, **double you**, dubya |
| X | x, ex, eks |
| Y | y, why, wy |
| Z | z, zee, zed |

| Number | Accepted forms |
| --- | --- |
| 0 | 0, zero, oh |
| 1 | 1, one, won |
| 2 | 2, two, too, to |
| 3 | 3, three, **tree** |
| 4 | 4, four, for, **fore** |
| 5 | 5, five |
| 6 | 6, six |
| 7 | 7, seven |
| 8 | 8, eight, ate |
| 9 | 9, nine |
| 10–20 | the digits and the word (ten, eleven, twelve, thirteen, fourteen, fifteen, sixteen, seventeen, eighteen, nineteen, twenty) |

**Bold** marks forms new in this branch; the rest were already accepted. Lower
case letters used to accept only the bare letter ("a"); they now accept the
same forms as their capital.

Choices to review:

- **"you" for U** is the only filler that is also a form. It is the letter's
  name. It only counts on a strong recording, because a weak-signal "you" is
  classed `not_heard` first (M1).
- **"tree" for 3** is a common accent form. It is not a number, so it cannot be
  confused with another answer.
- **Considered and left out:** "hey" for A (Whisper's frequent spelling of a
  short "A", but it is a real word a child might say), "we" for V (a common
  accent form, but a common word too), "ji" for G. Each is a one-line addition
  if field data shows children being marked wrong for them.

### Tests

`tests/stt-spoken-forms.test.ts` (135 tests):

- every form matches its own letter or number, through both the table and the
  real Reading/Math matchers (upper- and lower-case letter items, Reading 0–9,
  Math 0–20);
- every form fails for every other letter or number;
- no form is in two entries;
- no form is a filler except "you";
- every filler fails for every letter (except "you" for U), every number and
  every Reading word;
- the "filler contains the letter" traps fail (okay/K, bye/B, yes/S, hmm and
  um/M, thank you/U, yay/A, hello/O and L);
- real wrong answers stay wrong (see/B, bee/C, tea/D, eight/A, sixty/6,
  seventy/17, thirty/13, seven/11, fifteen/16).

### Tuning

Add a form to the entry's array in `spokenForms.ts`. The tests then
automatically check it does not collide with another entry and is not a filler.

---

## M5 — Child-friendly states

> **Changed by S6:** Edu never uses the browser's speech synthesiser. The M5
> lines below are shown on screen while a recorded `technical_retry` clip plays;
> see S6 for the clips to generate. S5 added a fourth problem, "too quiet".

### One screen and one Edu line per problem

`src/modules/voiceTutor/listenIssue.ts` maps every failure class to one of
three child-actionable problems, each with its own bubble and its own Edu line:

| Problem | When | Bubble | Edu says |
| --- | --- | --- | --- |
| Microphone blocked | permission denied or unanswered, no microphone, microphone busy, not a secure page, browser can't record | "I can't hear the microphone." | "I can't hear the microphone. Ask a grown-up to help turn it on." |
| Nothing heard | silence, too short, no words, or an invented filler (M1) | "I didn't hear you. Say it a bit louder!" | a recorded `technical_retry` line ("I didn't catch that. Let's try once more.") |
| Something went wrong | network, server, provider, recorder error | "Oops! Let's try that again." | "Oops, something went wrong on my side. Let's try that again." |
| Heard but wrong | a real transcript that is not the answer | "Good try! Listen, then say it again." | the existing encouraging `first_error` / `repeated_error` lines |

The first three are neutral: a technical-failure attempt that never counts
against the child. "Heard but wrong" is the existing measured wrong answer.
The new Edu lines are spoken through the same `spokenText` path as the name
lines (browser speech), so no dialogue clips or bank entries were added.

### "Practice by tapping" replaces the developer wording

"Continue without speech check" and "I said it!" are gone, in both Reading and
Math. In their place:

- **Practice by tapping** appears on the problem screen after two problems in
  a row, **at once when the microphone is blocked** (speaking louder cannot fix
  that), and as the main action when the device has no microphone.
- It shows three big choices: the answer plus its two neighbours, e.g. B, Z, A
  for A (wrapping around the alphabet), or 6, 7, 8 for 7. A wrong tap says
  "Not that one. Have another look!" and stays. The right tap says "Nice
  practice! Next time, let's say it out loud." and moves on.
- It is **practice, never a spoken pass**: the attempt is recorded as
  `unmeasured` (provider `manual`). That is exactly what the old fallback
  recorded, so it has no mastery effect, and there is no celebration or star.
- "Hear it again" / "Listen" stays available, and the microphone remains the
  main action everywhere else.

### Bug fixed: a live "Continue" during the retry recording

Cause: after a technical failure the "I couldn't hear you" banner stayed set
when the child pressed **Try again**. With `busy` true, the phase derivation
read banner + busy as **remediation**, so it drew `[Continue, Hear it again]`
while the microphone was recording. Continue then advanced the item with no
result.

Fix, at two levels:

1. Starting a new attempt clears the banner and the problem, so the phase is
   `listening` and only the inert "Listening" control is drawn.
2. The Reading action table never enables **Continue** while the mic is in use,
   whatever the phase says.

A test reproduces the bug: it fails on the old code (which drew
`["Continue", "Hear it again"]`) and passes now.

### Action tables

All of this goes through the existing action tables. Reading
(`learnerScene/actionTable.ts`) gains a `practice` phase with one control per
choice, the `onPractice` / `onChoose` handlers, an `offerPractice` context and
Continue gated on `micBusy`. Math (`math/actionTable.ts`) gains a `practice`
state, a "Practice by tapping" control on recovery, and the no-mic practice
control.

The route-level tests that reach every state through the real UI and click
every drawn control now include tap practice (right choice: unmeasured, then
advance; wrong choice: nothing recorded). Writing has no microphone states and
does not use these components, so nothing there changed.

### Verified in a real browser

Headless Chrome with the microphone denied, Reading, against the dev server
(Supabase stubbed locally, Groq blocked):

- The first attempt showed "I can't hear the microphone." with
  `[Try again, Practice by tapping]`.
- Tap practice showed B / Z / A plus "Hear it again".
- B gave "Not that one. Have another look!", and A gave "Nice practice! …" and
  then the next item.

At 390 px the choices first wrapped one per line and pushed "Hear it again"
off-screen. Fixed: in portrait they share the actions column as one row of
equal squares (about 56 px).

---

## Problems hit along the way (and how each was resolved)

| # | Problem | Root cause (how found) | Resolution |
| --- | --- | --- | --- |
| 1 | The required test "'see' for B is wrong" failed: it was scored **correct** | A one-edit fuzzy tolerance on every 3–5 letter alias; `see` is one edit from `bee` (found by the test) | No fuzzy tolerance for letters (M1) |
| 2 | Silent recordings were uploaded to Whisper | The live silence gate turns itself off when the analyser starts more than 100 ms after recording (found by a real-browser run with a silent fake mic: "0 audible frames", still sent) | Second silence gate on the decoded clip (M3) |
| 3 | "seven" counted as 11; "fifteen" and "sixteen" counted as each other | The Math fuzzy tolerance allowed two edits for six-letter-plus number words (found by the M4 cross-entry tests) | No fuzzy tolerance for numbers (M4) |
| 4 | "you you" for U did not match | Edge fillers were removed before checking for a repeated form (found with a probe test) | Check for a repeated form before stripping fillers |
| 5 | Endpointer test expected exactly 4000 ms | Frames land on a 30 ms grid (first frame at or past 4000 ms is 4020); the recorder's own 4000 ms timer is exact | The test now asserts a one-frame window |
| 6 | The healthy self-test fixture failed after M3 | The fixture predated M3 (no processing report) | Fixture updated to a healthy M3 capture; it still requires every row to pass |
| 7 | The real-browser self-test clicked a dead button | It clicked before React hydration | The harness waits for hydration |
| 8 | Tap practice choices broke the phone layout (stacked, then collapsed) | The portrait actions slot is shrink-wrapped (found from screenshots at 390 px) | One row of equal squares that stretch to the column in portrait |

Every problem was solved directly; no milestone needed a fallback alternative.
No test was removed, skipped or loosened. Existing tests that encoded the old
wording ("Continue without speech check", "I couldn't hear you") or the old
buggy retry screen were rewritten to the new behaviour, keeping their
assertions (unmeasured attempt, completion, no pass) and adding new ones.

## Provider calls made while building this

One real Groq transcription call was made, on the first real-browser M3
self-test: the local dev server has a Groq key configured, and Groq returned
"A." for the app's own "A" clip. Every later browser run blocked the
transcription request in the harness, so no further provider calls were made.

---

# Round 2 — measure, then trust (S1–S8)

Branch commit `c3d6f72` was tested on the preview. Real telemetry showed:

- Whisper repeating our own hint as the answer ("A. B. C. The letter D.").
- "A." returned for E.
- Confident-looking numbers on those repeats (no_speech 0.00, logprob −0.29 to
  −0.61), so confidence alone cannot catch them.
- A very quiet microphone (peak RMS 0.0047–0.0080).
- Speech start never detected on two clips, and speech end never detected on
  two others.
- ×8 gain applied to near-noise.
- One provider timeout.

Principles for this round: stay on the free stack (Groq plus pre-recorded
ElevenLabs clips), keep the Groq key on the server, match whole answers only,
never accept a transcript because it merely contains the expected letter, and
**measure before trusting any change**. No accuracy figure is claimed here; the
sweep produces the numbers.

| Milestone | Commit |
| --- | --- |
| S1 measurement sweep | `28af34f` |
| S2 no hint by default, echo detection | `9c8ed14` |
| S3 server guard and one retry | `bd6d6e2` |
| S4 whole-answer matching, "ey", you-for-U switch | `addedae` |
| S5 capture experiments and better loudness capture | `e4ea490` |
| S6 no browser voice for Edu | `581333e` |
| S7 safe default and switching | `4961fb7` |

## How to run the measurement sweep

> Round 3 changed the rounds (10 silent and 10 noise by default, paced calls,
> 3 takes, word mode, the browser pass). For the current order and the decision
> rule, see **"How to run Round 3"** at the end of this file.

### Before you start (once per preview deployment)

1. The diagnostics page only exists if the build had
   `VITE_ENABLE_VOICE_DIAGNOSTICS=true` (a **Preview**-scoped variable in Vercel).
   Without it, `/diagnostics/voice` is a 404.
2. The preview must have `GROQ_API_KEY` in its **Preview** scope. The audit
   found it was Production-only. Without it every row comes back `technical`
   with `server_config`. The "Server speech configuration" row of the
   self-test on the same page says so in one click.
3. Every sweep row is a real Groq transcription (about 26 per configuration for
   A–Z). That uses your Groq quota; nothing else is paid.

### On a laptop

1. Open `https://<preview>/diagnostics/voice` in Chrome, in a quiet room.
2. Press **Show live mic level** and say "A" at a normal distance. "now" should
   jump well above the "quiet recording below 0.02" mark. If it barely moves,
   fix the microphone first (see "If the microphone is very quiet" below).
   Stop the meter.
3. Under **Configurations**, tick the set you want to compare (order below).
4. Press **Run A-Z**. For each letter the big text shows "Say: B (get
   ready...)", then "(recording...)" for 3.5 s, then "(checking...)". Say the
   letter once, normally, during "recording". Every ticked configuration is run
   on that same recording.
5. Press **Run 10 silent** and stay silent for all ten.
6. Press **Run 10 background noise** and make normal room noise without saying a
   letter: talk with someone nearby, play music, run a fan.
7. Read **Summary** and **Safest so far**, then copy the CSV box if you want to
   keep or share the numbers.

### On a phone

Same steps, in the phone's browser (Safari on iPhone, Chrome on Android):

- Allow the microphone when asked.
- Hold the phone where a child would: on the table, about an arm's length away.
- Keep the screen on. A locked screen stops recording.
- The `mic-*` configurations (see below) matter most on phones, because their
  microphone processing differs most.

### Which configurations, in which order

Run one set per sitting, so it is the same speaker, room and microphone:

1. **`safe-default` + `hint-on`**: confirms on your device that removing the
   hint fixed the echoes (hint-on should show `hint_echo` rows).
2. **`safe-default` + `silero-400` + `silero-700`**: segmentation, all on the
   same recording. The first Silero use downloads about 16 MB (once per browser).
3. **`safe-default` + `model-v3`**: model accuracy versus latency, on the same
   recording.
4. **`safe-default` + `you-for-u-off`**: only if the silent/noise rounds show
   "you" being accepted as U.
5. **`mic-all-on` + `mic-all-off` + `mic-agc-off` + `mic-ns-off`**: each needs
   its **own recording**, so each letter is recorded once per setting. Do this
   last, and on the phone too.

Repeat a set with a second speaker (ideally a child) before trusting it.

### Reading the table

| Column | Meaning |
| --- | --- |
| `expected` | The letter asked for (silence/noise rounds: the letter it is checked against) |
| `heard` | What Whisper returned; for a guarded result, the words it returned that were not scored |
| `result` | `accepted`, `wrong` (heard, not the answer), `not_heard` (asked again; never counts against the child), `technical` (our side failed) |
| `failureClass` | Why: `mismatch`, `not_heard`, `hint_echo`, `not_whole_answer`, `too_quiet`, `silence`, `no_speech`, `provider_timeout`, `network`, `server_config`… |
| `no_speech`, `logprob` | Whisper's own doubt (worst segment) |
| `peak RMS`, `noise floor` | Loudest and quietest-20% 20 ms frames of the raw recording (0..1) |
| `stop reason` | How the speech was found: `speech_found`, `silero_speech (400 ms)`, `too_quiet (snr 1.4)`, `silent`, or a Silero fallback note |
| `clip ms`, `latency ms`, `retries` | Recording length, round-trip time, server retries (0 or 1) |

The **Summary** line per configuration gives the A–Z accepted, wrong, not-heard
and technical percentages, the **false accepts** (silence and noise accepted as
a correct answer), average latency, and whether it **meets the pass bar**. The
default bar is at least 90% accepted on A–Z and at most 2% false accepts; you
can change both on the page. With only 10 silent/noise attempts, one false
accept is 10%, so run the control rounds more than once before trusting a
"meets" verdict.

### How to switch the default

> The speech **provider** (Deepgram or Groq) is switched with server variables;
> see "How to switch provider and model in Vercel" in Round 4. This section is
> about the browser-side capture configuration.

Once a configuration meets the bar for several speakers and on a phone, change
**one** of these:

- `DEFAULT_STT_CONFIG_NAME` in `src/modules/voiceTutor/sttConfig.ts`, or
- the build-time variable `VITE_STT_CONFIG=<name>`. An unknown name falls back
  to `safe-default`.

Reading and Math production attempts, the self-test, and the recorder's
microphone settings and segmenter all read this one setting.

### If no configuration passes the bar

Keep `safe-default`. Voice stays the main action, with the existing safety
nets: "not heard" never counts against the child, and **Practice by tapping**
appears after two problems (at once if the microphone is blocked). Keep
measuring: add speakers and devices, and look at which `failureClass`
dominates.

- **Mostly `wrong`:** a missing spoken form. Check `heard`, and if it is
  genuinely the letter, add it to `spokenForms.ts`.
- **Mostly `not_heard` / `too_quiet`:** the microphone or the distance.
- **Mostly `technical`:** the server or the network.

---

## S1 — Measurement sweep (`28af34f`)

- `src/modules/voiceTutor/sttConfig.ts`: the one registry of configurations.
- `src/modules/voiceTutor/sweep/`:
  - `sweepModel.ts`: judging, summary, pass bar and CSV. It judges with the
    production evaluator, so a sweep number is a production number.
  - `sweepRunner.ts`: record once per microphone setting, then run every
    configuration on that audio.
  - `segmenters.ts`, `rawCapture.ts`, `SweepPanel.tsx`, `MicLevelMeter.tsx`.
- Each row is also sent as a telemetry row marked `sweep: true` with
  `configName` and `sweepRound`. It carries no audio and no learner.
- The server accepts a validated `model` (turbo or v3 only).

## S2 — No hint; echoes are "not heard" (`9c8ed14`)

- Default: **no `prompt`**. `temperature=0` and `language=en` are unchanged.
  The hint survives only in the `hint-on` configuration.
- `heardCheck.detectEcho` works from shape, not confidence:
  - `prompt_shape`: "the letter X", "the number X", "the word X";
  - `alphabet_run`: three or more consecutive letters or digits ("A B C",
    "1. 2. 3.");
  - when a hint was sent: `hint_copy` (the transcript contains the hint, or 60%
    or more of its words are the hint's) and `hint_fragment` (one or two words,
    all from the hint).

  All are `not_heard` with reason `hint_echo`. The one exception is a hint
  fragment that is exactly the expected answer ("A." for A while the hint
  mentioned A): it cannot be told apart, and blocking it would fail every
  correct child while the hint is on.
- Tested with the real strings: "A. B. C. The letter D." for D and "A." for E
  are not heard; "see" for B stays wrong; a clean "A." stays correct.

## S3 — Server guard and one retry (`bd6d6e2`)

- **Hallucination guard** in `runTranscription()` (`STT_GUARD`): no_speech_prob
  **above 0.6** or avg_logprob **below −1.2** means `no_speech_guard`. The
  child sees "I didn't hear you" and the attempt is recorded as `not_heard`:
  never a technical failure, never wrong. The words Whisper returned come back
  to the client (`guardedTranscript`, for telemetry and the sweep) but are never
  logged. The sweep may tighten the thresholds per request, within bounds.
- **What it does not catch:** confident inventions. The preview echoes had
  no_speech 0.00 and logprob around −0.3, comfortably inside both thresholds.
  They are caught by S2's shape rules, and fillers on weak recordings by M1.
  The guard is an extra net, not the main defence.
- **Retry:** one automatic retry on timeout, dropped connection, 5xx or 429
  (Retry-After honoured up to 1 s; otherwise 250 ms backoff). It all happens
  within an **8 s total budget**, with the first attempt capped at 5 s. A 4xx
  (bad key or format) is never retried. Then comes the existing friendly
  "Oops! Let's try that again." There is one result and one telemetry row per
  child attempt; `retryCount` and total latency are recorded.

## S4 — Whole-answer matching (`addedae`)

- A letter or number transcript must be **exactly** one of the item's forms,
  word for word. Anything longer that merely contains the answer ("okay K",
  "A. Thank you.", "B is for ball", even "A. A.") is never accepted. It is
  `not_heard` (`not_whole_answer`): the child is asked again, never marked
  wrong, because this is often Whisper adding words to a real answer.
- Words are compared with their spaces, so "e e" is not squashed into "ee".
- Added **"ey" for A**.
- **"you" for U** is accepted only on a strong recording, and can be switched
  off (`acceptYouForU`, configuration `you-for-u-off`). Off means `not_heard`,
  never wrong.
- Tests confirm "the", "eight", "okay", "yes" and "thank you" are never
  accepted for any letter, and phrases containing the letter are never
  accepted.

## S5 — Capture experiments and a better loudness capture (`e4ea490`)

### Loudness capture (the default), fixing what preview showed

| Number | Value | Why |
| --- | --- | --- |
| Noise-floor window | first 350 ms (median; at most 2× its quietest frame; later quieter frames lower it) | Speech starts 0.3–0.5 s after the tap, so the first moments are room noise; the guards stop early speech inflating it |
| Onset | 3 × floor, clamped 0.002–0.02 | The old fixed 0.005 never saw a mic peaking at 0.0047 (preview); 0.002 is the existing silence gate |
| End of speech | below max(2 × floor, **25% of the speech peak**) for 700 ms | A floor-relative level alone never ends when room noise **rises** after the word (auto gain): the reproduced "end never detected" case |
| Offline region | frames ≥ max(threshold, 10% of peak) | Same reason: a rising noisy tail is not sent as speech |
| Too quiet | speech/noise < 2, or no speech region | Not sent and never amplified; class `too_quiet`, bubble "Say it a bit louder, or come closer!"; never wrong (preview applied ×8 to near-noise) |
| Gain | on the trimmed speech, peak to −1 dBFS, cap ×8 | Unchanged from M3 |

Each preview failure is reproduced in the tests by a faithful copy of the old
endpointer before the fix is checked.

### Silero VAD (experiment; `silero-400`, `silero-700`)

- `@ricky0123/vad-web` **0.0.31**, pinned exactly. Its option names (checked
  in the installed types) are in milliseconds: `positiveSpeechThreshold`
  **0.35**, `negativeSpeechThreshold` **0.25**, `minSpeechMs` **96** (one frame
  of the legacy model, which is the one `NonRealTimeVAD` uses: 1536 samples at
  16 kHz), and `redemptionMs` **400** or **700**.
- It runs offline on the decoded 16 kHz clip (`NonRealTimeVAD`), so the sweep
  compares it with loudness on the same audio. In production, if selected, it
  picks the speech inside the recording; the live stop is still the loudness
  endpointer.
- Measured in a browser: a segment's `end` includes the end-of-speech delay (a
  250–750 ms tone came back as 288–1440 ms with 700 ms), so that delay is
  subtracted.
- The same too-quiet, trim and gain rules apply. If the VAD fails to load or
  throws, the loudness segmenter is used, and the stop reason or telemetry says
  so.
- **Assets:** `scripts/copy-vad-assets.mjs` copies the model (1.8 MB) and the
  ONNX Runtime WASM files (14 MB) into `public/vad/` before dev and every build
  (npm `pre` hooks). The folder is git-ignored and fetched only when Silero is
  selected. `onnxruntime-web` is aliased to its WASM-only entry in
  `vite.config.ts`; the default entry wanted the 28 MB WebGPU build.
- Verified in headless Chrome from both the dev server and a production build:
  the model loads, runs and finds the speech in the fake-microphone recording.
  Not yet verified on a phone.

### Microphone settings, model, level meter

- `mic-all-on`, `mic-all-off`, `mic-agc-off`, `mic-ns-off`: explicit
  `autoGainControl` / `noiseSuppression` / `echoCancellation` constraints.
  There is no `sampleRate` constraint (browsers ignore it); the decode
  resamples to 16 kHz explicitly.
- `model-v3`: `whisper-large-v3` versus the default turbo.
- The live mic level meter (S1) shows RMS and dBFS against the silence gate and
  the "quiet recording" level.

### If the microphone is very quiet

On some laptops the operating system's input level is low. Raise it in the OS
sound settings, or compare `mic-agc-off` with `mic-all-on` in the sweep. Do not
lower the thresholds below the silence gate: that turns room noise into
"speech".

## S6 — Edu never uses the browser voice (`581333e`)

- No `speechSynthesis` call is reachable from the Edu dialogue path (tested
  with every event, with and without a name, with every clip failing).
- **Names:** the bubble shows the personalised line ("Hi Ayaan! I'm Edu…"),
  while Edu says the **generic recorded line** of the same event in its own
  voice. No clip can contain a name.
- A dialogue line without a recorded clip is shown but not spoken. A clip that
  fails to load is silent: Edu never switches voice.
- Letter and number **item audio** keeps its existing fallback; it is not an
  Edu line.

### Clips to generate (ElevenLabs, same voice and settings as the existing Edu clips)

| File | Text | Used for (today) |
| --- | --- | --- |
| `edu-demonstration-writing-01.mp3` | "Watch me trace it first." | The file exists but is marked `available: false` in `src/data/edu/dialogue.json`, so the line is silent; review or regenerate it, then set it available |
| `edu-mic-blocked-01.mp3` | "I can't hear the microphone. Ask a grown-up to help turn it on." | Microphone-blocked screen (today: a generic `technical_retry` clip plays) |
| `edu-too-quiet-01.mp3` | "Say it a bit louder, or come closer!" | Too-quiet screen (today: generic `technical_retry`) |
| `edu-technical-error-01.mp3` | "Oops, something went wrong on my side. Let's try that again." | Technical-error screen (today: generic `technical_retry`) |

No per-name clips are needed: names stay on screen. Wiring the three new
clips means registering them as dialogue lines. That changes the dialogue
bank's counts, which the pre-existing `dialogueBank` tests check, so it is left
for when the files exist.

## S7 — Defaults and switching (`4961fb7`)

The production default is `safe-default`:
- no prompt, temperature 0, `language=en`;
- loudness capture with browser-default microphone settings;
- **turbo** model (no sweep data yet marks another model safer);
- "you" for U on.

Every other option is off. Switch it in one place (see "How to switch the
default"). The sweep summary names the **safest so far** (fewest false accepts,
then most accepted) only once a configuration has data for both A–Z and the
control rounds. No winner is picked without real recordings.

## Privacy

- **Audio:** children's audio goes only from the browser to the app's own
  server function, and from there to Groq for transcription. Nothing stores
  audio: not the browser (the sweep keeps PCM in memory for one prompt), not
  the server, not telemetry.
- **Keys:** the Groq key exists only on the server (`createServerFn`) and is
  never logged or returned.
- **Telemetry rows:** no audio, no learner id or name. The transcript is capped
  at 120 characters. Guarded transcripts and hints are never logged
  server-side. Sweep rows are marked `sweep: true`.
- **Session counters:** the diagnostics panel's counters live in the browser
  tab's sessionStorage only.

## Problems hit in Round 2

| # | Problem | Root cause | Resolution |
| --- | --- | --- | --- |
| 1 | 4 database test files timed out in the full suite | Each starts an in-process PostgreSQL in its setup; under full parallel load that exceeds the 30 s hook timeout. Proven environmental: the same 4 fail on the untouched `c3d6f72`, and pass alone or with `--maxWorkers=2` | Verified each milestone with `--maxWorkers=2`; no test or timeout changed |
| 2 | `src/routeTree.gen.ts` rewritten by test runs and builds | The router plugin regenerates it (dropping or reformatting the Start type block) | Restored the committed file before every commit |
| 3 | A test-file edit dropped the M5 helper constants | My block replacement extended to the next `describe` | Restored the exact block from HEAD; the diff is additive only |
| 4 | "okay K" was accepted for K | M4's edge-filler rule | S4 whole-answer matching (`not_whole_answer` = not heard) |
| 5 | `tsc` failed in `__root.tsx` after installing vad-web | `npm install` synced `node_modules` to the committed lockfile, whose router types a thrown error as `unknown` | Typed the error component's prop as `unknown` (it already passes it on as `unknown`) |
| 6 | First endpointer test emulations did not reproduce the preview failures | I tuned a config instead of copying the old algorithm, and the noisy-room case was not the real mechanism | A faithful copy of the old endpointer; reproduced "end never detected" as noise rising after the word, which showed the floor-relative end rule was not enough, hence the 25%-of-peak rule |
| 7 | Silero: "no available backend found" | vad-web imports the full onnxruntime-web, whose WASM backend is the 28 MB WebGPU build (`.jsep.mjs` was missing) | Aliased `onnxruntime-web` to `onnxruntime-web/wasm` (the 14 MB build we serve) |
| 8 | Silero: "Failed to fetch dynamically imported module …mjs?import" | The dev server rewrites root-relative dynamic imports and refuses public files as modules | Absolute `wasmPaths` URL; also works in production |
| 9 | Silero segments carried a 700 ms silent tail | The segment `end` includes the end-of-speech delay | Subtract it for segments closed by silence |
| 10 | The first Silero sweep produced no rows | Vite re-optimised the new dependency on first load and reloaded the page mid-click | Re-ran after the dependency cache was warm |

No milestone needed a simpler alternative, and none is blocked. No test was
removed, skipped or loosened. Tests that encoded a Round 1 behaviour this round
deliberately reversed were rewritten to the new contract, keeping or
tightening their assertions: the hint default, the edge-filler rule, the
name-to-browser-voice path, the "never acting on no_speech" wording, and A's
exact accepted list.

No real Groq calls were made in Round 2: every browser run blocked
transcription in the harness.

---

# Round 3 — decide with numbers (T1–T7)

The Round 2 sweep on the preview gave these results:
- **Setup:** an adult speaker on a healthy microphone, peaks 0.16–0.51.
- **Accuracy:** about 52% accepted on A–Z for `safe-default` and `silero-400`.
- **False accepts:** 0 in 10 silence/noise attempts.

**What went wrong:**
- **Real mishearings:**
  - A "and" and E "and";
  - F "S";
  - H "Hedge!" and "Hey";
  - K "Okay";
  - L "A";
  - R "Ah";
  - Y "Bye".
- **Spelling and repeat variants the table rejected:**
  - P "PE" and V "VE";
  - Z "Zaaaaad";
  - Q "Q! Q!" and T "T. T.".
- **Provider oddities:**
  - turbo's `no_speech` was exactly 0 on every row;
  - eight `silero-700` calls were `provider_rejected` from the 15th letter on;
  - two calls took about 20 s.
- **Scoring:** one noise row transcribed a whole background conversation and was scored "wrong".

The goal of this round is to decide quickly, and with numbers, which approach can
reach the pass bar: at least 90% accepted on A–Z and at most 2% false accepts.
No accuracy figure is claimed here; the sweep produces the numbers.

| Milestone | Commit |
| --- | --- |
| T1 sweep hygiene | `7d36320` |
| T2 alphabet-prompt configurations, alphabet echoes | `9f95850` |
| T3 matching additions and not-heard rules | `1059604` |
| T4 word mode | `5ef2bd6` |
| T5 browser recognizer, combined view | `f166601` |
| T6 reporting | `ba9ec15` |
| T7 these docs | this commit |

## T1 — Sweep hygiene

**Every technical failure now says why.** Each row records:
- `httpStatus`, `providerError` (Groq's error code) and `providerMessage`
  (Groq's message, with anything key- or token-shaped redacted on the server);
- the `model` asked for;
- Groq's rate-limit headers: `rateLimitRemaining` (`x-ratelimit-remaining-requests`)
  and `rateLimitReset` (`x-ratelimit-reset-requests`). The server keeps every
  `x-ratelimit-*` header and `retry-after`.

**Pacing:**
- **Gap:** sweep calls go out one at a time. After each call the sweep waits a
  configurable gap (default 2 s, on the page) before the next one.
- **429:** the prompt line shows "waiting for rate limit, about N s". The sweep
  waits the time Groq names (Retry-After, else the request reset; at most 60 s,
  or 10 s if Groq says nothing), then retries once. The wait appears in
  `rateLimitWaitMs`.
- **No requests left:** when a reply says 0 requests remain, the next call waits
  for the reset.
- **Why the `silero-700` calls failed:** they were the third call per letter
  with no gap, so a 20-requests-a-minute limit runs out around the 15th letter.
  That matches the eight `provider_rejected` rows, but the old CSV had no status
  code to prove it. The new columns will show 429 and Groq's message if it
  happens again.

**The two 20 s latencies.** `latency ms` is the browser's round trip to the
app's server function. Within that round trip:
- **Provider attempts:** the server's retry loop has been bounded to 8 s total
  since S3 (tested).
- **Response body:** it was read without our own deadline. The fetch's abort
  signal normally covers the body too, but a provider that sends headers and
  then stalls could, in principle, outlast the budget. The body read is now
  bounded by the same deadline, and a test that ignores the abort signal shows
  it.
- **Client limit:** the sweep had no time limit of its own on the call. Neither
  did production, apart from the 15 s speech timeout.

The old CSV had no server-side time, so it cannot say which part of the 20 s
was spent where. Since the provider attempts were bounded to 8 s, the rest was
outside the server's provider wait: the upload, the Vercel function starting
(cold start) or queueing, and the reply. This is the most likely cause; it is
not proven.

Three new columns separate the parts from now on:
- `serverMs`: time inside the server function;
- `attemptMs`: each provider attempt, e.g. `4980+2950` when it retried;
- `latency ms − serverMs`: the network and the platform.

No call can now take longer than **11 s**: the 8 s server budget plus 3 s.
After that the row is `technical` / `client_timeout`. Production uses the
same 11 s limit instead of 15 s.

**Rounds:**
- Every ticked configuration runs in every round (letters, silent, background
  noise).
- **3 takes per letter** asks for each letter three times (the `take` column).
- The silent and noise rounds default to **10 attempts each**.
- Below 20 silence/noise attempts per configuration, the page warns
  **"Sample too small to trust"**. One false accept in 10 is already 10%.

## T2 — Alphabet prompt

| Configuration | Model | Prompt (letters only) |
| --- | --- | --- |
| `alphabet-prompt` | whisper-large-v3-turbo | `A, B, C, D, E, F, G, H, I, J, K, L, M, N, O, P, Q, R, S, T, U, V, W, X, Y, Z.` |
| `alphabet-prompt-v3` | whisper-large-v3 | the same |
| `model-v3` | whisper-large-v3 | none |

All three are off by default. All use temperature 0 and `language=en`, which
the server always sets.

The prompt never names the expected letter on its own. It is the same for
every letter, and it is never sent for numbers or words. One helper,
`sttPromptFor`, picks the prompt for the sweep, the self-test and Reading. So
if one of these ever becomes the default, production really sends it.

**Echoes:**
- A transcript that copies the alphabet prompt, or contains a run of three or
  more consecutive letters (`A B C`, `X, Y, Z.`, also packed as `ABC`), is
  `not_heard` / `hint_echo`, whatever Whisper's confidence.
- The earlier real echoes still count: "A. B. C. The letter D.", and "A." for
  E with the old hint.
- Under the alphabet prompt, a **lone letter is not an echo**, even though the
  prompt names every letter. It goes through the normal heard check and its
  weak-signal guard. A clearly heard wrong letter therefore stays `wrong`, and
  a filler on a weak clip stays `not_heard`.

## T3 — Matching additions (one reviewed table)

`spokenForms.T3_TABLE_ADDITIONS`, each entry tested in
`tests/stt-matching-t3.test.ts`, including what it must not match:

| Letter | Added | Seen in the sweep |
| --- | --- | --- |
| P | form `pe` | "PE" |
| V | form `ve` | "VE" |
| Z | pattern `z[ae]+d+`: zed, zad, zaad, zaaaaad, zeed, zedd | "Zaaaaad" |
| any | one form said 2–3 times is that one answer ("Q! Q!", "T. T.", "bee bee") | "Q! Q!", "T. T." |
| any | more than 3 words on a single letter or number item is `not_heard` (`too_many_words`), never `wrong` | the noise row with a background conversation |
| any | **never** any letter: okay, ok, hey, hedge, the, eight, yes, bye, thank you (alone, repeated, spaced or squashed: "O.K.") | Okay / Hey / Hedge! / Bye |

**Negative tests** (all must stay unaccepted):
- **The Round 2 mishearings:**
  - "and" for A and for E;
  - "S" for F;
  - "Hedge!" and "Hey" for H;
  - "Okay" for K;
  - "A" for L;
  - "Ah" for R;
  - "Bye" for Y.
- **The Z pattern** for any other letter, and the near misses "zebra", "zoo",
  "zap", "zid", "zod", "zeds", "zade", "said".
- **"pe" and "ve"** for any other letter.
- **Repeats that are not the same form said 2–3 times:**
  - mixed forms ("bee B");
  - four times ("T T T T");
  - "you you" for U ("you" is the filler exception, so it never repeats).
- **"eight"** stays the number 8; the never-list is for letters only.

**The repeat rule is a switch, and production keeps it off.** The reviewed S4
rule says "A. A." is not A, and the S7 test pins the production default
exactly. So `acceptRepeats` is unset in every configuration, and production
still says "not heard" to "Q! Q!". The sweep scores repeats with its own
**Accept repeats** option (on by default). It applies to every configuration
alike, and each row records it in `acceptRepeats`. To adopt the rule, set
`acceptRepeats: true` on the chosen configuration.

The other T3 rules are live everywhere, in production too: the forms, the
pattern, the never-list and the more-than-3-words rule.

## T4 — Word mode (sweep only)

The `word-mode` configuration shows **"Say: B ... ball"**. It accepts:
- the letter's name;
- the word;
- the letter then the word ("B ball", "B, ball", "B for ball").

Each is accepted only as the **whole** answer. The never-list and every
not-heard rule still apply.

Word mode has its own recording, because the speaker says something different,
and its own summary line. Read its accuracy and false accepts there. No learner
screen changed, and production never reads it.

The words live in one file, `src/modules/voiceTutor/sweep/exampleWords.ts`:

| | | | | | | | | |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A apple | B ball | C cat | D dog | E egg | F fish | G goat | H hat | I ink |
| J jug | K kite | L lion | M mango | N nest | O orange | P pen | Q queen | R rat |
| S sun | T tiger | U umbrella | V van | W watch | X x-ray | Y yak | Z zebra | |

X accepts "x-ray", "x ray" and "xray". Tests check that no word is a filler, a
never-accept word, or any letter's spoken form.

## T5 — Browser speech recognizer (free second opinion)

**Browser pass: A-Z / silent / background noise** runs the browser's own
recognizer (Web Speech API) over the same prompts:
- The default is `browser-en-IN`. `browser-en-US` is a flagged comparison
  option, not a recommendation.
- It asks for up to 5 alternatives. A prompt is accepted if **any**
  alternative is a whole answer, and every alternative is shown in the
  `alternatives` column.
- **Outcomes:** a refused microphone stops the pass with a message. Silence is
  `not_heard`. An unsupported browser, a network failure or an 8 s hang is
  `technical` (`browser_*`).

**It cannot share the recording.** The API offers no way to hand it audio. It
listens for itself, so it hears a **new take** of each prompt, not the clip
Whisper heard. In Chrome, its audio goes to Google's recognition service.

**Combined view:** for each Whisper configuration and each browser
configuration with data, the page pairs prompts by round, letter and take. It
then shows three summaries, each with its own false-accept rate:
- **Whisper only**;
- **browser only**;
- **either accepts**.

Safari's recognizer and Firefox's absence will differ. The page says when the
browser has none.

## T6 — Reporting

**Per configuration:** the summary line gives:
- the A–Z accepted, wrong, not-heard and technical **counts and percentages**;
- the false accepts (count and percentage);
- average and **slowest** latency;
- a plain pass-bar line:
  - **MEETS pass bar**: at least 90% of a full A–Z (26 or more attempts) and at
    most 2% false accepts over **20 or more** silence/noise attempts;
  - **does NOT meet pass bar**: the numbers so far already miss it;
  - **sample too small to trust**: the numbers are within the bar, but there
    are fewer than 26 A–Z or 20 silence/noise attempts;
  - **not enough data yet**: a round is missing.

**Per round:** a table gives each configuration in each round: attempts,
accepted, wrong, not heard, technical, average and slowest latency. In the
silence and noise rounds, "accepted" is a false accept.

**Copy summary (CSV)** has one line per configuration and round, plus a
`pass_bar` line that carries:
- the A–Z counts;
- the `controls` count and false accepts;
- `barStatus`.

**Copy results (CSV)** has every row with every column above:
- `take`, `model`, `httpStatus`, `providerError`, `providerMessage`;
- `rateLimitRemaining`, `rateLimitReset`, `serverMs`, `attemptMs`,
  `rateLimitWaitMs`;
- `acceptRepeats`, `mode`, `engine`, `alternatives`.

## How to run Round 3

### Before you start

These are the same as Round 2 (see "Before you start" above):
- `VITE_ENABLE_VOICE_DIAGNOSTICS=true` and `GROQ_API_KEY` must both be in the
  **Preview** scope.
- Leave **Gap between calls** at 2000 ms.
- Leave **Accept repeats** ticked.
- Use Chrome on the laptop and Android if you can: the browser pass needs
  Chrome or Edge, and Safari's recognizer differs.

### Order (laptop first, then the phone; same steps on both)

1. **Whisper set.** Tick `safe-default`, `silero-400`, `alphabet-prompt`,
   `alphabet-prompt-v3` and `model-v3`. All five share one recording per letter.
   - **Run A-Z:** about 26 × 20 s ≈ **9 min**.
   - **Run 10 silent:** about 3 min. Stay silent.
   - **Run 10 background noise:** about 3 min. Talk nearby, play music or run a
     fan, but say no letter.
2. **Word mode.** Untick everything, then tick `word-mode` only.
   - **Run A-Z:** say the letter and the word, e.g. "B ... ball". About 4 min.
   - Then 10 silent and 10 noise: about 2 min each.
3. **Browser pass.** Tick `browser-en-IN` under Browser recognizer. Press
   **Browser pass: A-Z**, then **10 silent**, then **10 background noise**:
   about 2 + 1 + 1 min. Allow the microphone when asked.
4. **Only for configurations within about 10 points of the bar.** Tick just
   those, plus `safe-default`, and turn on **3 takes per letter**. Run A-Z
   (about 15 min for two configurations), then 10 silent and 10 noise again.
   This gives 78 letter attempts and 40 controls.

Steps 1–3 take about **25–30 minutes** per device.

### What to send back

**For each device:**
- the **Copy summary (CSV)** box and the **Copy results (CSV)** box;
- the device and browser, e.g. "Pixel 7, Chrome 129";
- the microphone (built-in or headset) and the room (quiet or noisy);
- the speaker: adult or child, and an age if it is a child. No names.

### The decision rule

Adopt a configuration **only if it meets both the accuracy bar and the
false-accept bar on both the laptop and the phone**: **MEETS pass bar** on
both, each with a full A–Z and at least 20 silence/noise attempts. Then:
- set it as the default in one place (`DEFAULT_STT_CONFIG_NAME` or
  `VITE_STT_CONFIG`; see "How to switch the default");
- set `acceptRepeats: true` on it if the run used **Accept repeats**.

`word-mode` and the browser recognizer can only be adopted with a product
change: word mode needs a learner prompt, and the browser recognizer needs a
production path. A pass for either is a reason to build that change, not a
switch to flip.

### If none passes

- **Keep `safe-default`.** Voice stays the main action, with the existing
  safety nets: "not heard" never counts against the child, and **Practice by
  tapping** appears after two problems (at once if the microphone is blocked).
- **Consider a paid provider** built for short utterances or kids' speech, and
  run it through this same sweep before switching. The sweep's shape
  (configurations, rounds, pass bar) does not depend on the provider.
- **Look at what dominates the misses in the CSV:**
  - **`wrong`** with a plausible `heard`: a missing spoken form. Review it the
    T3 way: one table, with a negative test.
  - **`not_heard` / `too_quiet`:** the microphone or the distance.
  - **`technical` with `httpStatus` 429:** raise the gap.
  - **`client_timeout`, or a large `latency ms − serverMs`:** the platform (a
    cold start).

## Known, not yet acted on

- **turbo's `no_speech` is always 0** (Round 2 rows). The server guard's
  no-speech arm therefore never fires for turbo; only its logprob arm can.
  large-v3 gives real values. This is one reason the `model-v3` and
  `alphabet-prompt-v3` rows matter.
- **The self-test hydrates with a mismatch.** The "secure context" stage reads
  `window` during the server render, so the page logs a hydration warning and
  re-renders. This predates this round and is harmless; it is not changed here.

## Problems hit in Round 3

| # | Problem | Root cause | Resolution |
| --- | --- | --- | --- |
| 1 | Shell heredocs failed twice while patching | Apostrophes in the patch text ended bash's quoting | Patch scripts written to files first, then run |
| 2 | The exact CSV-header test failed after each new column | It pins the whole header, and T1, T3, T4 and T5 add columns as asked | Updated that one expectation to the full new header each time; still an exact match |
| 3 | A stalled response body could hold the server past its budget | Only `fetch` itself had the time limit | `beforeDeadline` on both body reads; a test proves it fails without the fix |
| 4 | Under the alphabet prompt, every lone wrong letter came back `hint_echo` | The prompt contains every letter, and the "made of the hint's words" rule treats that as an echo | Only a copy or a run counts as an echo of an alphabet prompt; a lone letter goes through the normal checks |
| 5 | The repeat rule broke the S7 default test | Turning `acceptRepeats` on in every configuration changed the pinned default; it also reversed the reviewed S4 rule | A switch, off in production; the sweep scores it with its own option |
| 6 | One patch wrote `spokenForms.ts` with CRLF line endings | A Python script wrote in Windows text mode | Converted back to LF, and every later patch checks for LF |
| 7 | I reverted my own uncommitted T3 edits in `sttConfig.ts` while restarting a patch | `git checkout --` on the file | Re-applied by hand; nothing committed was lost |
| 8 | The sweep panel would not hydrate cleanly | Browser-recognizer support was read during render (false on the server) | Read after mount |
| 9 | The summary CSV's per-configuration line mixed A–Z counts with all-round attempts | It was written as an "all" line | Made it a `pass_bar` line with an explicit `controls` column, found in a browser run |
| 10 | The harness's fake silent microphone produced undecodable audio | The stream had no source | A near-zero-gain oscillator |

No milestone needed a simpler alternative, and none is blocked. No test was
deleted, skipped or loosened. No real Groq call was made: the one browser run
used the silent round, which sends nothing, with server-function requests
blocked in the harness.

---

# Round 4 — Deepgram as the default (G1–G5)

A live test with Deepgram accepted about 69% of A–Z:

| Model | Letters | Accepted | Wrong | Empty |
| --- | --- | --- | --- | --- |
| nova-2 | A–N | 9 of 14 | "and" for N | 4: A, E, G, L, at healthy microphone levels |
| nova-3 | O–Z | 9 of 12 | "two" for O, "two" for Q, "d" for T | none |

- The wrong answers came back at 0.73 to 0.99 confidence, so confidence cannot filter them.
- Latency was 1.3 to 2.8 s.

This round makes Deepgram the default provider and keeps Groq as a
selectable fallback. Both keys stay on the server.

| Milestone | Commit |
| --- | --- |
| G1 provider layer and Deepgram adapter | `babcd31` |
| G2 fallback, diagnostics override, padded retry | `ac7ae80` |
| G3 aliases (main table, experimental list) | `a78bb20` |
| G4 telemetry, diagnostics and health visibility | `1f02711` |
| G5 tests and these docs | this commit |


## Environment variables (server, Vercel)

All of these are optional except a provider key. A value that does not
parse falls back to the default shown.

| Variable | Default | What it does |
| --- | --- | --- |
| `DEEPGRAM_API_KEY` | (none) | Deepgram's key. With it set, Deepgram is the default provider. Server only. |
| `STT_PROVIDER` | Unset: `deepgram` when `DEEPGRAM_API_KEY` is set, else `groq` | `deepgram` or `groq`: which provider serves every request. |
| `STT_FALLBACK` | `groq` when `GROQ_API_KEY` is set (behind Deepgram) | `groq`, `deepgram` or `none`. Used once, only after a technical failure of the first provider: network, timeout, 5xx, 429 (after the normal retry), 401, 402, or Deepgram selected without its key. |
| `DEEPGRAM_MODEL` | `nova-2` | The Deepgram model, for example `nova-2` or `nova-3`. |
| `DEEPGRAM_LANGUAGE` | `en-IN` | The Deepgram language. nova-2 and nova-3 both list en-IN. |
| `DEEPGRAM_BOOSTING` | `true` | Letter-name boosting on letter items: nova-2 `keywords`, nova-3 `keyterm`. Never on number or word items. |
| `DEEPGRAM_KEYWORD_WEIGHT` | `2` | The nova-2 keyword intensifier (0 to 10). Higher also raises false positives. |
| `DEEPGRAM_MIP_OPT_OUT` | `true` | Sends `mip_opt_out=true`, opting requests out of Deepgram's Model Improvement Program. **Check Deepgram's pricing for the effect of opting out**: Deepgram says to check the pricing impact before setting it to true. Set `false` to stay in the programme. |
| `DEEPGRAM_RETRY_EMPTY_PADDED` | `true` (since Round 6; was `false`) | On an empty transcript from a clearly audible clip, retry once with about 400 ms of silence on each side. |
| `STT_ALLOW_OVERRIDE` | `false` | Lets the /diagnostics/voice sweep override provider, Deepgram model and boosting for a single request. With it off, any override is ignored. |
| `STT_EXPERIMENTAL_ALIASES` | `false` | Accepts the experimental error-aliases: "and"/"an" for N, "two"/"to" for O and Q, "d" for T. With it off they are only counted (`experimentalAliasMatched`). |
| `GROQ_API_KEY` | (none) | Groq's key. Since this round it is the fallback, and the default only when there is no Deepgram key. |

## G1 — Provider layer and the Deepgram adapter

`src/lib/stt/` holds the provider layer:

| File | Contents |
| --- | --- |
| `settings.ts` | Every variable, parsed and bounded |
| `common.ts` | The result contract, the retry budget, redaction |
| `deepgram.ts` | The adapter |
| `wav.ts` | WAV level and padding |

`runTranscription` picks the provider and writes the one log line per attempt.
Groq's code moved behind it unchanged: the same request, the same one retry,
and the same hallucination guard.

**The Deepgram request**

`POST https://api.deepgram.com/v1/listen` (REST, no SDK), with:
- the header `Authorization: Token <DEEPGRAM_API_KEY>`;
- the browser's 16 kHz mono WAV as the body;
- the parameters `model`, `language`, `smart_format=false`, `punctuate=false`,
  `numerals=false` and `mip_opt_out`.

`endpointing` and `utterance_end_ms` are streaming-only, so they are never
sent.

**Boosting**

Boosting applies to letter items only. The browser now sends `itemKind`, and
Math and number items are never boosted. The terms are letters' spoken forms
only:

> ay, bee, see, dee, ee, eff, gee, aitch, haitch, eye, jay, kay, el, em, en,
> pee, cue, ar, ess, tee, vee, double u (nova-3 only), ex, why, zed, zee.

- Bare single letters are never sent.
- Common words and fillers are never sent either (you, oh, be, are, sea, tea).
  Boosting them would raise false accepts on silence. So U and O have no boost
  term.
- **nova-2:** `keywords=term:weight` (weight `DEEPGRAM_KEYWORD_WEIGHT`, single
  words only).
- **nova-3:** `keyterm=term`, the parameter repeated per term, with no
  weights; "double u" is sent as `double%20u`.

**The result**

- **Read from the reply:** transcript, confidence, and each word's confidence
  (shown, never used to decide), plus the provider, model, language and
  latency.
- **Empty transcript:** `empty_transcript`, so the child sees "I didn't hear
  you". It is also flagged `emptyOnStrongSignal` when the clip was clearly
  audible: the recorder's raw peak is at least 0.02. The browser sends that
  peak as `signalPeakRms`; if it is missing, the WAV's own level is used.
- **401, 402, 403:** `upstream_rejected` (provider_rejected), never retried,
  and the HTTP status and Deepgram's `err_code` show in telemetry.
- **429, 5xx, timeouts, dropped connections:** the existing one-retry budget.
- **No Whisper-only checks:** Deepgram has no `no_speech_prob` or
  `avg_logprob`, so the server's Whisper guard never runs on its results and
  the browser's weak-signal checks see no Whisper signals. The filler,
  whole-answer, more-than-3-words and echo rules apply as before.

## G2 — Fallback, diagnostics override, padded retry

**Fallback (`STT_FALLBACK`)**
- It is used **once**, and **only** after a technical failure:
  - a timeout or a dropped connection;
  - a 5xx;
  - a 429 after the normal retry;
  - a 401 or 402;
  - Deepgram selected without its key.
- It is never used for an empty transcript, a guarded result, a 403 or 400,
  or any answer, right or wrong.
- The fallback keeps 37.5% of the 8 s budget (3 s), so even a Deepgram
  timeout falls back within the browser's 11 s limit.
- `fallbackUsed` and `fallbackFrom` record it (for example
  `deepgram:upstream_rejected:401`).

**Override (`STT_ALLOW_OVERRIDE`)**
- With the flag on, one request may choose its provider, its Deepgram model
  (`nova-2` or `nova-3`) and boosting. Unknown values are dropped.
- With the flag off, every override is ignored. `overrideRequested` and
  `overrideApplied` say which happened.
- The sweep configurations that use it, none of them a default:
  - `deepgram-nova-2` and `deepgram-nova-2-plain`;
  - `deepgram-nova-3` and `deepgram-nova-3-plain`;
  - `groq-whisper`.
- They run on the same recording, so nova-2 and nova-3 can be compared in
  production without a redeploy.

**Padded retry (`DEEPGRAM_RETRY_EMPTY_PADDED`)**
- When on, a clearly audible clip that comes back empty is retried once, with
  about 400 ms of silence added on each side.
- `paddedRetry` records the outcome: `transcript`, `empty` or `failed`.

## G3 — Aliases

**The main table**

It gains only genuine spellings of the letter names:
- "wye" for Y;
- "yew" for U, a homophone like the existing sea, tea and pea.

Tests now fail if:
- any normalised alias, with or without repeats, is accepted for more than
  one letter ("dee" is D only, never T);
- letter and number forms share anything but the documented "oh" (O, and
  zero);
- any letter-only alias is accepted on a Reading or Math number item.

**The experimental list** (`EXPERIMENTAL_LETTER_ALIASES`, off by default)

| Letter | Aliases |
| --- | --- |
| N | and, an |
| O | two, to |
| Q | two, to |
| T | d |

- These are the live test's recognition errors, so they never join the main
  table.
- `STT_EXPERIMENTAL_ALIASES=true` on the server turns them on. The switch
  travels with each result, so it needs no rebuild.
- With it off, the answer stays wrong but telemetry records
  `experimentalAliasMatched` (and the alias). That shows how often each one
  would fire.
- They apply to letter items only, as the whole answer only. The scorer is
  otherwise unchanged.

## G4 — Where to see it

**Telemetry** (`reading_unmatched_transcript_log.telemetry`, one row per
attempt, where `event_type = 'voice_attempt'`) gains these fields:
- `sttProvider`, `sttModel`, `sttLanguage`;
- `boosting`, `boostTermCount`, `sttConfidence`;
- `fallbackUsed`, `fallbackFrom`;
- `emptyOnStrongSignal`, `paddedRetry`, `overrideApplied`;
- `experimentalAliasMatched`, `experimentalAlias`, `experimentalAliasesOn`.

They sit next to the existing `providerStatus`, `providerError`,
`providerLatencyMs` and `roundTripMs`. The server log line (`[voice-stt]` and
`[voice-stt-failure]` in Vercel Logs) carries the same provider facts, never
the key, the audio or the transcript.

**`/api/health/voice`** adds:
- `sttProvider`, `model`, `language`, `boosting`, `sttFallback`;
- `deepgramKeyPresent`, `groqKeyPresent`;
- `overrideAllowed`, `experimentalAliases`.

These are names and booleans only. `sttKeyPresent` and `providerReachable`
now follow the active provider. Deepgram is probed by listing projects, which
transcribes nothing; a 403 there still counts as a recognised key.

**`/diagnostics/voice`**
- It shows the server's provider and settings.
- The self-test names the provider and any missing key.
- The sweep's table and CSV add provider, language, boosting, fallback,
  empty-on-strong, experimental alias and override applied.

## How to switch provider and model in Vercel

1. Vercel, then the project, then **Settings** and **Environment Variables**.
2. Add `DEEPGRAM_API_KEY` (mark it **Sensitive**) for the scopes that should
   use Deepgram: Preview first, then Production. Keep `GROQ_API_KEY`; it is the
   fallback.
3. Optionally set `STT_PROVIDER=deepgram`. Without it, Deepgram is used
   whenever its key is set.
4. Model: `DEEPGRAM_MODEL=nova-2` (default) or `nova-3`. Boosting:
   `DEEPGRAM_BOOSTING=true` (default) or `false`.
5. **Redeploy** the deployment you changed. Server environment variables take
   effect only on a new deployment.
6. Check `https://<deployment>/api/health/voice`. It must show
   `"sttProvider":"deepgram"`, `"deepgramKeyPresent":true`,
   `"providerReachable":true` and the model.
7. To go back to Groq without deleting anything, set `STT_PROVIDER=groq` and
   redeploy.

To compare models without redeploying each time:
- set `STT_ALLOW_OVERRIDE=true` on the preview, and redeploy once;
- on `/diagnostics/voice`, tick `deepgram-nova-2` and `deepgram-nova-3` (and
  their `-plain` forms) in the sweep;
- check that rows show `override applied: yes`;
- turn the flag off again before production.

## How to read the telemetry

The examples are SQL for the Supabase SQL editor. Every row is an attempt,
with no learner id or audio. Filter out sweep and test rows:

```sql
-- Outcome by provider and model over the last 7 days (real attempts only)
select telemetry->>'sttProvider' as provider, telemetry->>'sttModel' as model,
       telemetry->>'outcome' as outcome, count(*)
from reading_unmatched_transcript_log
where event_type = 'voice_attempt'
  and (telemetry->>'sweep') is distinct from 'true'
  and (telemetry->>'test') is distinct from 'true'
  and created_at > now() - interval '7 days'
group by 1, 2, 3 order by 1, 2, 3;

-- Empty transcripts on clearly audible clips, per expected letter
select telemetry->>'expectedAnswer' as letter, count(*)
from reading_unmatched_transcript_log
where event_type = 'voice_attempt' and (telemetry->>'emptyOnStrongSignal') = 'true'
group by 1 order by 2 desc;

-- How often the experimental aliases would fire (switch off)
select telemetry->>'expectedAnswer' as letter, telemetry->>'experimentalAlias' as alias, count(*)
from reading_unmatched_transcript_log
where event_type = 'voice_attempt' and (telemetry->>'experimentalAliasMatched') = 'true'
group by 1, 2 order by 3 desc;

-- Fallbacks and why
select telemetry->>'fallbackFrom' as first_failure, count(*)
from reading_unmatched_transcript_log
where event_type = 'voice_attempt' and (telemetry->>'fallbackUsed') = 'true'
group by 1 order by 2 desc;
```

How to read them:
- **Many `emptyOnStrongSignal`:** Deepgram is dropping short clips. Try
  `DEEPGRAM_RETRY_EMPTY_PADDED=true` on the preview and compare `paddedRetry`.
- **Many `fallbackUsed`:** look at `fallbackFrom`. 401 means a bad key, 402
  means no credit, 429 means a rate limit.
- **A letter's experimental alias firing often, and nothing else:** that
  suggests turning `STT_EXPERIMENTAL_ALIASES` on. Check first that the same
  word does not show up on the silence and noise sweep rounds.

## Problems hit in Round 4

| # | Problem | Root cause | Resolution |
| --- | --- | --- | --- |
| 1 | `tsc`: a `Buffer` is not a `BlobPart` after moving the Groq call into a function | The parameter was typed `Buffer` (`ArrayBufferLike`), while `Buffer.from(base64)` is `Buffer<ArrayBuffer>` | Typed the parameter as `Buffer<ArrayBuffer>` |
| 2 | A schema test passed for the wrong reason | It called `runTranscription` directly, which skips validation | Exported the parser (`parseTranscriptionInput`) and tested it |
| 3 | The sweep panel said "did not answer" while the health check was still running | One state served both "not yet" and "failed" | Added a "checking..." state; verified in the dev preview |
| 4 | Four wrong assertions in my new tests | The self-test row field is `reason`, not `detail`; "provider" is a substring of `providerError`; a stray `transcript: undefined`; a quoting slip in a patch script | Fixed the assertions; no product change |
| 5 | Existing tests pin `getVoiceHealth()`'s exact shape and the sweep CSV header | The new fields would have changed both | Health fields are merged in by the route (`getSttHealth`); the panel's CSV adds the provider columns with `rowsToCsv(rows, true)`. No existing test was changed |

No milestone needed a simpler alternative, and none is blocked. No test was
deleted, skipped, loosened or changed. No real Deepgram or Groq call was made:
every provider reply in the tests is a mock. The one browser check rendered
/diagnostics/voice, whose health check lists Groq's models (non-billable), as
before.

## Not verified without real calls and voices

- **Recognition quality:** how often nova-2 or nova-3 hears a child's letter,
  with or without boosting.
- **Deepgram's API details:**
  - the exact `err_code` strings (the tests use plausible ones; the code keys
    on the HTTP status);
  - whether listing projects answers 2xx or 403 for a usage-only key;
  - the effect of `mip_opt_out=true` on pricing.
- **Padded retry:** whether padding actually turns empty transcripts into
  words.

---

# Round 5 — Why does the app do worse than Deepgram's playground? (D1–D5)

The same speech gets better results in Deepgram's playground than through the
app. This round adds **diagnostics only**, to find out why. No production
behaviour or default changed:
- the learner screens request the same microphone settings as before;
- they record the same way;
- they send the same audio;
- they score it the same way.

| Milestone | Commit |
| --- | --- |
| D1 constraints requested / applied, recorder format | `59021fc` |
| D2 diagnostics-only microphone processing switch | `9e818fd` |
| D3 download the exact clip; header, level and trim checks | `2b64e29` |
| D4 exact provider request, raw provider text, scorer verdict | `c5914cd` |
| D5 tests and these docs | this commit |

## What can differ between the app and the playground

The app does not send what the microphone recorded. The browser records
(with its own noise suppression and auto gain), and then the app processes
the clip before sending it:
- it decodes it to 16 kHz mono;
- it trims it to the speech;
- it applies a safe gain (up to ×8);
- it sends it as a 16-bit WAV.

The playground gets whatever file you give it. Each of these steps can change
what Deepgram hears, and the new fields show each one.

**Seen while building this.** In a quick check in a Chromium browser with a
synthetic microphone:
- **Container:** the production recorder's preference list chose
  `audio/mp4;codecs=opus`. The sweep's own recorder prefers WebM. So check
  `MediaRecorder.mimeType` on your devices.
- **Trim and gain:** the processed clip was trimmed from 1960 to 1070 ms and
  amplified ×2.89. That raised its peak from 0.31 to 0.89.

Neither is proof of a cause. They are exactly what the comparison below is
for.

## How to run the comparison test

You need a preview with:
- `VITE_ENABLE_VOICE_DIAGNOSTICS=true`;
- `DEEPGRAM_API_KEY` (and the Round 4 variables).

Use the device and browser where the app does worse.

1. Open `https://<preview>/diagnostics/voice`.
2. Leave **Microphone processing** on *As production (default)*. Press
   **Start self-test** and say "A" clearly.
3. Under **Capture details**, read:
   - **Applied by the browser:** were noise suppression and auto gain on?
     What sample rate?
   - **MediaRecorder.mimeType:** webm, ogg or mp4?
   - **Sent clip: header check:** it should be `wav 16000 Hz 1 ch 16-bit PCM`
     with `data N/N bytes (ok)`. A `MISMATCH` means a broken WAV.
   - **VAD / trim:** how much was cut, and the gain.
   - **Provider and scorer:** what Deepgram said, and what the app decided.
4. Press **Download exact clip sent** and **Download original recording**.
   Both come from the browser's memory; nothing is stored on a server.
5. In Deepgram's playground, upload **both** files with the same settings as
   the app. Copy them from **Query sent (no key)**: model, language,
   `smart_format=false`, `punctuate=false`, `numerals=false`, and the
   keywords. The playground's defaults differ (it formats and punctuates by
   default).
6. Repeat steps 2–5 with **Noise suppression OFF**, **Auto gain OFF** and
   **Noise suppression OFF + auto gain OFF**.
7. For many letters at once: in the sweep, tick these configurations:
   - `safe-default`;
   - `mic-ns-off`, `mic-agc-off`, `mic-ns-agc-off`, `mic-all-off`;
   - with `STT_ALLOW_OVERRIDE=true`: `deepgram-nova-2` / `deepgram-nova-3`.

   Then run A–Z. Every row has **sent** and **original** download buttons, and
   the debug columns are in the CSV.

**How to read the result:**

| What you see | What it means | Where to look next |
| --- | --- | --- |
| The playground is right on the **original** and wrong on the **sent** clip | Our processing changes the audio for the worse | VAD / trim (cut too much?), gain (peak near 1.0?), the 16 kHz conversion |
| The playground is wrong on **both**, but right on the same speech recorded in the playground itself | The capture: the browser's processing or the container | Try the D2 presets; compare **Applied by the browser** and **MediaRecorder.mimeType** |
| The playground and the app get the same text | The audio is fine; the difference is the request | Compare **Query sent** with the playground's settings (keywords, model, language, formatting) |
| **Provider's own text** is the right letter, but **Scorer decision** is `not_heard` or `wrong` | Deepgram heard it; our rules rejected it | **Scorer reason** (e.g. `not_whole_answer`, `hint_echo`, `filler_with_weak_signal`) |
| **Provider's own text** is wrong or `""` | Deepgram heard it wrong, or heard nothing | the audio checks above |

## What each new field means

**D1: capture.** These are on telemetry, in Capture details, and in the sweep
(as `micRequested`/`micApplied`).

| Field | Meaning |
| --- | --- |
| `constraintsRequested` | The audio constraints passed to `getUserMedia` (`"browser-default"` means `audio: true`, today's production setting) |
| `constraintsSource` | `config` (the active configuration, as production) or `diagnostics` (a D2 preset) |
| `trackEchoCancellation`, `trackNoiseSuppression`, `trackAutoGainControl` | What the browser says it applied (`track.getSettings()`). It can differ from what was asked; null means not reported |
| `trackSampleRate`, `trackChannelCount` | The microphone track's rate and channels as the browser reports them |
| `recorderMimeType` | `MediaRecorder.mimeType`: the container and codec actually recorded |
| `recordingMode`, `chunkCount` | `single_blob` (start() without a timeslice, one chunk at stop) or `timesliced` |

The device id and group id are never kept.

**D2: switch.** On `/diagnostics/voice`, the **Microphone processing**
selector offers these presets, for that one self-test recording only:
- *As production (default)*;
- NS off;
- AGC off;
- NS+AGC off;
- all off;
- all on.

The sweep has `mic-ns-agc-off` next to the existing `mic-*` configurations.
Learner screens call `record()` with no options, exactly as before; a test
checks this.

**D3: the clip.** These are on /diagnostics/voice, and the sweep columns
`clipHeader`, `clipStats` and `vadTrimmed`.

| Field | Meaning |
| --- | --- |
| Download exact clip sent | The very bytes that were base64-encoded and uploaded |
| Download original recording | What MediaRecorder produced, before trim, gain and WAV |
| Header check | WAV: sample rate, channels, bit depth, PCM format, declared vs actual data length (and RIFF size), duration. WebM: sampling frequency, channels, bit depth, live segment size. Ogg: OpusHead channels and input rate. MP4: named, not parsed |
| Duration, peak, RMS | From the WAV samples, or by decoding: duration, the loudest sample (1.0 is clipping), overall RMS, and the loudest 20 ms frame |
| VAD / trim | `TRIMMED: in -> out ms (lead, tail)`, the segmenter and gain; or "not processed: the original recording was sent" |

Clips stay in browser memory until the page is closed or the results are
cleared. They are never in the CSV, and never stored on a server.

**D4: provider and scorer.** These are on telemetry, in the self-test
"Provider and scorer" table, and in the sweep columns.

| Field | Meaning |
| --- | --- |
| `providerQuery` | Deepgram: the exact query string sent (the key is only in the Authorization header). Groq: its form fields, with the prompt shown only by its length |
| `contentTypeSent` | The Content-Type of the audio sent (`audio/wav` for a processed clip) |
| `providerTranscript` | The provider's own text before any guard or scoring (untrimmed, up to 200 characters). `""` means it returned nothing. Never in the server log |
| `scorerDecision` | What the app decided: `accepted`, `wrong`, `not_heard` or `technical` |
| `scorerReason` | Why. For example: `match`, `mismatch`, `mismatch (experimental alias "two" is off)`, `not_whole_answer`, `hint_echo`, `filler_with_weak_signal`, `empty_transcript`, `upstream_rejected` |

**Telemetry query.** This separates "Deepgram heard it wrong" from "we
rejected it":

```sql
select telemetry->>'expectedAnswer' as letter,
       telemetry->>'providerTranscript' as deepgram_said,
       telemetry->>'scorerDecision' as decision,
       telemetry->>'scorerReason' as reason,
       telemetry->>'recorderMimeType' as mime,
       telemetry->>'trackNoiseSuppression' as ns,
       telemetry->>'trackAutoGainControl' as agc
from reading_unmatched_transcript_log
where event_type = 'voice_attempt'
  and (telemetry->>'sweep') is distinct from 'true'
order by created_at desc
limit 200;
```

## Problems hit in Round 5

| # | Problem | Root cause | Resolution |
| --- | --- | --- | --- |
| 1 | An existing test failed: "the prompt is never logged" | My Groq `providerQuery` included the Whisper prompt, and the query is on the log line | The query records only the prompt's length |
| 2 | An existing G1 test failed | It pins `parseDeepgram()`'s exact output, and I had added a field | The raw text is read by a separate `deepgramRawTranscript()`; `parseDeepgram` is unchanged |
| 3 | A patch anchor matched twice in the sweep runner | The Whisper row and the browser-recognizer row build the same fields | Anchored on the line after it |
| 4 | A test file append failed in the shell | Apostrophes in a heredoc | Wrote the block to a file and appended it |
| 5 | The constant-tone browser check produced no clip | A steady tone has no speech above the noise floor, so the too-quiet gate correctly refused it | Re-ran with a tone burst between silences; the clip, its analysis and both downloads worked |
| 6 | The header note called an MP4 recording "AAC" | Chrome records MP4 with Opus | Neutral note: the codec is in `MediaRecorder.mimeType` |

No test was deleted, weakened or changed; all new tests are in
`tests/capture-debug.test.tsx`. No provider was called: the browser check
blocked the transcription request.

---

# Round 6 — final tuning (T1–T8)

## What this round changes

It starts from a real A–Z run: one speaker, one laptop, nova-2. It gave 14
accepted, 9 wrong and 3 not heard. Every new behaviour has a kill switch.

| Milestone | Commit | What it does |
| --- | --- | --- |
| T1 consonant onset | `af685f7` | Keep 300 ms before the detected speech and 250 ms after (was 250 / 300) |
| T2 same-letter repeats | `510eb89` | "b bee", "ee ee": every word a form of the expected letter is accepted |
| T3 padded retry | `6baaf6a` | On by default; telemetry `paddedRetryUsed` / `paddedRetryResult` |
| T4 close tries | `3976715` | A bare vowel ("ee" for G) is "close"; the next same try is accepted leniently |
| T5 confusion hints | `025c060` | F as "ess", P as "bee", U as "cue": still wrong, with a targeted on-screen line |
| T6 devices | `0faf8b0` | `deviceClass` in telemetry; the mp4 and webm paths reach the same WAV |
| T7 nova-3 / override | `85bcf79` | nova-3 uses keyterm only; a loud warning when a sweep override is not applied |
| T8 replay, docs | this commit | The real run replayed as a test; these docs |

**The run replayed** (`tests/stt-tuning-t8-replay.test.ts`, every switch at
its default). Before this round: 14 accepted, 9 wrong, 3 not heard. With it:

| Outcome | Count | Letters |
| --- | --- | --- |
| Accepted first time | 15 | B ("b bee", newly), C, D, E, H, I, L, M, N, Q, S, W, X, Y, Z |
| Close, then accepted on the repeat | 5 | G, T, V ("ee"); J, K ("ay") |
| Wrong, with a targeted hint | 3 | F ("ess"), P ("bee"), U ("cue") |
| Wrong | 1 | O ("cool") |
| Not heard | 2 | A, R (empty, and empty again after the padded retry) |

The repeats count only when the child actually says the bare vowel again.

## T1 — Keep the consonant onset

The speech window is found by level (`clipProcessing.detectSpeechRegion`). A
quiet consonant onset is below that level, so it survives only through the
pre-roll that `trimToSpeech` keeps.

- **The padding:**
  - before the speech: 300 ms (was 250);
  - after it: 250 ms (was 300).
- **Overrides:** `VITE_CAPTURE_PREROLL_MS` and `VITE_CAPTURE_TAIL_MS`
  (build-time, public). Setting them to 250 / 300 restores the old trim, which
  is the kill switch.
- **Bounds:** the padding is clamped to the recording.
- **Decisions:** silence, noise and too-quiet use only the unpadded window.
- **Tests:**
  - a 60 ms consonant 120 ms before the vowel stays in the clip;
  - one 230–290 ms before it is kept whole only by the new pre-roll.
- **Sweep:** `trim-current` (250 / 300) and `trim-wide` (500 / 400) re-trim
  the same take as `safe-default`, so the three windows are compared on one
  recording.

The trim causing G, T and V to come back as "ee" is **not proven**. The sweep
comparison is how to find out.

## T2 — Same-letter repeats

A transcript of 2–3 words, all forms of the expected letter, is accepted:
"b bee", "ee ee", "gee g", "double u w". These are still not accepted:

| Example | Result |
| --- | --- |
| "b see" (mixed letters) | not heard |
| "b um" (unrelated words or fillers) | not heard or wrong |
| "you you" (the "you" filler exception) | not heard or wrong |
| More than 3 words | not heard (`too_many_words`) |
| A filler on a weak clip | not heard |

Kill switch: `STT_SAME_LETTER_REPEATS` (default `true`).

## T3 — Padded retry on by default

`DEEPGRAM_RETRY_EMPTY_PADDED` now defaults to `true`; `false` turns it off.
It runs:
- once only;
- only on an empty transcript from a clearly audible clip;
- only if time remains in the budget.

If no time remains, it is reported as `skipped`, never counted as run.

Telemetry:
- `paddedRetryUsed`: whether it ran;
- `paddedRetryResult`: `transcript`, `empty`, `failed` or `skipped`.

Two existing tests encoded the old default. They were updated to the new
default without weakening them: the "off" test now sets `false` explicitly.

## T4 — Close tries for a dropped consonant (letter lessons only)

A transcript that is only a bare vowel is "close", not wrong:

| Vowel forms | Letters |
| --- | --- |
| "ee", "e" | B, C, D, G, P, T, V, Z |
| "ay", "a", "ey", "eh" | J, K |

On a close try:
- the screen shows "Very close! Say the whole letter: gee";
- the child tries again;
- it is not a counted attempt, records no learning attempt and starts no
  remediation.

If the **immediately next** attempt on the **same** item is again a bare
vowel of that family:
- it is accepted, recorded as a *close* match;
- telemetry gets `acceptedLenient=true` and
  `leniencyReason=vowel_only_second_try`.

Anything else resets it: a wrong answer, a not-heard try, a failed recording,
or a new item. E with "ee" and A with "ay" pass normally.

- **Kill switch:** `STT_LENIENT_VOWEL_RETRY` (default `true`).
- **Sweep:** has one try per prompt, so it counts a close try as not accepted
  (`close_vowel_only:ee`).
- **Telemetry:** `scorerDecision` is `close`.

## T5 — Targeted hints for real confusions

The answer stays **wrong** and still counts. Only the on-screen line changes,
from one small table (`reading/letterTries.CONFUSION_HINTS`), text only:

| Expected | Heard as | On screen |
| --- | --- | --- |
| F | S ("ess") | Close! F starts with a soft 'ff' sound. Try 'eff'. |
| P | B ("bee") | P starts with a puff of air: 'puh-pee'. |
| U | Q ("cue") | U starts with 'y': 'yoo'. |

- **When:** only when the whole transcript is the other letter's name, on the
  first wrong try.
- **Kill switch:** `STT_CONFUSION_HINTS` (default `true`).
- **Telemetry:** `hintShown` (e.g. `F_as_S`).

## T7 — nova-3, and the sweep's override

**nova-3:** `DEEPGRAM_MODEL=nova-3` sends `keyterm`, made of the letter
spoken forms with no weights and no bare letters. It never sends `keywords`.

**Why the sweep's `deepgram-nova-3` rows ran as nova-2:** the server ignores
overrides unless `STT_ALLOW_OVERRIDE=true`, and its default is off. A test
sends a real sweep request through the server's own parser, and the override
arrives intact. So there was no bug in sending it.

Rows now say so loudly:
- `overrideRequested` and `overrideReceived`;
- `overrideWarning`, for example "OVERRIDE NOT APPLIED: the server has
  STT_ALLOW_OVERRIDE off; this row ran as deepgram nova-2, not deepgram
  nova-3";
- a red alert above the summary;
- a marked summary line;
- the warning in the panel CSV.

To compare models, set `STT_ALLOW_OVERRIDE=true` on the preview and
**redeploy**.

## New and changed variables

| Variable | Where | Default | What it does |
| --- | --- | --- | --- |
| `VITE_CAPTURE_PREROLL_MS` | build (public) | `300` | ms kept before the detected speech; `250` restores the old trim |
| `VITE_CAPTURE_TAIL_MS` | build (public) | `250` | ms kept after it; `300` restores the old trim |
| `STT_SAME_LETTER_REPEATS` | server | `true` | Accept "b bee" (every word a form of the expected letter) |
| `STT_LENIENT_VOWEL_RETRY` | server | `true` | Letter lessons: a bare vowel is "close"; the next same try is accepted |
| `STT_CONFUSION_HINTS` | server | `true` | On-screen hints for F/"ess", P/"bee", U/"cue" (still wrong) |
| `DEEPGRAM_RETRY_EMPTY_PADDED` | server | **`true`** (was `false`) | One padded retry on an empty transcript from a clearly audible clip |

The three server switches travel with every result, so turning one off in
Vercel needs a redeploy of the server only, not a client rebuild. The
`VITE_` values are baked into the build.

## New telemetry fields

| Field | Meaning |
| --- | --- |
| `paddedRetryUsed` / `paddedRetryResult` | Whether the padded retry ran, and what it produced |
| `scorerDecision` | Now also `close` |
| `acceptedLenient` / `leniencyReason` | A lenient second-try acceptance |
| `hintShown` | Which targeted hint was shown |
| `deviceClass` | mobile / tablet / desktop / unknown |

## Problems hit in Round 6

| # | Problem | Root cause | Resolution |
| --- | --- | --- | --- |
| 1 | Two screen tests could not find "Your turn" | After a wrong or not-heard attempt the control is "Try again" | The test helper presses whichever attempt control is shown |
| 2 | Two existing tests asserted the old padded-retry default | The default changed on purpose (T3) | Updated to the new default; the off path is still tested |
| 3 | A retry due but out of time read as "failed" | One value served both "ran and failed" and "never ran" | Added `skipped`; `paddedRetryUsed` counts only real runs |
| 4 | Several exact CSV-header tests constrain new columns | They pin column order and suffixes | New columns sit inside the debug set, before the columns those tests pin |

No milestone needed a simpler alternative, and none is blocked. No test was
deleted or weakened. No provider was called.


## Testing on a laptop, a phone and a tablet

Telemetry now records `deviceClass` with every attempt: `mobile`, `tablet`,
`desktop` or `unknown`. It comes from coarse hints only:
- `navigator.userAgentData.mobile`;
- a coarse pointer (or touch points when `matchMedia` is missing);
- whether the screen's short side is under 600 px.

It never stores a device id, a model name or an exact size. (Telemetry
already had a `userAgent` field from the Round 1 audit, which is unchanged;
see the final report.)

The recording path differs by browser:
- desktop Chrome usually records `audio/webm;codecs=opus`;
- Safari on iPhone and iPad records `audio/mp4`;
- this Chromium build preferred `audio/mp4;codecs=opus`.

A test drives the real recorder with a mocked MediaRecorder on both the mp4
and the webm path. Both are decoded, trimmed and converted to the same
16 kHz mono 16-bit WAV.

**For each device (laptop, phone, tablet):**

1. Use the preview with `VITE_ENABLE_VOICE_DIAGNOSTICS=true` and a Deepgram
   key. Use the browser the learner will use: Chrome on Android, Safari on
   iPhone and iPad.
2. Open `/diagnostics/voice` and run the self-test once. Check under
   **Capture details**:
   - **Device class:** it should be `mobile` for a phone, `tablet` for a
     tablet, `desktop` for a laptop.
   - **MediaRecorder.mimeType:** webm or mp4.
   - **Applied by the browser:** noise suppression, auto gain and sample rate.
   - **Sent clip: header check:** `wav 16000 Hz 1 ch 16-bit PCM ... (ok)`.
3. Run the sweep's A–Z with `safe-default`, `trim-current` and `trim-wide`.
   Add `mic-ns-agc-off` on the phone. Then run 10 silent and 10 background
   noise. Copy both CSV boxes.
4. Do one real Reading letter lesson on the device: say a few letters right,
   one with only the vowel ("ee" for G), and F as "ess".
5. Send back the CSVs and the device and browser names. Telemetry is
   filtered by `deviceClass`:

```sql
select telemetry->>'deviceClass' as device, telemetry->>'scorerDecision' as decision, count(*)
from reading_unmatched_transcript_log
where event_type = 'voice_attempt' and (telemetry->>'sweep') is distinct from 'true'
group by 1, 2 order by 1, 2;
```

**Phone-specific checks:**
- **Keep the screen on.** A locked screen stops recording.
- **Hold the phone where a child would.**
- **Watch for `emptyOnStrongSignal` or `too_quiet`.** If they show up often,
  compare `mic-ns-agc-off` with `safe-default` in the sweep.

---

# Round 7 — accent aliases and very quiet clips (A1–A4)

A real A–Z test on nova-3 heard:

| Letter | Heard as |
| --- | --- |
| H | "hatch" (laptop), "hedge" (phone) |
| R | "raw" (phone; the speaker says "arr") |
| I | "hi" (both devices) |
| K | empty, on one very quiet clip (peak 0.0078) |

## A1 — Accent aliases (`STT_ACCENT_ALIASES`, default on)

`spokenForms.ACCENT_LETTER_ALIASES` adds these, accepted as the **whole
answer**, for **that letter only**:

| Letter | Added | Already there |
| --- | --- | --- |
| H | "hatch", "hedge" | |
| R | "raw", "arr" | "are", "ar" |

- **Why a separate table:** they sit beside the main table, not in it, so the
  switch can turn them off. With it off, the behaviour is as before: "hatch"
  is wrong, and "hedge" is back on the never-accept list for H too.
- **Telemetry:** an acceptance records `accentAliasMatched=<word>`, and the
  scorer reason is `accent_alias:<word>`.
- **Boosting:** nothing was added to Deepgram's keyterm or keywords.

Tests check that:
- no accent word matches two letters, a number word or another list;
- each word stays wrong for every other letter ("raw" for B, "hatch" for I);
- a sentence or repeat containing one is not accepted;
- the filler, more-than-3-words and silence rules are unchanged.

**"hedge" was on `NEVER_LETTER_ANSWERS` since the Round 2 sweep.** It stays
there for every letter except H, and for H too when the switch is off.

## A2 — "hi" for I (experimental)

"hi" for I is in `EXPERIMENTAL_LETTER_ALIASES` only:
- off by default, behind `STT_EXPERIMENTAL_ALIASES`;
- off: it is wrong, and telemetry records `experimentalAliasMatched` with the
  alias "hi";
- on: it is accepted.

## A3 — Very quiet clips

**Before:** a clip passes the recorder's too-quiet gate when its speech stands
out from a quiet room, even at a very low level. The K clip at peak 0.0078 was
like that. It was sent; if Deepgram returned nothing, the child saw the
generic not-heard line ("I didn't hear you. Say it a bit louder!").

**Now:** a not-heard result from a recording whose **measured** raw peak is
below `HEARD_THRESHOLDS.weakPeakRms` (0.02) shows the too-quiet state ("Say it
a bit louder, or come closer!"). This applies in Reading and Math
(`listenIssue.quietAware`). It covers:
- an empty transcript;
- the guard;
- a filler on a weak clip.

**Unchanged:**
- no gain;
- no thresholds;
- nothing more reaches the provider;
- an unmeasured level (the analyser unavailable) keeps the old line;
- the attempt is still never counted against the child.

## Variables

| Variable | Default | What it does |
| --- | --- | --- |
| `STT_ACCENT_ALIASES` | `true` | Accept "hatch"/"hedge" for H, "raw"/"arr" for R |
| `STT_EXPERIMENTAL_ALIASES` | `false` | Now also covers "hi" for I |

No new Vercel setting is needed: the switch defaults on, and the experimental
list stays off.

## Update — "hi" for I moved into the accent group

"hi" for I was heard on both devices. It is now in `ACCENT_LETTER_ALIASES`,
next to "hatch"/"hedge" (H) and "raw"/"arr" (R):
- **Switch:** behind `STT_ACCENT_ALIASES` (default on), no longer the
  experimental list.
- **Telemetry:** an acceptance records `accentAliasMatched=hi`.
- **Scope:** whole answer only, for I only. "hi there", "I said hi" and
  "hi hi" are not accepted.

The collision test covers "hi" like every accent word. It is not a Deepgram
boost term. With `STT_ACCENT_ALIASES=false` it is wrong again;
`STT_EXPERIMENTAL_ALIASES` no longer affects it.
