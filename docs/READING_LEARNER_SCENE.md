# Reading — learner scene & interaction model rebuild, 2026-09-24

Reading only. `/writing` and `/math` are untouched. No learning logic was
changed: the Adaptive Learning Engine, mastery model, content selection,
skill graph, attempt tracking, confusion detection, spaced repetition,
sequential progression, session restoration, Supabase persistence and the
speech evaluation contract (Groq call, normalization, matching,
neutral-failure handling) are all exactly as they were.
`tests/simple-literacy.test.tsx` — the reading-logic suite — passes
**unmodified** (23/23).

## Known reality — decisions

1. **No transparent Edu assets exist.** `public/characters/edu/` does not
   exist, and all 36 Edu images in the repo are real JPEGs with no alpha
   channel (checked by file signature, not extension). EduCharacter works
   either way: `EDU_CUTOUTS` (`modules/learnerScene/eduCutouts.ts`, empty) is
   used first when filled; until then the JPEG poses are composited with
   `mix-blend-mode: multiply` after a `brightness(1.09)` lift, which turns
   their ~rgb(235,236,238) backdrop pure white so it disappears. A soft pool
   of warm window light is painted behind Edu so multiply keeps his true grey
   and navy (multiply against the warm wall alone tinted him brown).
   **Correction to an earlier round:** that round concluded blend modes
   "don't work on this `<img>`". Wrong diagnosis — a blend mode only blends
   within its stacking context, and Edu was then inside `relative z-10` and
   transformed wrappers, which isolated him from the background. The stacking
   rule is now documented at the top of the learner-scene CSS.
2. **No sentence content.** Built on the existing items (letters, numbers,
   CVC words). Every word and every letter renders as its own element
   (`tokens.ts`); multi-word content already wraps with per-word guide lines.
   No content type or matching change.
3. **No audio timing data.** The whole content is highlighted while its audio
   plays; nothing is faked. `useSpokenHighlight(playing, timings?)` already
   accepts `TokenTiming[]` and will follow the active word/letter once timing
   exists. Playback (`playClip`/`speak`) now returns a promise that settles
   when audio ends (additive; existing callers ignore it) so `listen`
   auto-advances to `ready` — with a 6s cap in case `speechSynthesis` never
   fires its end event.
4. **No Rive file; runtime not installed.** EduCharacter takes one prop,
   `eduState`. Drawing is an `EduRenderer` (`eduRenderers.ts`); swapping in
   Rive = one new renderer + one line (`DEFAULT_EDU_RENDERER`), no caller
   changes.

## 1. Files

New — `src/modules/learnerScene/`: `LearnerScene.tsx` (shell),
`SceneBackground.tsx` (background/midground + foreground), `MinimalHUD.tsx`,
`EduCharacter.tsx`, `eduRenderers.ts`, `ImagePose.tsx`, `eduCutouts.ts`,
`FeedbackLayer.tsx`, `LearningObject.tsx`, `PrimaryInteractionArea.tsx`,
`RewardEffects.tsx`, `ListenAndRepeatGame.tsx`, `scenes.ts`,
`illustrations.ts`, `tokens.ts`, `types.ts`, `index.ts`;
`src/components/eduArtwork.ts` (Edu pose registry moved out of the
component so non-avatar renderers share one registry); `public/reading-bg.webp`.

Changed: `routes/reading.tsx` (render + phase derivation + three
presentation flags), `eduTutor/decideExpression.ts` (`eduStateForPhase`),
`EduAvatar.tsx` (re-exports the moved registry), `audio/player.ts`,
`voiceTutor/speak.ts`, `voiceTutor/useVoiceTutor.ts` (awaitable playback),
`styles.css` (Fredoka + learner-scene section, insertions only),
`package.json` (`@fontsource/fredoka`), `AppLayout.tsx` (removed the now-dead
`sidebarCollapsed` prop from an earlier round).

Deleted (superseded): `ReadingActionArea`, `ManualFallback`, `ReadingCard`,
`ReadingSceneBackground`, `StageProgress`.

## 2. Scene architecture

```
LearnerScene            full-screen, no dashboard chrome, MotionConfig(reducedMotion="user")
├── SceneBackground     background slot → midground slot (ambient drift)
├── MinimalHUD          Back · "2 of 4" + dots
├── EduCharacter        light pool + shadow painted into the scene, Edu multiplied onto them
├── FeedbackLayer       Edu's speech bubble, a polite live region
├── LearningObject      hanging wooden reading board, three-line reader paper
├── RewardEffects       star burst / glow pulse
├── PrimaryInteractionArea  one primary action per phase
└── SceneForeground     foreground slot, slow sunbeam (ambient), vignette
```

Depth comes from stacking order, a 1.5px defocus on the back plate, ground
shadow, board shadow and the foreground light — no pointer parallax, no 3D
transforms. Layout is a CSS grid that re-flows by orientation: landscape
`edu | object / edu | actions`; portrait `object / edu | actions`; short
landscape (≤480px tall) `edu | object | actions`.

`ListenAndRepeatGame` is **controlled**: it renders the phase the route
derives and reports every action back (`onListen`, `onAttempt`,
`onContinue`, `onComplete`, `onManualContinue`, `onExit`). It evaluates
nothing and records nothing, so it's a presentation of the existing reading
logic, not a parallel implementation, and takes any content.

## 3. State machine

Reused last round's derived states (`docs/READING_STATE_DRIVEN_UI.md`),
renamed to the scene vocabulary (`idle`→`intro`, `ready-to-speak`→`ready`),
and added only the two missing phases:

- `listen` — new flag `promptPlaying` (item audio is playing).
- `complete` — every 4 finished items (`LESSON_LENGTH`), derived from a
  session log appended in `advance()`. A presentation grouping only: it is
  never fed back into order or selection.

Precedence: complete → celebrate banner (correct) → together banner
(remediation if busy, else technical-failure) → voice listening → voice
processing/busy → listen → incorrect (attempts > 0) → ready (hasListened) →
intro. Continue appears only in correct, remediation and complete. The
manual fallback is secondary and appears only after two consecutive
technical failures (or when there is no mic).

Edu per phase comes from `eduStateForPhase` in `decideExpression.ts`:
intro/listen→talking, ready/incorrect→encouraging, listening→listening,
processing→thinking, correct/complete→celebrating,
technical-failure→waiting, remediation→helping. Never sad.

**Not implemented, deliberately:** "allow another try" in remediation. The
existing flow records a final-fallback attempt and auto-advances (with
Continue and "Hear it again" available, so the learner is never trapped).
Offering another spoken try would create attempts beyond `MAX_ATTEMPTS` —
a change to attempt tracking, which is out of bounds.

## 4. Animation

Framer Motion throughout, under one `MotionConfig reducedMotion="user"`:
board swings down on each item, Edu slides in and crossfades poses, bubble
pops per message, highlight marker sweeps, progress dots fill with a spring,
Edu hops on success, star burst on success/complete. CSS keyframes (covered
by the app's global reduced-motion rule) for Edu's idle breathing, the
sunbeam drift, and the sound bars. With reduced motion: transforms become
instant, fades remain, the hop is skipped, the burst becomes a glow pulse,
the listening rings become a static ring — verified in-browser.

The central `MotionConfig` also fixed a real bug found during verification:
branching `initial` on `useReducedMotion()` produced a hydration mismatch
for reduced-motion users (the hook is false on the server).

## 5. Assets — slots

| Slot | State | To fill |
|---|---|---|
| `public/scenes/reading-room/background.webp` | **empty** | Wall/floor/window plate, ~1600×900, WebP ≤300KB; set `src` in `scenes.ts` |
| `public/scenes/reading-room/midground.webp` | **empty** | Transparent shelf/window/plants layer; drifts gently |
| `public/scenes/reading-room/foreground.webp` | **empty** | Transparent near-camera props painted over Edu's feet |
| Background fallback | **filled** | Existing painted reading nook, converted to `reading-bg.webp` (1.7MB → 80KB); PNG kept as second fallback, then CSS gradient |
| `public/characters/edu/<state>.webp` | **empty** | Transparent Edu per state (talking, encouraging, listening, thinking, celebrating, waiting, helping); add each to `eduCutouts.ts` |
| `public/illustrations/<word>.webp` | **empty** | e.g. `cat.webp`; add the key to `illustrations.ts`. Board switches to a two-panel layout automatically |

Slots are declared explicitly, so unfilled slots cost zero requests and no
404s.

## 6. Responsive

Verified with a scripted checker (every critical element on-screen, board
inside its cell, text inside the paper, touch targets ≥56px, no overlaps)
at 1440×900, 1280×720, 1180×820, 1024×768, 1024×640, 820×1180, 768×1024,
740×360, 568×320, 375×812, 360×640 and 320×568, including the worst case
(sentence content + technical failure with fallback). **Zero issues at every
size.** The board is sized with container-query units against its cell, so
it cannot be cropped by construction. Mic 84–132px; every button ≥56px.

## 7. Performance

- Preloaded: `reading-bg.webp` (80KB) and the intro pose only. Other poses
  (~40–60KB JPEGs) are warmed in idle time. Fredoka latin ~16KB per weight.
- Reading route chunk: 140KB (46KB gzip). No video.
- **Assets over ~300KB in `public/`:** `reading-bg.png` 1.7MB (now only a
  second fallback), `og.png` 1.5MB, `robot-violin-sprites.png` 1.4MB,
  `edurance-official-logo-dark.png` 895KB, and the three
  `scenes/reading-*.png` from the previous round (~1.3MB each) — **now
  unused by any code**; left in place as supplied art.

## 8. Screenshots

Captured on a real browser timeline via Chrome DevTools Protocol (all ten
phases at 1024×768, plus key phases at 1440×900, 768×1024, 375×812, 740×360).
Delivered with this report rather than committed.

Verification note: this session's embedded browser pane runs with a
**paused animation timeline** (0ms of `document.timeline` progress, no
`requestAnimationFrame`) — the true cause of the "frozen animation"
artifacts attributed to stale HMR in the previous two rounds. Real-timeline
headless Chrome confirmed every element in every phase settles fully.

## Accessibility

- Contrast: 89 text/icon pairings per viewport, measured against the actual
  composited pixels behind each text box (text made transparent, full frame
  captured, worst pixel used) — at 1024×768 and 375×812, **0 failures**;
  minimum 8.22:1 (the word on the golden highlight marker).
- Keyboard: every action is a `<button>`; the primary action takes focus on
  each phase change (Enter/Space does the next thing); visible 4px ring for
  keyboard users; order Back → primary → secondary.
- Edu is decorative (`aria-hidden`); his words are a polite live region.
  Word read to screen readers as a whole ("Say: cat"), not letter by letter.
- Audio replay available in ready, incorrect and remediation.

## 9. Remaining limitations

- **Edu transparency (the #1 visual blocker):** solved visually by multiply
  compositing, not by real transparency. Side effects: Edu's white highlights
  (eye whites, horn) take on the light behind him, and the approach depends
  on the stacking rule. Real cut-outs remove both.
- **Rive:** not integrated; the renderer seam is ready.
- **Sentence content:** needs a new content type and multi-word matching
  (speech-evaluation contract) — the UI side is ready.
- **Word timing data:** none; whole-content highlight only until timings
  exist.
- **No illustrations** exist yet; the board shows the word alone.
- Repo-wide `npm run lint` is not clean for reasons outside this change:
  29,857 `prettier/prettier` errors are CRLF line endings in this Windows
  working copy only (`core.autocrlf=true`; every file is LF in the
  repository), plus 14 pre-existing `no-empty`/`no-explicit-any` errors in
  out-of-scope files. Zero lint errors or warnings in any file this change
  touches.

## 10. Recommendation — reusable mini-game templates

Keep `LearnerScene` as the only shell and make each activity a controlled
game component that fills its slots: `ListenAndRepeatGame` for Reading, a
`DrawAndTraceGame` for "Edu's Magic Drawing Board" (the board becomes a
drawing surface in the `object` slot; the phase vocabulary gains e.g.
`drawing`/`checking`). Give each game a scene definition (`scenes.ts`), one
`eduStateForPhase`-style mapping, and keep all learning logic in the route
exactly as Reading does. Next steps in order: supply transparent Edu art
(biggest visual win), generate per-word timing for the existing clips,
author the Rive file against the seven `EduState` names, then build Writing
on the same shell.
