# Reading/Writing/Math visual redesign, 2026-09-21

Visual presentation only — no interaction logic, tap targets, mic button
placement, or functional flow changed on any of the three screens.
Verified by diffing each route's event handlers and JSX structure against
the pre-redesign version: every `onClick`/`onSelect` prop, every button's
position in the DOM, and every state transition is byte-identical to
before this round.

## Investigation — what already existed

- **`/welcome`'s color language** (`src/styles.css`'s `.edu-welcome` block)
  is a cool dark violet/cyan/amber "Learning Lab" theme — not literally
  reusable for a bright daytime practice screen, but it confirmed the
  landing page itself already pairs a warm accent (`--lab-amber: #f1bd79`)
  against its primary cool tones, the same "cool base + one warm accent"
  structure this redesign applies to the app's own mint base.
- **Warm accent colors already exist in the design system**:
  `--streak` (fire orange, used today for the weekly-report streak
  gradient and the root error boundary) and `--coin` (gold, used today for
  the Plant Sim's sunlight metric and lesson-summary badges). Reused as
  the "1-2 warm accent colors" the brief asked for, rather than inventing
  new ones — `--gradient-warm: linear-gradient(135deg, var(--coin), var(--streak))`.
- **Scattered-symbol motif**: `LearningSections.tsx`'s concept-map diagram
  (circled symbols connected by paths) was the closest existing pattern,
  but it's a specific data diagram, not a decorative background — the
  practice-screen backdrop is inspired by its general idea (symbols as
  visual texture) rather than copied from it, per the brief's own framing.
- **Celebration motion**: searched every "Mark as Understood" and
  pulse-check "strongest improvement" site
  (`routes/teaching.tsx`, `routes/report.tsx`, `routes/pulse.tsx`). None of
  them have a dedicated celebration animation beyond `EduAvatar`'s own
  `animate-pop` (scale-in) on an expression change — no confetti/sparkle
  pattern exists anywhere in the app to reuse. The new `edu-celebrate`
  keyframe (styles.css) is composed from the two motion primitives that
  DO already exist (`edu-pop`'s scale curve, `edu-pulse-ring`'s radiating
  box-shadow ring, recolored to the warm gradient) rather than inventing a
  new gesture from scratch.

## What was built

**Two new shared components** (`src/modules/practice/`), used identically
by all three routes — this is the "siblings, not separately designed
pages" requirement:

- **`PracticeBackdrop`** — a `fixed inset-0 -z-10 pointer-events-none`
  layer: the warm/mint blended gradient (`--gradient-practice-bg`) plus a
  handful of large, fixed-position, 10%-opacity symbol glyphs (each
  screen passes its own set — letters+numbers for Reading, letters+digits
  for Writing, digits for Math). Fixed authored positions, no runtime
  randomness, `aria-hidden`. Rendered inside each route's own JSX, never
  inside `AppLayout` or `body` — every other screen in the app is
  unaffected.
- **`PracticeEduStage`** — wraps `EduAvatar` (unchanged, same
  `modules/eduTutor/`-driven expression prop) with a soft warm glow behind
  it and, on `celebrate`, the shared `animate-celebrate` pulse. No new art,
  no new expression system — exactly what was asked.

**New CSS only** (`src/styles.css`, all additive, nothing removed or
renamed): `--gradient-warm`, `--gradient-practice-bg`, `.practice-card` /
`.practice-card-inner` utilities, and the `edu-celebrate` keyframe. Scoped
by where they're used, not by any global selector — `body`'s own
background rule is untouched, so every screen this round wasn't supposed
to touch (Parent Dashboard, Report, Roadmap, Teaching, dashboard, etc.)
renders exactly as it did before.

**Card treatment** — `ReadingCard`/`MathCard` (and Writing's reference-
glyph box + a new frame around `WritingCanvas`) now render as a
warm-gradient outer ring around a bright, near-white inner surface,
replacing the flat frosted-glass card. This makes the card the most
vibrant element on screen, per the brief. `WritingCanvas`'s actual
drawing surface was deliberately left plain white inside its new warm
frame — tinting the tracing surface itself would reduce the trace's own
contrast, which is a real usability concern for a 5-year-old's pen line,
not just an aesthetic one.

**Celebration** — the existing `banner.kind === "celebrate"` state (already
present in all three routes, unchanged) now drives: the card's outer ring
pulsing (`animate-celebrate`), the banner overlay switching from a plain
dark modal to the warm gradient, and `PracticeEduStage`'s glow
intensifying. No new state was added to any route — this is purely a
different render for a state that already existed.

## An accessibility issue found and fixed before finalizing

Screenshotting a static mockup built from the actual new CSS (see
"Verification" below) surfaced a real problem: the celebration banner's
original white text on `--gradient-warm` measured **1.77:1** (gold end) and
**2.81:1** (orange end) contrast — both below WCAG AA's 3:1 minimum even
for large bold text. Computed via canvas pixel sampling + the standard
relative-luminance formula, not eyeballed. Fixed by switching that one
span's color to `var(--heading)` specifically when celebrating (measured
**7.96:1** on gold, **5.03:1** on orange — both clear AA, and AAA on the
gold end). Every other new warm-on-white pairing (card labels, dots,
button borders) was already using the existing `text-primary`/
`text-foreground` tokens against a near-white surface, unchanged from
before, so no other contrast regression was found.

## Reduced motion

No new code was needed: `styles.css`'s existing global
`@media (prefers-reduced-motion: reduce)` rule already zeroes
`animation-duration` for `*, *::before, *::after` app-wide, and the new
`animate-celebrate`/`animate-float-slow` (backdrop symbols) usages are
plain CSS animations under that same rule — they automatically go static
for a user with that preference, with no per-component opt-out to forget.

## Verification performed

- `tsc --noEmit` and ESLint clean on every touched/new file.
- Full test suite: **432/432 pass** — no test asserts on styling, so this
  confirms no functional regression, not the visual result itself.
- Confirmed `/reading`, `/writing`, `/math` all still render and auth-gate
  identically (redirect to `/login`), zero console errors, after every
  change in this round.
- **Screenshotted a static mockup** built from the actual `:root` values
  and utility classes added to `styles.css` (not the live authenticated
  app, which this session cannot sign into — see the recurring limitation
  noted in every prior round's voice-verification sections) showing
  before/after side-by-side for: background + Edu presentation, Reading's
  celebration state, Math's tap-mode card, and Writing's canvas frame.
  This is what surfaced the contrast issue above.
- Computed exact WCAG contrast ratios via canvas pixel sampling for every
  new text-on-warm-gradient pairing, not estimated visually.
- **Not done**: a screenshot of the actual live, authenticated `/reading`,
  `/writing`, `/math` pages — blocked by the same no-test-credentials
  limitation as this round's voice verification. The mockup faithfully
  reuses the exact CSS custom properties and utility classes the real
  components now reference, but it is a reconstruction, not the app
  itself, and is described as such here rather than implied to be a live
  screenshot.
