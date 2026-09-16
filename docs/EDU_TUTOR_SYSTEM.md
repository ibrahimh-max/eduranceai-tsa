# Edu Tutor Interaction System — consolidation, not a new capability

`EduAvatar` was already a single rendering component, but the decision of
*which* expression to show was reimplemented independently on every screen
that used it. This document is the before/after map, same format as
`docs/VOICE_TUTOR_SYSTEM.md` from the Voice Tutor consolidation. Nothing
about what Edu actually shows on any screen changed — see "Behavior
preservation" below.

## The map (before)

| Screen / component | Trigger | Expression logic |
|---|---|---|
| `routes/reading.tsx` | Correct speech match | Local `setEduExpression("excited")` |
| `routes/reading.tsx` | Discrimination choice correct/wrong | Local ternary `"excited" : "confused"` |
| `routes/reading.tsx` | Real transcript, no match | Local `setEduExpression("confused")` (only for a genuine mismatch — technical failures correctly stayed neutral, at `"reading"`) |
| `modules/teaching/components/MathScratchpad.tsx` | Step error / correct step / correct final / skipped-working | Local `onExpressionChange?.("confused" \| "excited")`, callback prop up to `teaching.tsx` |
| `modules/teaching/components/ScienceTeachingView.tsx` | Application-question answer | Local ternary `"excited" : "confused"` |
| `modules/teaching/components/SocialTeachingView.tsx` | Inference-question answer | Local ternary `"excited" : "confused"` |
| `routes/teaching.tsx` | Concept marked "understood" | Local ternary `"greatjob" : eduExpression` |
| `routes/writing.tsx` | Item completed (celebrate) | Local `setEduExpression("greatjob")` — **no "confused" anywhere in this file, by explicit design** (see below) |
| `modules/learningRoadmap/nextSteps.ts` | Roadmap standing (`eduExpressionForRoadmap`) | Local 3-way: empty → `"happy"`, any struggle → `"focused"`, else → `"idea"` |
| `modules/parent/summary.ts` | Parent summary standing (`eduExpressionFor`) | Local 3-way: any confident → `"greatjob"`, any needs-practice → `"focused"`, else → `"happy"` |
| Dashboard, Diagnostic, Report, Queue, Pulse | Static per-screen states (loading, empty, error, intro) | Fixed literal per call site (`"wave"`, `"thinking"`, `"solve"`, `"idea"`, `"confused"` for empty/error, `"awesome"` for an improvement highlight) — not derived from any interaction event |

## What was found

The two genuinely duplicated decision rules were:

1. **Correct → `"excited"`, wrong → `"confused"`**, reimplemented separately
   in Reading, Math, Science, and Social — byte-identical in intent
   everywhere it appeared, but expressed as four separate ternaries.
2. **Standing-based aggregate mood** (`confident`/`needs_practice` →
   expression), reimplemented separately in the Learning Roadmap and the
   Parent Dashboard summary — already so close in intent that both
   functions carried a comment cross-referencing the other ("same rule as
   Parent Dashboard's `eduExpressionFor`"), which is itself a sign this was
   one decision, not two.

Both are now centralized in `modules/eduTutor/decideExpression.ts`:

- `expressionForOutcome(outcome: "correct" | "incorrect" | "celebrate")` —
  the per-answer/per-completion reaction, used by Reading, Math, Science,
  Social, Writing's celebration, and Teaching's "understood" moment.
- `expressionForStanding(levels, neutralFallback)` — the aggregate-mood
  rule, used by the Learning Roadmap and Parent Dashboard summary. Each
  caller still supplies its own neutral fallback (`"idea"` for the roadmap,
  `"happy"` for the parent summary) since that's screen-specific framing,
  not shared decision logic.

Static per-screen states (loading spinners, empty states, one-off intro
poses) were deliberately **not** folded into a decision function — they
aren't decisions at all, they're fixed constants for a fixed UI state, and
inventing a function to return a constant would be indirection with no
consolidation benefit. These were left exactly as they were.

## What was flagged, and the call made on each

- **Writing never shows `"confused"`, unlike every other practice
  screen.** This looked like a candidate inconsistency at first read.
  It is not: `routes/writing.tsx`'s own header comment states the design
  explicitly — "forgiving, never blocking, no scores, no timers, no
  'wrong.'" Writing's retry banners ("Let's try that one again!") never
  frame an attempt as incorrect, by deliberate product decision distinct
  from Reading/Math/Science/Social. This was verified against the file's
  own documented intent and preserved as-is, not "fixed" to match the
  other screens.
- **Reading, Math, Science, and Social all show `"confused"` on the
  very first wrong answer, with no repeated-struggle threshold.** This is
  the pattern the task asked to audit for potential over-aggressiveness.
  It was not flagged as a defect: `EduAvatar.tsx`'s own registry comment
  already establishes this as the intended, documented design — "confused"
  is explicitly framed as curious, not upset, and is the *only* wrong-answer
  pose that exists in the registry (there is no harsher one it could
  escalate to). The audit confirmed this rule is applied identically and
  consistently everywhere it's used, which is what consolidation was
  supposed to verify.
- **Reading's per-item success and Writing's per-item completion mapped
  to different expressions (`"excited"` vs `"greatjob"`) despite both
  being "you got this one."** Also not a bug: they mark different events.
  Reading's `"excited"` fires on an in-session correct answer that still
  advances to another item; Writing's `"greatjob"` fires on the same kind
  of completion Reading itself uses `"greatjob"` for at true session end
  (via `teaching.tsx`'s "understood" branch). The new `expressionForOutcome`
  keeps `"correct"` → `"excited"` and `"celebrate"` → `"greatjob"` as two
  distinct outcomes for exactly this reason, and every call site was
  mapped to the outcome that matches what it already produced — no
  observable change.

No genuine inconsistency requiring a behavior fix was found. Every screen's
Edu behavior is unchanged after this refactor.

## Behavior preservation

- Every call site was mapped to the outcome/level combination that
  reproduces its exact prior literal expression — verified line-by-line
  during the edit, not just by type-checking.
- `expressionForStanding`'s precedence (`confident` beats `needs_practice`
  beats fallback) matches both `eduExpressionForRoadmap` and
  `eduExpressionFor`'s original branch order exactly.
- Static per-screen constants (loading/empty/error/intro poses) were not
  touched at all.

## Verification performed

- Full test suite: **415/415 pass**, no test needed updating (none of the
  touched files had expression-specific assertions beyond `EduAvatar.test.ts`,
  which tests the registry itself and was untouched).
- `tsc --noEmit` and ESLint clean on every touched/new file.
- Confirmed in a live dev server that `/reading`, `/teaching`, and `/report`
  all render (correctly redirecting to `/login` under `AuthGuard`, same as
  before this change) with zero console errors.
- **Not done**: a signed-in walkthrough actually triggering a correct
  answer, a wrong answer, and a celebration on each of the three screens to
  visually confirm the exact same pose appears. No test-account credentials
  were available in this session (same limitation noted in
  `docs/VOICE_TUTOR_SYSTEM.md` for the Voice Tutor round). Static
  verification — type-checking, the full test suite, and a line-by-line
  diff review confirming every call site maps to its prior literal value —
  is what stands in for it here; flagged so it isn't mistaken for a live
  walkthrough.
