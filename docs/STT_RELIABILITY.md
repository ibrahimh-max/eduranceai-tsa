# Speech recognition reliability (isolated letters, numbers, short words)

Branch `feature/stt-reliability`, from `main` at `577a740`.

The production problem: for a child saying "A", a child saying "C" on purpose,
and a silent child, Groq Whisper returned **"Thank you."**, **"Okay."**,
**"Yes."** — stock phrases Whisper invents on silence, quiet speech and very
short clips — and every one was scored as a wrong answer.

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
