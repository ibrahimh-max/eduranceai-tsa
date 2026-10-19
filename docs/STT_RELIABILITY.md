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
