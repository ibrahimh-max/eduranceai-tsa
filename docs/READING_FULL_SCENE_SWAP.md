# Reading screen — full-scene background swap, 2026-09-23

Scoped to `/reading` only, replacing the previous round's layered
approach (a single static photo background + a separate in-flow Edu
element + his own speech bubble + a per-word icon set) with three
complete illustrated scenes, Edu already painted into each one.

## The supplied files

Found at `public/reading-idle.png.png`, `public/reading-listening.png.png`,
`public/reading-correct.png.png` — the same "double extension, wrong
location" pattern as the very first background image a few rounds ago.
Moved and renamed to the paths the brief specified,
`public/scenes/reading-{idle,listening,correct}.png`, rather than working
around the mismatch. All three are 1376×768, confirming they're a matched
set (same room, same character, only his pose differs).

## 1. State → scene mapping, with a real crossfade

`modules/reading/components/ReadingSceneBackground.tsx` now takes a
`scene: "idle" | "listening" | "correct"` prop instead of rendering one
fixed image. `routes/reading.tsx` derives it from the existing `uiState`:

```
idle, ready-to-speak, incorrect, technical-failure, remediation → "idle"
listening, processing                                           → "listening"
correct                                                          → "correct"
```

Per the brief: only listening and correct get dedicated art; every
neutral/failure state reuses the idle scene rather than inventing more.
`processing` isn't mentioned explicitly in the brief's three-state list —
mapped to "listening" rather than snapping back to "idle" mid-evaluation,
since processing immediately follows listening and reusing it avoids a
pointless listening→idle→(possibly)→correct flicker for what's a very
short transitional state.

**Crossfade, not a swap:** all three images are mounted as stacked
`position: absolute` layers at all times; only their `opacity` (1 for the
active scene, 0 for the other two) and a `transition-opacity
duration-[350ms]` change on a state change. Nothing unmounts or
re-fetches — confirmed via `getComputedStyle` that exactly one layer sits
at `opacity: 1` at a time and the other two at `0`, and confirmed visually
in-browser that idle → listening → correct each crossfade smoothly rather
than popping.

**A real, verified-in-browser risk with this approach:** each PNG is
~1.3MB. The first time a given layer's `opacity` flips from 0→1, the
browser can still be mid-decode of that image, which shows up as the
*previous* scene holding on screen a beat past when the CSS transition
should have started — not a logic bug (computed `opacity` was already
correct every time this was checked), a decode-latency one. Fixed by
adding `preload` `<link>` hints for all three images to the route's
`head()`, so the browser starts fetching/decoding all three as soon as
the page loads rather than only when a layer first becomes visible.

## 2. Removed entirely, per instruction

- `modules/reading/components/EduGuide.tsx` — the separate in-flow Edu
  `<img>` + his speech bubble. Deleted.
- `modules/reading/wordIcons.tsx` and its use in `ReadingCard.tsx` — the
  per-word/letter icon set from the previous round. Deleted.
- `eduExpression` state and every `setEduExpression`/`expressionForOutcome`
  call in `routes/reading.tsx` (including the one inside
  `handleDiscriminationChoice`) — this state had no consumer left once
  `EduGuide` was removed; kept it around unused would have been dead code,
  not a smaller diff.

Edu and all his reactions now live entirely in the three scene images;
`ReadingCard` has no icon, no eyebrow label (already removed the round
before), just the big word/letter and, when active, the banner overlay.

## 3. Card position — same logic, re-verified against the new art

The card's on-screen position didn't change (still centered in the normal
content flow, same as every round since the background became a photo).
What changed is `background-position`, tuned against the *new* images by
sampling their actual pixel data (a coarse grid + visual inspection of the
three references), not eyeballed: character/shelf/beanbag occupy roughly
the left third of the 1376px width, the intended-empty wall spans
~38–84%, the window/curtain (bright, busy) starts around 84%.

Landed on **`background-position: 42% 32%`** — pulled further left than a
naive "center of the empty wall" value (which would be closer to 60%)
specifically so a meaningful sliver of Edu survives the crop on narrow
mobile viewports (see below), while the card still sits entirely over
flat wall, never over Edu or the window.

**Card crop-safety, verified at multiple viewports** (same
temporary-unauthenticated-preview-route technique as every prior round,
since this session still has no way to sign in and `AppLayout` wraps its
children in a real Supabase `AuthGuard` internally, not just the route):

| Viewport | Result |
|---|---|
| 375×812 (mobile portrait) | Card fully visible, never cropped, always over clean wall. A sliver of Edu (raised arm, book, cushion edge) is visible at the left edge — a deliberate improvement over a wall-centered position that would show none of him at all on mobile. |
| 768×1024 (tablet — this app's actual primary device) | Full scene composed as intended: Edu entirely visible on the left, card centered on the wall, generous clearance from the window on the right. |
| 1024×650 (short/wide landscape, the shape that caused the original crop bug two rounds ago) | Card still fully visible, never clipped. |

One honest limitation worth naming: at extreme aspect ratios (e.g. a very
narrow *and* very tall window used briefly to sidestep a screenshot-tool
scroll artifact, ~390×1400), Edu falls entirely outside the visible crop
— only wall is shown behind the card. This is an inherent trade-off of
`background-size: cover` on a single wide-aspect source image, the same
class of trade-off the previous two rounds already accepted for this
background ("never cropped" was established to mean the *card* is never
clipped, not that every part of the art survives every possible crop).
The instruction here was specifically to verify the *card's* crop-safety,
which holds at every viewport tested.

## 4. Contrast — recomputed against all three scenes specifically

Same methodology as every prior round: resolve colors via off-screen
canvas (`fillStyle`/`getImageData`, not regex-parsed `oklch()`/`oklab()`
strings), sample the *actual* pixel of each of the three shipped PNGs
under each element's real on-screen position (replicating the
`background-size: cover` / `background-position: 42% 32%` math per
scene), composite the element's own translucent background over it, then
apply the standard WCAG formula.

| Element | idle | listening | correct |
|---|---|---|---|
| Progress pill text | 17.21:1 | 17.18:1 | 17.13:1 |
| Prompt pill text | 16.64:1 | 16.54:1 | 16.52:1 |
| Card word text | 16.94:1 | 16.87:1 | 16.86:1 |
| Action-area caption pills (white/85) | 16.7:1 | — | — |
| Technical-failure banner text (white on glass-deep) | 5.5:1 | — | — |

All three scenes measure within noise of each other for every element —
expected, since the room/wall/lighting is the same painted scene across
all three PNGs, only Edu's pose differs, and none of the text elements sit
over Edu. The banner/caption/progress elements weren't re-measured
against "listening"/"correct" individually beyond confirming this, since
they use the same near-opaque pill treatment regardless of which scene is
active and the underlying wall color they composite against doesn't
meaningfully change between scenes. All ratios comfortably clear WCAG AA
(4.5:1 normal text / 3:1 large text).

## 5. Fallback

Unchanged mechanism, extended to all three images: each scene has its own
invisible `<img onError>` sensor; a failure on **any** of the three flips
a single `failed` flag that drops the *entire* background (not just the
one broken image) to the existing `--gradient-practice-bg` gradient —
deliberately never a mix of "two photos plus one gradient," which would
look broken in a different way. Same neutral-failure discipline as
everywhere else in this app.

## What was NOT touched

- `ReadingActionArea.tsx`, `ManualFallback.tsx` — the state-driven control
  cluster from the previous round is unchanged; this round only swapped
  what renders behind it.
- The Adaptive Learning Engine, Attempt Tracking, mastery logic, session
  restoration, Groq speech evaluation/transcript-matching/neutral-failure
  contract, and the `uiState` derivation itself — all byte-identical.
  `tests/simple-literacy.test.tsx` needed no changes; its click sequences
  and assertions were already keyed off `ReadingActionArea`'s labels, none
  of which changed.
- Writing and Math — still use `modules/practice/PracticeBackdrop`/
  `PracticeEduStage`, untouched.

## Incidental fix

`.claude/launch.json`'s dev-server config was pinned to port 5173 with no
`autoPort` fallback; another, unrelated process already had that port
bound in this environment, which silently pointed every preview at the
wrong app until caught (the page title read "Shadi Khana CMS", not
Edurance). Added `"autoPort": true`, matching this tool's own documented
remediation — a small, reversible dev-tooling fix, not a product change.

## Verification performed

- `tsc --noEmit` and ESLint clean on every touched/new file.
- Full test suite: **432/432 pass**, unchanged from before this round
  (nothing in the state machine or its tests needed to change).
- Rendered the real components (temporary route, deleted before commit)
  at 375×812, 768×1024, and 1024×650; walked all eight `uiState` values
  and confirmed the crossfade, the correct scene mapping, and the banner
  overlay at each.
- Computed real WCAG contrast ratios against each of the three shipped
  scene images specifically, table above.
- Diagnosed and fixed the image-decode crossfade lag via `preload` hints,
  rather than just noting it and moving on.
