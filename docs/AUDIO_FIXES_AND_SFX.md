# Audio fixes, interaction sound effects, line endings — 2026-09-24

**Update (same day):** the proposed sound effects below were approved.
Section 2 now reflects what was actually shipped — see "Audition results
and final picks" for what was downloaded, measured, and the one swap made
after listening to the analysis (not literally hearing it — see that
section for how "listening" was done without ears).

## 1. ElevenLabs voice regression

**Root cause:** the 74 generated clips were committed as `d59f44c` on
`feature/voice-and-visual-refresh` _after_ PR #20 had already been merged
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
  `milestone`. They fire only on a phase _transition_, never on mount, so
  every sound follows a learner action. No music, no loops, nothing
  ambient.
- **Sound-effects toggle:** the brief referred to an existing HUD sound
  toggle, but none existed (it was omitted last round). Added one in the
  HUD's top-right slot: 56px, `aria-pressed`, persisted in
  `localStorage`, and hydration-safe. It switches **effects only**. The
  word audio stays on because it is the learning content.

**Verified twice:** first with plumbing tests (7 unit tests + a real-Chrome
check using an existing clip as a stand-in file, before any effect files
existed), then again end-to-end with the real shipped files (below).

### Files used — approved, downloaded, and shipped

**Source:** Kenney, "Interface Sounds" — https://kenney.nl/assets/interface-sounds
**License:** Creative Commons **CC0** (public domain dedication; commercial
use allowed, no attribution required). Confirmed on the pack's own
`License.txt` after extracting it, not just the web page. Recorded in
`ATTRIBUTION.md`.

**How "audition" was done without ears:** this session has no audio
output. This environment's bundled `ffmpeg` (Playwright's) turned out to
be a stripped build with no Vorbis/MP3 codec support at all, so I pulled a
full `ffmpeg` build (`ffmpeg-static` via npm, into a scratch directory —
never added to the app's own `package.json`) and used it to decode every
candidate `.ogg`, plus decoded each again independently through a real
browser's Web Audio API to cross-check. From the decoded PCM I measured
duration, peak level (whether it clips), RMS, and **crest factor**
(peak ÷ RMS — a standard measure of how spiky/percussive a sound is; low
= smooth and rounded, high = sharp transient) as an objective proxy for
"harsh" vs "gentle", since I can judge those numbers even without hearing
them.

| Candidate                                      | Duration | Peak               | Crest factor                | Attack           | Verdict                                                                           |
| ---------------------------------------------- | -------- | ------------------ | --------------------------- | ---------------- | --------------------------------------------------------------------------------- |
| `confirmation_001` (correct)                   | 290ms    | 0.90 (no clipping) | 3.31 (smooth)               | 0.5ms            | **Used as approved**                                                              |
| `confirmation_004` (milestone)                 | 490ms    | 0.90 (no clipping) | 3.50 (smooth)               | 152ms slow swell | **Used as approved** — the slow attack is a rising chime, fitting for a milestone |
| `pluck_001` (originally proposed for "gentle") | 100ms    | **1.006 — clips**  | **10.7 (spiky/percussive)** | 1.8ms very sharp | **Swapped out**                                                                   |
| `bong_001` (used instead)                      | 120ms    | 0.90 (no clipping) | 5.83 (rounder)              | 1.1ms            | **Used instead**                                                                  |

**The one swap:** `pluck_001`, the originally-proposed "gentle" sound,
measured as clipping (peak fractionally over full scale, a sign of
digital distortion) and had a crest factor roughly 3× higher than the
other two chosen sounds — a sharp, springy "boing" character, not the
gentle/neutral tone the brief asked for. `bong_001` (a soft single mallet
tone) has no clipping and a much rounder transient, closer in character to
`confirmation_001`/`004`, so it's the better fit for "never harsh."
`error_*` sounds were still avoided as too negative-sounding for a wrong
answer.

**Conversion:** each chosen file was converted directly from the pack's
original `.ogg` to `.mp3` with `ffmpeg` (`libmp3lame`, 44.1kHz mono, VBR
quality 4) — a single transcode, not routed through an intermediate
format. Chosen over WAV (my earlier fallback plan) because a real MP3
encoder turned out to be available; MP3 is smaller and just as compatible.
Output: `correct.mp3` 2.9KB/340ms, `gentle.mp3` 1.4KB/160ms,
`milestone.mp3` 4.3KB/520ms — all comfortably under 1s and under the
project's ~300KB asset-size guideline.

**End-to-end verification with the real shipped files** (real headless
Chrome against the dev server, `HTMLMediaElement.play` spied): all three
served `200 audio/mpeg` at the expected sizes and **played** (not
speech-synthesis) at their registry volumes — `correct` and `gentle` 0.35
and 0.28. Toggling effects off made 0 `play()` calls for all three;
re-enabling and retrying played again. The ElevenLabs voice clips
(`word-cat`, `letter-a`, `great-job`) were re-verified as still playing
correctly after these changes, unaffected. The HUD toggle button was
confirmed in the real component tree: renders as "Sound effects" (56px,
`aria-pressed`), flips state and label on click.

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
