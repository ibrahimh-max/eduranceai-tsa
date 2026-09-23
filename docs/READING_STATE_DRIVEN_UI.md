# Reading screen — state-driven interaction flow, 2026-09-23

Scoped to `/reading` only. No change to the Adaptive Learning Engine,
Attempt Tracking, mastery logic, session restoration, or the speech
evaluation contract (Groq call, transcript matching, neutral-failure
logic) — this round is presentation and interaction-flow restructuring
only, verified by the fact that `tests/simple-literacy.test.tsx`'s
assertions about *what gets recorded* (outcome, matchType, attemptNumber,
provider) are all unchanged; only the click sequence needed to reach each
state changed, since controls are no longer all visible at once.

## Part 1 — State found and reused vs. newly built

Investigated first, per instruction. `useVoiceTutor()`
(`modules/voiceTutor/useVoiceTutor.ts`) already tracks `state: "idle" |
"speaking" | "listening" | "processing"` and `recording: boolean` — these
are real, already-updated signals (`listening` during `mic.record()`,
`processing` during transcription), not something added this round.
`routes/reading.tsx` itself already tracked `banner` (celebrate/together)
and `busy` and `attempts`, which together already fully determine
correct/incorrect/technical-failure/remediation:

- `banner?.kind === "celebrate"` → **correct**
- `banner?.kind === "together" && busy` → **remediation** (the existing
  "let's say it together" auto-advancing fallback)
- `banner?.kind === "together" && !busy` → **technical-failure** (the
  existing retry-allowed neutral-failure path — same banner *kind* as
  remediation, distinguished by `busy`, which the two functions that set
  it already set differently)
- `voice.state === "listening" | "processing"` → those two states directly
- `attempts > 0` (no banner, not busy) → **incorrect**

All five of those are reads of state that already existed. The one
genuinely new piece of state is `hasListened` (a boolean, reset on every
new item) — nothing already tracked "has the learner pressed Listen yet
for this item," because nothing needed to before Listen and the mic were
both always on screen. That single new flag drives the idle →
ready-to-speak transition. A second small addition, `technicalFailureStreak`
(also reset per item and on any real transcript), exists only to decide
*when* the manual fallback becomes visible inside the technical-failure
state — see Part 4.

All eight states are computed as one derived `uiState` value in
`routes/reading.tsx` (a `useMemo`), not a new parallel state machine.

## Component structure

```
ReadingPage
├── AppLayout (sidebarCollapsed — Part 4.3)
├── ReadingSceneBackground (unchanged mechanism, softer scrim — Part 4.4)
├── StageProgress (persistent, unchanged)
├── ReadingCard (Part 3 — icon, no eyebrow label, smaller, length-aware banner text)
├── EduGuide (Part 2 — in-flow, larger, breathing idle, transition-only bubble)
└── ReadingActionArea (Part 1 — new)
    ├── ListenState / SpeakState / ProcessingState (WaitingIndicator)
    ├── SuccessState (shared with remediation's Continue)
    ├── RetryState (incorrect: Listen again + Try again)
    └── FailureState (technical-failure: Try again + conditional ManualFallback)
```
`ManualFallback` is its own component, rendered by `ReadingActionArea` for
both the technical-failure escalation and the "no mic on this device"
case, so there's exactly one manual-skip code path (`handleISaidIt`) —
the old always-visible "Next" arrow (`handleNext`) is gone; it recorded a
near-duplicate manual/unmeasured attempt for no reason once there's a
single, state-gated way to skip.

## Before / after

**Before:** Listen, mic (or "I Said It"), and Next were all visible and
enabled simultaneously regardless of what had happened. A user could tap
Next at any time without ever attempting the item.

**After:** exactly one primary control at a time —

| State | Primary | Secondary |
|---|---|---|
| idle | Listen | — |
| ready-to-speak (after Listen) | mic ("Your turn!") — or the manual button if this device has no mic at all | — |
| listening | non-interactive pulsing indicator, "I'm listening…" | — |
| processing | non-interactive pulsing indicator, "Checking…" | — |
| correct | Continue (fast-forwards the already-scheduled advance) | — |
| incorrect | Try again | Listen again |
| technical-failure | Try again | manual fallback, **only after a repeated failure** |
| remediation ("let's say it together") | Continue | — |

Next never appears as a standing control; the only way forward is
Continue, shown exclusively in the correct/remediation states, exactly as
specified.

## Part 2 — Edu

- Reused `decideExpression.ts` and `EduAvatar` completely unchanged for
  pose selection; no new expression added.
- Moved from `fixed` (bottom-left, previous round) to **in the normal
  document flow**, between the card and the action buttons. The fixed
  approach is exactly what caused a real overlap bug with the button row
  at 375px width last round; in flow, Edu can't collide with anything
  below him at any viewport — confirmed at 375×812 below.
- Sized via `EduAvatar size="xl"` (240px) scaled to ~200px on desktop /
  ~150px on mobile (`scale-[0.83]` / `scale-[0.62]`) — inside the
  180–220px desktop target.
- Idle "breathing": new `edu-breathe` CSS keyframe (styles.css), a ±2.5%
  scale over 3.2s, automatically covered by the existing app-wide
  `prefers-reduced-motion` catch-all (no separate JS guard needed — it's
  a plain CSS animation).
- Speech bubble now shows **only on a state transition**: a `useEffect`
  keyed on the bubble text shows it and starts a 2.4s hide timer; a new
  transition resets the timer. Verified in-browser: an instrumented check
  right after a state change found the new text present; a check that ran
  ~2.4s+ later (an artifact of this session's own multi-second tool
  round-trips, not a slow app) found it already faded — confirmed
  correct by temporarily setting the hide delay to 60s and re-testing,
  which showed the text immediately. Real users interacting at normal
  speed will see it appear immediately on every transition.
- **Honest negative result on "no white square":** the shipped Edu
  artwork (`public/edu/*.png.jpg`) is a genuine JPEG with no alpha
  channel — sampled a corner pixel directly, RGB(235,236,238), confirming
  there is no transparency to expose and never was a CSS container
  drawing that square (checked; there wasn't one). Tried the standard
  workaround, `mix-blend-mode: multiply`, and verified it in the real
  browser rather than assuming it worked: built an isolated control test
  (a plain white div over a red div) that confirmed blend modes work in
  this environment in general, then confirmed — through three separate
  configurations (via the component, applied directly to the `<img>`,
  with the background switched from `fixed` to `absolute`) — that it
  produced **no visible change** specifically on this raster `<img>`
  element. Reverted it rather than ship a no-op. Edu renders exactly as
  he already does on every other screen in the app; delivering real
  transparency would need a re-exported asset with an alpha channel,
  which is outside this round's scope (no new art, per every prior
  round's instruction).

## Part 3 — Word card and icon

- Removed the "Letter"/"Word" eyebrow label entirely (redundant with the
  prompt line above the card, per feedback).
- Added `modules/reading/wordIcons.tsx` — a small, checked icon set from
  `lucide-react` (already a dependency): 12 of the 15 CVC words
  (`cat/sun/dog/hat/pig/bus/cup/box/hen/run/bag/fan`) and 16 of 26 letters
  (classic phonics example icons: A→Apple, C→Cat, …). Every mapping was
  verified to actually exist in `lucide-react`'s export list before use
  (a Node script printed the real export names — nothing guessed). The
  remaining words/letters, and every number/sound/blend/sentence item,
  render with no icon — `iconForReadingItem()` returns `null` and the
  card renders exactly the same as before, never a missing-image icon or
  layout gap.
- Card padding and type sizes reduced (~15–20% smaller max font,
  `py-10 sm:py-16` vs. the previous round's `py-12 sm:py-20`).
- **A real crop bug found and fixed during this round's own browser
  verification**, not a repeat of the earlier one: the technical-failure
  banner text ("I couldn't hear you. Let's try again.") is longer than
  the previous round's only tested banner strings, and at the new
  slightly-smaller card size it overflowed the card's own
  `overflow-hidden` boundary — the last line was visibly clipped.
  Fixed by making the banner text length-aware (`text-lg sm:text-2xl` for
  strings over 24 characters, the original `text-3xl sm:text-4xl` for
  short ones like "Great job!"), confirmed at both mobile and desktop
  after the fix.

## Part 4 — Cleanup and layout

- Removed the duplicate `LISTEN / YOUR TURN / NEXT` text strip — the
  state-driven buttons' own captions ("Listen", "Your turn!", "Try
  again", "Continue", …) already say this.
- Removed the permanently visible Next arrow and the now-redundant
  `handleNext` handler; Next-equivalent behavior (Continue) only renders
  in the correct/remediation states.
- `AppLayout` gained an optional `sidebarCollapsed` prop: the desktop
  sidebar becomes an icon-only 4.5rem rail (nav stays reachable, `title`/
  `aria-label` added since the visible text is gone) instead of the full
  15rem labeled sidebar. `/reading`'s main render passes it; every other
  screen is unaffected (prop defaults to `false`). Mobile's bottom nav
  was already compact and wasn't touched.
- `ReadingSceneBackground`'s scrim went from `bg-white/10` to
  `bg-white/15 backdrop-blur-[1.5px]` — a slight softening behind the
  foreground elements, still the same photo, not rebuilt as CSS shapes.
- Touch targets: the single primary button per state is now 28×28 (112px)
  / 32×32 (128px) on mobile/desktop — larger than the previous round's
  20–24 units, since only one ever needs to fit on screen at a time.

## Contrast — computed in-browser, not eyeballed

Same methodology as the previous two rounds: resolve every CSS color via
an off-screen canvas (`fillStyle` + `getImageData`, which correctly
parses `oklch()`/`oklab()`/`color-mix()` — regex-scraping those strings
produced nonsense in an earlier round and isn't repeated here), sample
the real `reading-bg.png` pixel under each element's actual on-screen
position (replicating `background-size:cover` / `background-position:
62% 28%`), alpha-composite the element's own translucent background over
that pixel, then apply the standard WCAG relative-luminance formula.

| Element | Text | Background | Ratio |
|---|---|---|---|
| ManualFallback button ("Continue without speech check") | dark on white/70 | composited over photo | **14.1:1** |
| "Try again" / "Listen again" / "Continue" captions (`Caption` pill, white/85) | dark | composited over photo | **15.93:1** |
| Technical-failure banner text, desktop (24px bold, `sm:text-2xl`) | white | glass-deep (dark navy/55%) over photo | **4.87:1** |
| Technical-failure banner text, mobile (18px bold, `text-lg`) | white | glass-deep over photo | **4.74:1** — clears the *stricter* 4.5:1 normal-text threshold even though 18px bold arguably still qualifies as WCAG "large text" |
| EduGuide speech bubble text | dark | white/95 (measured against the harder case: raw photo pixel as a floor, since the selector found an outer wrapper) | **10.49:1** (conservative lower bound; the actual white pill backing can only improve this) |

All comfortably clear WCAG AA. The `--primary-on-light` eyebrow-label fix
from the previous round is now moot for `ReadingCard` specifically — that
label was removed entirely this round (Part 3) — but is untouched and
still applied in `DiscriminationCard`, which this round didn't touch.

## Viewport testing

Verified via a temporary, deleted-before-commit preview route
(`preview-reading-state.tsx`) that mounted the real presentational
components with local state standing in for `uiState`, since this
session still has no way to sign in (same limitation as every prior
round) and `AppLayout` itself wraps its content in a real Supabase
`AuthGuard`, not just the route.

- **375×812 (mobile portrait):** all eight states rendered correctly;
  Edu never overlaps the buttons (in-flow layout, not fixed); card never
  cropped, including the fixed banner-overflow bug above.
- **1440×900 / 1440×1000 (desktop landscape):** full scene composed as
  intended, card and Edu centered in the empty wall area, generous
  spacing.
- One rendering artifact worth naming plainly, same class as the previous
  round's: this session's screenshot tool intermittently returned a
  stale/frozen frame (once showing a mid-entrance-animation state with
  `opacity` stuck between 0 and 1, matching the previous round's
  documented "stale Vite HMR module state" cause) and, after a resize +
  scroll, a solid black region in place of real content. In every case,
  `get_page_text` / direct DOM/computed-style queries — which don't need
  a compositor screenshot — returned the correct, live content
  instantly, and a hard reload (`location.reload(true)`) always resolved
  the frozen-animation case. Treated as a tool/session artifact, not an
  app defect, consistent with the previous round's finding.

## What was NOT touched

- The Adaptive Learning Engine, Attempt Tracking, mastery logic, session
  restoration, and the Groq speech evaluation/transcript-matching/
  neutral-failure contract — byte-identical. `tests/simple-literacy.test.tsx`
  needed updates only to *how* the tests reach each state (e.g., clicking
  "Listen" before "Your turn" is now required, since the mic button no
  longer exists before Listen has played; clicking the manual fallback
  now requires two prior technical failures, not one, since it's
  explicitly a repeated-failure escalation) — every assertion about what
  gets *recorded* (outcome, matchType, attemptNumber, provider) is
  unchanged.
- Writing (`routes/writing.tsx`) and Math (`routes/math.tsx`) — still use
  `modules/practice/PracticeBackdrop`/`PracticeEduStage`, completely
  unchanged.
- No 3D CSS transforms, no mouse-parallax, no Lottie — per this round's
  own explicit exclusions.
- `DiscriminationCard`'s own interaction/message UI — untouched.

## Verification performed

- `tsc --noEmit` and ESLint clean on every touched/new file.
- Full test suite: **432/432 pass**, including
  `tests/simple-literacy.test.tsx`'s full state-flow coverage (technical
  failure → repeated technical failure → manual fallback; two genuine
  wrong answers → remediation; R→S sequential progression; the manual
  fallback's own accessible name, which turned up a second real bug — see
  below).
- **A second real bug found while wiring up the tests**, not the browser:
  `ManualFallback`'s button had no `aria-label`, only visible text —
  meaning the one accessible name a screen reader would announce for the
  "continue without a speech check" escape hatch was missing. Fixed by
  adding `aria-label={label}`.
- Rendered the real components in-browser at mobile-portrait and
  desktop-landscape widths, all eight `uiState` values, both
  `micSupported` branches, and the `showManualFallback` escalation.
- Computed real WCAG contrast ratios for every new/changed text element,
  table above.
- Confirmed `prefers-reduced-motion` coverage: the CSS breathing keyframe
  is covered by the app-wide catch-all automatically; the two
  Framer-Motion-driven animations (card entrance, Edu celebrate/entrance,
  bubble entrance) each call `useReducedMotion()` explicitly, matching
  the pattern established in the previous two rounds.
