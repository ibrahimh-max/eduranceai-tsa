# Reading screen — illustrated background integration, 2026-09-23

Scoped to `/reading` only, visual layer only — no interaction logic, tap
targets, mic placement, or the underlying Reading data/progress system
changed. Writing and Math untouched, per instruction.

## The supplied file

Found at `public/reading-bg.png.png` — a double extension, not the
`public/reading-bg.png` the brief named. Renamed it rather than working
around the mismatch, since every reference in code and docs assumes the
plain name.

## How the background was integrated

`modules/reading/components/ReadingSceneBackground.tsx`, a `fixed inset-0`
layer rendered first inside `/reading`'s own JSX (never inside `AppLayout`
or `body` — every other screen is unaffected):

- **`background-size: cover`**, applied via inline style (not a CSS
  background-image on `<img>`) so a real `<img onError>` element can sit
  invisibly alongside it purely to detect a load failure — a bare CSS
  `background-image` has no failure signal of its own.
- **`background-position: 62% 28%`, not `center`.** The image's painted
  empty area isn't centered — measured by sampling the actual PNG in the
  browser (`getImageData` at fractional coordinates, not eyeballed): the
  empty wall spans roughly x=640–1550 of 1672px width (center ≈65%) and
  sits in the upper-to-middle band vertically (≈28-37% down). Position
  was tuned to that measurement, then verified against the two required
  breakpoints (below).
- **Fallback**: `useState` flips on the sensor `<img>`'s `onError`, and the
  component re-renders with `background: var(--gradient-practice-bg)` —
  the exact same warm gradient Writing/Math's `PracticeBackdrop` already
  uses — instead of the photo. Same neutral-failure discipline as the
  rest of this app: a missing/broken asset degrades gracefully, never a
  blank or broken page.
- A `bg-white/10` scrim sits over the image for a touch of overall
  softening, but — stated explicitly because this exact class of bug hit
  the previous redesign round — **no text relies on this scrim for
  contrast**. Every text-bearing element sits on its own near-opaque
  white card/pill/bubble regardless of what's under it (see "Contrast" below).

## Viewport-crop testing — the exact bug from the previous round, re-verified

Tested by rendering the real components (via a temporary, deleted-before-
commit preview route with no `AuthGuard`, since this session cannot sign
into the live app — same limitation noted in every prior round) at:

| Viewport | Result |
|---|---|
| 375×812 (mobile portrait) | Card fully visible, never cropped. Found and fixed a real collision: Edu + his speech bubble (at "lg" size, side-by-side) reached ~350px wide — nearly the full 375px viewport — and overlapped the pre-existing, untouched "Next" button. Fixed by making `EduWithBubble` responsive: below `sm`, the bubble stacks *above* Edu instead of beside him and both scale to 60%, confining the whole group to roughly the left third of the viewport; at `sm`+ it's the original side-by-side "lg" presentation. This was a genuine bug in this round's own new code, not a repeat of the old one — flagged and fixed before finalizing, not after. |
| 1440×900 (desktop landscape) | Full scene composed exactly as intended — shelf/toys left, window/curtain right, card and controls centered in the empty area. |
| 1280×550 (short landscape — the specific shape that caused the original crop bug) | Card still fully visible and never cropped. Content that doesn't fit (the icon row, bottom labels) is reachable via ordinary page scroll, which is expected/correct — "never cropped" was verified to mean the card itself is never clipped, not that the page never needs to scroll on a short viewport. |

One thing worth naming plainly: this session's screenshot tool produced
an intermittent black-bar rendering artifact specifically right after a
programmatic scroll on the short-viewport case. Investigated rather than
dismissed — `getComputedStyle`/`getBoundingClientRect` checks confirmed
the background element's CSS was correct throughout (`position: fixed`,
full-viewport rect, correct `background-image`, `opacity: 1`), and
`get_page_text` (which doesn't need a compositor screenshot) returned the
full correct page content instantly even while the screenshot call was
timing out. Concluded this is a capture-timing limitation of the
automated tool in this environment, not an app defect — consistent with
`position: fixed` full-bleed backgrounds already being used successfully
elsewhere in this codebase (`modules/practice/PracticeBackdrop`, unchanged
by this round) without this ever being reported as an issue.

## Contrast — computed, not eyeballed

Every ratio below was computed by: loading the real `reading-bg.png` into
a canvas, replicating the exact `background-size:cover` /
`background-position:62% 28%` math in JS to find the true photo pixel
behind each text element's on-screen position, alpha-compositing that
against the element's own (translucent) computed background color, then
applying the standard WCAG relative-luminance contrast formula — not a
CSS `oklch()`/`oklab()` string eyeballed or regex-scraped (an earlier
attempt in this same investigation did exactly that by mistake and
produced nonsense numbers before being caught and redone properly with
canvas-resolved RGB).

| Element | Text color | Effective background (composited) | Ratio |
|---|---|---|---|
| Progress pill ("7 of 26…") | `--heading` | white/92% over photo ≈ (251,247,243) | **16.75:1** |
| Prompt pill ("What letter is this?") | `--heading` | white/85% over photo ≈ (247,239,233) | **15.76:1** |
| Card letter/word text | `--heading` | white/88% over photo ≈ (249,242,237) | **16.14:1** |
| Bottom Listen/Your Turn/Next pill | `--heading` | white/85% over photo | **15.76:1** |
| Speech bubble | `--heading` | white/95% over photo ≈ (252,250,247) | **17.15:1** |
| Celebration banner text | `--heading` (fixed last round) | opaque `--gradient-warm` | **5.03–7.96:1** (unchanged, re-confirmed still applies — the photo never shows through an opaque overlay) |

**A real problem was found and fixed**: the card's small uppercase
"Letter"/"Word" eyebrow label, and `DiscriminationCard`'s "Letter
practice" label, both used `text-primary` (the light mint accent) —
measured at **1.48:1** against the composited card background, far below
WCAG AA's 4.5:1 for normal-size text. This wasn't introduced by the photo
background specifically — the same `text-primary`-on-near-white pairing
would have measured just as poorly against the previous round's flat
gradient card, it simply hadn't been checked at this granularity before.
Fixed by adding `--primary-on-light` to `styles.css` (same mint hue,
darkened to `oklch(0.46 0.14 165)`) — **5.60–6.05:1** measured against
both a typical and a deliberately darker sampled photo region. Applied
only to `ReadingCard.tsx` and `DiscriminationCard.tsx` this round, per
"one screen at a time" — `MathCard.tsx`/`writing.tsx` likely have the
identical issue (they use the same `text-primary` pattern) but are out of
scope here; worth checking next time either screen is touched.

## Speech bubble message logic

Added `speechBubbleMessage(expression)` to
`modules/eduTutor/decideExpression.ts` — the existing module's own stated
charter is "the one place that decides" what Edu shows, so the message
line lives there too rather than in the route. One line per `EduExpression`
value (not just the three states Reading happens to use), so Writing/Math
get a sensible default for free whenever they're next touched. The one
state `decideExpression` has no way to know about itself — the mic
actively listening — is Voice Tutor's signal, not an expression; `/reading`
passes an explicit `message="Your turn!"` override for that one case,
layered on top rather than teaching the expression-decision module
something outside its actual domain.

## Motion — checked 21st.dev first, adapted what was already in this project

Searched 21st.dev's animated/card categories before building anything.
Found `micro-scale-fade` (a fade+scale text-entrance component) — it
depends on the `motion`/Framer Motion library specifically. Checked this
project's own `package.json` before reaching for it: **`framer-motion` is
already a dependency**, already used once
(`components/ui/spotlight.tsx`, including its `useReducedMotion()` hook
pattern). Adapted that exact pattern — `motion.span`/`motion.div` with
`initial`/`animate`/`transition` and an explicit `useReducedMotion()`
check — for the card's per-item entrance (`ReadingCard.tsx`, replacing the
old CSS-keyframe `animate-pop`) and Edu's celebration bounce
(`EduWithBubble.tsx`). No new dependency added; nothing built from
scratch that 21st.dev's own component didn't already validate as the
standard approach for this exact interaction (fade + slight scale on
entrance).

One real bug caught while building this: a first draft put the
mobile-responsive `scale-[0.6]` directly on the same `motion.div` that
Framer Motion also animates. Framer Motion applies `transform` as an
inline style, which silently wins over a Tailwind transform class on the
same element — the responsive scale would have been dropped the instant
the celebration animation ran. Fixed by nesting: an outer plain `<div>`
carries the responsive Tailwind scale, an inner `motion.div` carries only
Framer Motion's own animated transform, so the two compose via normal
parent/child transform stacking instead of colliding on one style
attribute.

`prefers-reduced-motion` is checked twice, deliberately for different
reasons: the existing global CSS media query (unchanged, from a previous
round) still zeroes every plain CSS animation/transition app-wide;
`useReducedMotion()` additionally guards the two new Framer-Motion-driven
animations specifically, since those are JS-driven and wouldn't be
touched by a CSS-only rule.

## What was NOT touched

- Writing (`routes/writing.tsx`) and Math (`routes/math.tsx`) — still use
  `modules/practice/PracticeBackdrop`/`PracticeEduStage` from the previous
  round, completely unchanged.
- Every `onClick`/`onSelect` handler, every button's position, the mic
  recording flow, the adaptive/progress/confusion pipeline underneath —
  all byte-identical to before this round.

## Verification performed

- `tsc --noEmit` and ESLint clean on every touched/new file.
- Full test suite: **432/432 pass** (confirmed with reduced test
  parallelism after the full run showed transient PGlite-hook timeouts
  under this session's resource load — re-ran the three affected files in
  isolation, all passed, confirming resource contention rather than a
  regression; this round touched no adaptive/database code).
- Rendered the real components (temporary route, deleted before commit,
  not part of the app) at mobile-portrait, desktop-landscape, and
  short-landscape widths — screenshotted and described above.
- Computed real WCAG contrast ratios for every text element via canvas
  pixel sampling of the actual shipped image, not estimated.
- **Not done**: a screenshot of the live, authenticated `/reading` page —
  this session cannot sign in, the same limitation noted in every prior
  round. The temporary preview route rendered the exact same component
  code with real data instead, which is what every ratio and screenshot
  above is based on.
