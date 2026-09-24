# Audio fixes, interaction sound effects, line endings — 2026-09-24

## 1. ElevenLabs voice regression

**Root cause:** the 74 generated clips were committed as `d59f44c` on
`feature/voice-and-visual-refresh` *after* PR #20 had already been merged
(merge `59fa56b` took `d59f44c`'s parent, `f486a99`). The clips therefore
never reached `main`, and every branch cut from `main` since has had no
MP3s in `public/audio/` except the landing page's `welcome.mp3`. `playClip`
hit an error on every `/audio/<id>.mp3` and correctly fell back to
`speechSynthesis`. It sounded right only on a checkout of that one feature
branch.

Not the cause (all checked): the manifest paths (`<item-id>.mp3`) are
correct; `playClip` still tries the file before falling back; last round's
preload changes don't touch `/audio/`; Vite serves and copies `public/`
verbatim (all 75 MP3s are in the production build output).

**Fix:** restored exactly the 74 files `d59f44c` added (1.3MB total,
13–23KB each, fetched only when played). They match the current manifest
with nothing stale. The manifest lists 82 clips; the 8 not generated are
`math-number-13` … `math-number-20` (Math only). Those keep the speech
fallback until `scripts/generate-audio.ts` produces them.

**Verified by real playback** in real Chrome, calling the app's own
`playClip` through the dev server with `HTMLMediaElement.play` and
`speechSynthesis.speak` spied: `word-cat`, `letter-a` and `great-job` each
played the real MP3 (served `200 audio/mpeg`, 0.74–0.88s), and speech was
never called. The control, `math-number-13` (no file), fell back to speech,
which proves the check distinguishes the two paths.

## 2. Interaction sound effects

**Existing sounds checked first:** `public/audio/action.wav` is the landing
page's click sound (used only by `src/lib/landing-audio.ts`, with no recorded
source or license). The manifest's `great-job` / `all-done` / `keep-going`
are spoken phrases, not effects. So no suitable UI effects exist.

**Built (plumbing only, silent until files are approved):**

- `modules/audio/playFile.ts`: the single low-level file player. `playClip`
  (voice) and `playSfx` (effects) both use it, so there is one playback
  mechanism.
- `data/audio/sfx.ts`: effect registry, deliberately separate from
  `AUDIO_MANIFEST` (which the ElevenLabs script synthesizes). Every
  `file: null` until approved. An unsupplied effect makes no request.
- `modules/audio/sfx.ts`: `playSfx(id)`, fire-and-forget. No speech
  fallback; a failed file is simply silent and never blocks. Volume
  0.28–0.35, compared with 1.0 for spoken words. Also exposed as
  `useVoiceTutor().playEffect`.
- Triggers (`effectForPhase`, wired in `routes/reading.tsx`): correct →
  `correct`; incorrect / technical-failure → `gentle`; complete →
  `milestone`. They fire only on a phase *transition*, never on mount, so
  every sound follows a learner action. No music, no loops, nothing
  ambient.
- **Sound-effects toggle:** the brief referred to an existing HUD sound
  toggle, but none existed (it was omitted last round). Added one in the
  HUD's top-right slot: 56px, `aria-pressed`, persisted in
  `localStorage`, and hydration-safe. It switches **effects only**. The
  word audio stays on because it is the learning content.

Verified: 7 unit tests, plus a real-Chrome check against the app's modules
(with an existing clip standing in for an effect at runtime only). The
effect played at volume 0.35; toggled off it made 0 plays; a missing file
didn't throw and made 0 speech calls; an unsupplied effect made 0 requests.

### Proposed effect files — awaiting approval (nothing downloaded)

**Source:** Kenney, "Interface Sounds" — https://kenney.nl/assets/interface-sounds
**License:** Creative Commons **CC0** (public domain dedication; commercial
use allowed, no attribution required). Verified on the asset page: 100
files, CC0.

| Effect | Proposed file from the pack | Why |
|---|---|---|
| `correct` | `confirmation_001.ogg` | Short bright rising blip, the standard "success" sound in the pack |
| `gentle` | `pluck_001.ogg` | Soft, neutral single pluck. The pack's `error_*` sounds are deliberately avoided as too negative |
| `milestone` | `confirmation_004.ogg` | Slightly fuller rising chime for finishing a set |

The filenames come from the pack's naming scheme and can only be confirmed
once the zip is downloaded. On approval I'll download the pack (one zip),
audition every candidate (duration < 1s, level, no harsh transients), swap
any that don't fit for the closest alternative, and tell you which files I
used. The pack ships Ogg Vorbis, so the three chosen files will be
converted to WAV/MP3 for Safari/iOS compatibility, committed to
`public/audio/sfx/`, and set in `data/audio/sfx.ts` (with a license note).

## 3. Line endings and lint

Added `.gitattributes` (`* text=auto eol=lf`, plus explicit `binary` for
png/jpg/jpeg/webp/avif/gif/ico/mp3/wav/ogg/woff/woff2/pdf/zip/riv and the
Spline scene `.splinecode`, which is binary data). The repository itself
was already all-LF: `git add --renormalize .` changed nothing in the index.
The CRLF existed only in this Windows working copy (`core.autocrlf=true`).
The working copy was rewritten to LF for exactly the 321 files whose
committed version is LF, with 0 content changes.

**`npm run lint`: ~29,871 → 1,126 errors** (12 warnings). One correction to
the previous report: the CRLF noise was hiding more than "~14 genuine
errors".

- **1,112 `prettier/prettier`** errors in 112 files: real formatting drift
  (line wrapping), not line endings. All auto-fixable with `prettier
  --write`. Left alone because reformatting 112 out-of-scope files belongs
  in its own formatting-only PR. The largest are
  `diagnostic/conceptDictionaryData.ts` (143),
  `diagnostic/localJsonRepository.ts` (74) and
  `adaptive/skillGraph.test.ts` (54).
- **14 other errors**, left as-is:
  - `no-empty` (4): `components/teaching/VoiceTutor.tsx:114, 228, 246`,
    `modules/teaching/ai/useAITeacher.ts:74` (empty `catch {}` blocks)
  - `@typescript-eslint/no-explicit-any` (10):
    `modules/adaptive/database.test.ts:176`, and
    `tests/simple-literacy.test.tsx:19, 26, 27, 54, 57, 64, 65, 71, 320`
    (the protected reading-logic suite; its test doubles)
- 0 errors in any file this change touches.

## Verification

`tsc --noEmit` clean · `npm test` 445/445 + audio 14/14 · `npm run build`
passes · lint clean on all touched files.
