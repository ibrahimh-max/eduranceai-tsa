# Voice Tutor System — consolidation, not a new capability

Reading practice's voice logic was scattered across its own route and
sibling modules, with one genuine duplication already in place (two
byte-identical `speak()` implementations). This document is the
before/after map: what voice-related logic existed, where it lived, and
where it lives now. Nothing about what Reading actually does or sounds
like changed — see "Behavior preservation" below for how each move was
verified.

## The map (before)

| Concern | Lived in | Notes |
|---|---|---|
| Manifest playback + TTS fallback | `modules/audio/player.ts` (`playClip`) | Used only by Reading's "Listen" button. Already domain-agnostic. |
| `item.audio.src`-first + TTS fallback | `routes/reading.tsx` (private `playItemAudio`) | Used only by the "let's say it together" retry fallback. `item.audio.src` is never populated by any item in the registry today — this path always falls through to TTS in practice. |
| Raw `speechSynthesis` wrapper | **Duplicated** — `routes/reading.tsx` (private `speak`) **and** `modules/audio/player.ts` (private `speak`) | Byte-identical (`lang: "en-IN"`, `rate: 0.85`, `pitch: 1.05`, same Chromium-cancel-race workaround comment). This was the one real duplication. |
| Mic capture (MediaRecorder + signal analysis) | `modules/reading/useMicRecorder.ts` | Already fully domain-agnostic — no `ReadingItem` reference anywhere in it. |
| Silence/mute classification | `modules/reading/audioSignal.ts` | Pure math, no reading-specific content. |
| Blob → base64 encoding for the server call | `modules/reading/audioEncoding.ts` | Pure encoding, no reading-specific content. |
| Generic timeout race | `modules/reading/speechEvidence.ts` (`withSpeechTimeout`) | Domain-agnostic; shared the file with the one genuinely reading-specific piece below. |
| Transcript-vs-target matching | `modules/reading/speechEvidence.ts` (`evaluateSpeech`) + `modules/reading/matching.ts` | **Reading-specific** — this is content logic (does the transcript match this letter/word), not voice I/O. Stays in `modules/reading/`. |
| Sarvam transcription call | `src/lib/readingSpeech.functions.ts` (`transcribeReadingAttempt`, a `createServerFn`) | Not moved — see "What was NOT moved" below. |
| Turn-taking / state (listening, speaking, processing) | Nowhere explicit | `busy` (a plain boolean) and `mic.recording` were the only state Reading tracked; there was no unified "what is voice I/O doing" value anywhere. |

## The map (after)

New module: `src/modules/voiceTutor/`

- `speak.ts` — the **one** `speak()` implementation now (both `modules/audio/player.ts` and Reading import it), plus `cancelSpeech()` and `speakWithFallback()` (the generalized `playItemAudio`, taking `src`/`fallbackText` instead of a `ReadingItem` so a non-reading caller can use it).
- `useMicRecorder.ts`, `audioSignal.ts`, `audioEncoding.ts`, `speechTimeout.ts` — moved verbatim (only their internal relative imports changed to point at their new siblings).
- `useVoiceTutor.ts` — the orchestration hook: `state` (`idle`/`speaking`/`listening`/`processing`), `recording`, `supported`, `record()`, `speakClip(id)`, `speakWithFallback(src, fallbackText)`, `cancelSpeech()`, `transcribe(clip, transcribeFn)`.
- `index.ts` — barrel.

`routes/reading.tsx` now consumes `useVoiceTutor()` instead of calling `useMicRecorder`, `blobToBase64`, `playClip`, or `window.speechSynthesis` directly.

## What was deliberately NOT moved, and why

- **`transcribeReadingAttempt` (`src/lib/readingSpeech.functions.ts`) stays put.** It's a `createServerFn` — relocating a server-function file risks subtly changing how TanStack Start resolves its RPC identity, for no benefit (the file's *content* is already vendor-specific by design, not something Voice Tutor should own). Instead, `useVoiceTutor.transcribe()` takes the transcribe function as a parameter — Reading still owns `useServerFn(transcribeReadingAttempt)` and hands it to the hook. Voice Tutor has no opinion on which vendor or server function is behind it, which is exactly what lets Writing (or a future domain) plug in its own transcribe function later without Voice Tutor needing to change.
- **`evaluateSpeech`/`matchTranscript` stay in `modules/reading/`.** These decide whether a transcript is *correct*, which is content-domain logic, not voice I/O orchestration.
- **`modules/audio/player.ts` (the file) stays where it is.** It was already correctly isolated and non-duplicated; moving it would touch the ElevenLabs generation pipeline's import path (`scripts/generate-audio.ts` → `src/data/audio/manifest.ts`) for no reduction in duplication. `useVoiceTutor.speakClip()` composes it rather than absorbing it.

## Behavior preservation

Every move was checked against one rule: if a call site's precedence, fallback text, or timing could change, don't do it.

- **`speak()` consolidation is provably behavior-identical**: the two prior implementations were byte-for-byte identical (same `lang`/`rate`/`pitch`, same cancel-race workaround).
- **`playItemAudio` → `speakWithFallback` is provably behavior-identical for every item in the registry today**: every `ReadingItem.audio.src` is `undefined` (verified by grepping every file under `modules/reading/data/`), so this call has only ever executed its TTS-fallback branch in practice; the branch order and fallback text are unchanged.
- **The record → encode → transcribe sequence keeps its exact shape**: `handleYourTurn` still calls `voice.record()` directly (not folded into a combined "listen" call) specifically so the existing stale-request-version guard between recording and encoding stays exactly where it was. `voice.transcribe(clip, fn)` only replaces the two purely mechanical lines (`blobToBase64` then `withSpeechTimeout(transcribeFn(...))`) — the debug logging immediately before and after those lines, the outer `try`/`catch`, and every subsequent branch (technical failure, no-match, celebrate, retry-then-advance) are untouched.
- **Dev-only debug log tags were left exactly as they were** (`[reading-microphone:...]`, `[reading-speech:...]`) even though the recorder is no longer reading-specific — changing them was judged an unnecessary deviation from "identical," not worth the cosmetic gain in this pass.
- **`voice.state` is new bookkeeping, not new behavior**: nothing in Reading's rendering or button-disabling logic reads it (it still uses its own `busy` boolean, unchanged). It's exposed for the *next* consumer (e.g. Writing) to use, and costs Reading nothing beyond a few extra internal re-renders that produce identical JSX.

## Verification performed

- Full test suite: **415/415 pass**, including `tests/simple-literacy.test.tsx`'s 23 Reading/Writing UI tests (updated only to point their `vi.mock` targets at the new file locations — no assertion changed).
- `tsc --noEmit` and ESLint clean on every touched/new file.
- Confirmed in a live dev server that `/reading` renders and auth-gates identically to before, with no new console errors.
- **Not done**: a human manually speaking into a real microphone and confirming a real Sarvam round-trip post-refactor. Browser automation cannot produce real audio input, and no test-account credentials were available this session. The user was asked and explicitly chose to accept the above (types + tests + line-by-line diff review) as sufficient for this round rather than a live mic session — flagged here so it isn't mistaken for something it isn't.
