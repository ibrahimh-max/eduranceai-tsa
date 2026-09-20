# ElevenLabs audio pipeline — audit, 2026-09-21

Investigated first, per instructions: is the pipeline actually wired
correctly end to end, and is anything missing. **Nothing was generated in
this round** — no API key was used, no MP3s were created. This is a
findings report plus the fixes that were code-only (manifest content,
playback call sites), with the exact command for you to run once you have
a key and voice ID.

## Why it sounds robotic today

`public/audio/` contains exactly two files: `action.wav` and
`welcome.mp3` — both landing-page assets, unrelated to Reading/Writing/Math
practice content. **Zero MP3s have ever been generated for any practice
item**, in any domain, confirming your suspicion: the pipeline was built
but `scripts/generate-audio.ts` has never actually been run with a real
key. Every "Listen" today falls through to `modules/audio/player.ts`'s
documented fallback — the browser's `speechSynthesis` — which is why it
sounds robotic. This is the pipeline working exactly as designed for the
"no MP3s exist yet" case, not a bug.

## Pipeline traced end to end — found correctly wired

- **`scripts/generate-audio.ts`** — reads `AUDIO_MANIFEST`, skips any clip
  whose file already exists (unless `--force`), calls ElevenLabs'
  text-to-speech endpoint with the manifest's `text`, writes each MP3 to
  `public/audio/<id>.mp3`. Confirmed the import chain resolves cleanly
  under plain `node` (Node 24's native TypeScript support handles this
  script's `.ts` imports with no bundler) by running it with no key set —
  it reached its own "no key" exit cleanly, meaning nothing before that
  point is broken.
- **`modules/audio/player.ts`'s `playClip(id)`** — looks up `id` in the
  manifest, plays the MP3 if the file exists, falls back to
  `speak()` (from `modules/voiceTutor/speak.ts`, unchanged since last
  round's Voice Tutor consolidation) on any load/play error or a missing
  manifest entry. Confirmed unchanged and correct.
- **`useVoiceTutor().speakClip(id)`** — a thin wrapper calling
  `playClip(id)` directly. Confirmed unchanged and correct.
- **Reading** (`routes/reading.tsx`) — already calls
  `voice.speakClip(currentItem.id)` for "Listen", and the manifest already
  covers every letter/number/word item (`READING_CLIPS`, built from the
  same `modules/reading/data/*.ts` files the practice registry uses, so
  the two can never drift out of sync).

## What was missing, and fixed this round

**Math had no manifest coverage at all** — it's new since this pipeline
was built, exactly as you suspected. Two things were wrong:

1. `src/data/audio/manifest.ts` didn't import or list any Math content.
   Added `MATH_NUMBER_CLIPS`: one clip per **numeral value** (0-20), not
   per item — a "recognize", "count-spoken", and "count-tap" item for the
   number 6 all speak the identical word "six", so generating three
   identical MP3s per number would waste ElevenLabs usage for nothing.
   Clip ids follow `math-number-<value>` (e.g. `math-number-6`).
2. `routes/math.tsx` never called `speakClip` at all — it used
   `voice.speakWithFallback(undefined, ...)` unconditionally, which always
   goes straight to `speechSynthesis` and would keep sounding robotic even
   after real MP3s existed. Fixed both call sites ("Listen" and the
   reveal-and-advance fallback after a missed attempt) to call
   `voice.speakClip(\`math-number-${currentItem.label}\`)` instead, the
   same pattern Reading already used.

**Writing needed no changes.** It has no "Listen" button and no other
spoken content anywhere in its UI — it's pure tracing. Confirmed by
grepping `routes/writing.tsx` for any voice/audio call: none exist. There
is nothing to add to the manifest for Writing because there is nothing it
ever speaks.

## What you need to do

Nothing about voice selection or generation was attempted — per your
instruction, no ID was guessed or defaulted to beyond the pipeline's
existing built-in fallback (ElevenLabs' stock "Rachel", which was already
in the code before this round, not something invented now). Pick a real
voice from ElevenLabs' own Voice Library (Voice Lab / shared library) —
filter for a calm, Indian-English or neutral-accented female voice there
directly — and copy its Voice ID.

Once you have both a real key and that voice ID, run:

```bash
ELEVENLABS_API_KEY=<your key> ELEVENLABS_VOICE_ID=<your chosen voice id> node scripts/generate-audio.ts
```

This generates every clip in the manifest that doesn't already have a
file (letters, numbers 0-9, words, Edu's phrase lines, and now the new
Math number clips) in one pass — no `--force` needed for a first run. Add
`--force` only if you ever want to regenerate clips that already exist
(e.g. after switching voices). No code changes are needed on your end
beyond setting those two environment variables for that one command.

## Verification performed

- Confirmed `public/audio/` currently has zero practice-content MP3s.
- Confirmed the manifest → script → player → `useVoiceTutor` chain is
  correctly wired at every step, including the two gaps found and fixed.
- Ran `generate-audio.ts` with no key to confirm its own import chain and
  early-exit behavior are correct (no module resolution errors).
- `tsc --noEmit` and ESLint clean.
- **Not done, deliberately**: calling the real ElevenLabs API, choosing a
  voice, or generating any audio file — reserved for you, per instruction.
