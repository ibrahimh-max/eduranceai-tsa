# Number Recognition & Counting — a genuine sibling domain

Numbers 0-20, two response modes (spoken, tap), wired into the same
canonical Adaptive Content Selection and Confusion Detection systems
Reading and Writing already use — not a parallel mechanism, an extension
of the existing generic ones.

## A finding worth flagging up front

**Reading already has a numeral-recognition activity.**
`modules/reading/data/numbers.ts` registers `reading.number.0`-`9` as
`speak_symbol` items ("What number is this?", spoken response only) inside
Reading's own `/reading` route and skill namespace. This predates this
round and was not touched by it. The two systems now coexist:

- `reading.number.*` (0-9, spoken only) — inside `/reading`, part of the
  Reading domain's own progression, unchanged.
- `math.number.*` (0-20, spoken + tap, plus counting) — the new `/math`
  route and domain built this round.

This was not scoped as "consolidate the two" — the brief asked for a new
Math domain with materially larger scope (0-20, tap response, counting,
math-specific confusion pairs), and merging or deprecating Reading's
existing numeral content risks changing Reading's observable behavior,
which is out of bounds without an explicit instruction to do so. Flagging
it here rather than silently leaving two number-recognition systems for
someone to discover later. Worth a deliberate decision in a future round:
keep both (they answer different questions — "read this symbol" vs. "this
many, which numeral" — arguably a legitimate distinction), or fold
Reading's into Math's now-larger registry.

## Content registry structure

`modules/math/` mirrors `modules/reading/` and `modules/writing/`
exactly: `types.ts` (data shape), `data/numbers.ts` (authored content),
`index.ts` (the barrel — `getMathItems()`, `getMathItemById()`,
`getNextMathItem()`, `getFirstMathItem()`). The task description named
`hasContent()`/`getContent()` as the expected pattern; neither Reading nor
Writing actually uses those names (both use `get<Domain>Items()` etc.), so
Math follows the pattern that's actually there for consistency with its
two siblings, not the literal names as given.

Per number, content is generated as up to three items:

| Item | Range | Response mode | Prompt |
|---|---|---|---|
| Recognize | 0-20 | spoken | "What number is this?" |
| Count (spoken) | 1-10 | spoken | "How many are there?" (dot array) |
| Count (tap) | 1-10 | tap | "How many are there? Tap the number." |

Counting is capped at 1-10: a dot array much larger than that stops being
quickly sub-itemizable for an early learner, so it was deliberately left
out of this round's counting content rather than authored badly. Number
recognition covers the full 0-20 asked for.

## Two response modes, reusing what already exists

- **Spoken** — `useVoiceTutor()` (the same hook Reading and Writing use)
  for mic capture and playback, and the same `transcribeReadingAttempt`
  server function for transcription (Groq Whisper as of 2026-09-21, see
  `docs/VOICE_GROQ_MIGRATION.md`) — reused verbatim, not duplicated,
  exactly as `useVoiceTutor.transcribe()` was designed last
  round to accept any transcribe function as a parameter. Not renamed:
  relocating or renaming a `createServerFn`-backed export risks changing
  its RPC identity, the same caution documented in
  `docs/VOICE_TUTOR_SYSTEM.md`. `modules/math/matching.ts` and
  `speechEvidence.ts` mirror Reading's normalize/compare/evaluate pattern;
  `acceptedTranscripts` lists both numeral and word forms ("5" and "five")
  per item, same convention as `modules/reading/data/numbers.ts`.
- **Tap** — `modules/math/components/TapChoices.tsx`, the one genuinely
  new interaction primitive: a small fixed set of numeral buttons, one
  correct answer. A mis-tap is a measured "incorrect" — never a technical
  failure — with a gentle retry and a reveal-and-advance after
  `MAX_ATTEMPTS`, same neutral-failure philosophy as everything else in
  this app.
- **"Listen"** uses `voice.speakWithFallback(undefined, item.spokenText)`,
  never `speakClip`, because no Math item has a pre-generated ElevenLabs
  clip registered in the audio manifest — authoring one is a content task
  (`scripts/generate-audio.ts`), out of scope here. This always falls
  through to the browser's `speechSynthesis`, the same path every
  `ReadingItem` takes today regardless (see `docs/VOICE_TUTOR_SYSTEM.md`).

## Adaptive integration

`modules/adaptive/skills.ts` gained `mathSkillIdForItem()` and
`mathCandidates()`, following `readingCandidates()`/`writingCandidates()`'s
exact shape. `skillGraphRegistry.ts`'s `createDefaultSkillGraph()` now
folds `mathCandidates(getMathItems())` into the same candidate list Reading
and Writing already contribute to, so Math skills flow through the
existing `rankCandidates()` selector, `DEFAULT_SKILL_GRAPH`, and
`DEFAULT_MASTERY_REGISTRY` with no new selection mechanism — confirmed by
the pre-existing `mastery/model.test.ts` test asserting a Math attempt
replays through "the existing generic scoring rules" unchanged.

`MathAttemptMetadata` (already scaffolded in `types.ts` before this round,
generic enough for any future Math sub-domain) gained optional
`responseMode`/`expectedAnswer`/`transcript`/`matchType`/`provider` fields
— all optional, so the pre-existing "future domain generic contract" tests
(`mastery/model.test.ts`, `confusion.test.ts`'s "domain-agnostic
integration" suite) that construct a bare `{kind: "math"}` attempt for a
hypothetical non-Number-Recognition Math sub-domain still pass unchanged.
`measurementIssue()` in `attempts.ts` only applies the stricter
mode-specific checks (a tap needs both a selected and expected answer; a
spoken attempt needs a transcript) when `responseMode` is actually present
— it does not tighten validation for any other Math attempt shape.

Two new builders, mirroring `createReadingAttempt`/`createWritingAttempt`:
`createMathSpokenAttempt()` and `createMathTapAttempt()`
(`modules/adaptive/attempts.ts`).

## Confusion detection — investigated, found already domain-generic

`modules/adaptive/confusion.ts` needed **no structural changes**. It
already has a dedicated `"domain-agnostic integration"` test suite proving
a future Math confusion (`math.digit.6`/`math.digit.9`) is detectable
purely by supplying a `relationships` array and `skillGraph` — zero Reading
assumptions in `detectConfusions()` itself. The only two Reading-specific
pieces are (a) `remediationSkillId()`'s uppercase→lowercase letter remap,
which is a no-op for any non-Reading-letter skill id, and (b) one branch
of `recoveryTargets()` gated on `attempt.domain === "reading"` — Math never
enters that branch, it uses the pre-existing generic
`metadata.confusionTargetSkillIds` fallback path the same test suite
already exercises.

What this round actually added: `KNOWN_MATH_CONFUSION_PAIRS` (6/9 —
visual digit-shape confusion; 7/17 — verbal "seven"/"seventeen"; 13/30 —
verbal "thirteen"/"thirty") and `KNOWN_MATH_CONFUSION_RELATIONSHIPS`,
merged into a new `KNOWN_CONFUSION_RELATIONSHIPS` default (Reading's own
`KNOWN_READING_CONFUSION_RELATIONSHIPS` export is untouched and still
used directly by anything that referenced it before). Content was
deliberately structured so each pair is detectable through the response
mode that actually exercises it:

- **6/9 (visual)** is only detectable through a tap choice — a spoken
  "six"/"nine" are phonetically distinct, so this pair could never surface
  from a transcript. `modules/math/data/numbers.ts` deliberately includes
  6 as a tap distractor for 9's counting item and vice versa, so an actual
  visually-confused mis-tap produces real evidence (`confusedWithSkillId`
  set to the tapped number's own skill — the same domain-agnostic negative-
  evidence field Reading and Writing already populate).
- **7/17 (verbal)** is detectable through the spoken recognition items for
  7 and 17 — no special content needed. `routes/math.tsx` computes
  `confusedWithSkillId` the same way `routes/reading.tsx` already does:
  when a wrong transcript happens to match a sibling item's own accepted
  transcripts.
- **13/30** is registered even though "30" is outside this round's 0-20
  content range, so no attempt can ever reference `math.number.30` today.
  This mirrors an existing precedent already in the codebase
  (`skillGraphRegistry.ts`'s `futureLowercaseWriting` — "configured but not
  yet content-backed") rather than inventing a new one: inert now, ready
  the moment content extends past 20.

**Scope decision, stated plainly**: this round implements confusion
**detection** for Math (surfaces in `model.signals.activeConfusions`,
parent struggle messages, and the Learning Roadmap's struggle flag — all
already domain-agnostic, confirmed unchanged) but not **recovery**.
Reading's b/d recovery works through `modules/adaptive/discrimination.ts`,
a dedicated per-domain mastery-scoring subsystem (hardcoded
`READING_DISCRIMINATION_ACTIVITIES`, a Reading-typed `DiscriminationActivity`,
`updateDiscriminationMasteries()`) — building an equivalent for Math would
mean writing a second, parallel version of that same specialized machinery,
which is a materially bigger lift than either of the two response modes
actually asked for this round (spoken, and tap-for-counting). A confirmed
Math confusion will surface honestly to a parent/the roadmap but has no
built-in path to transition to "improving"/"resolved" yet. Flagged here as
a follow-up decision, not built ad hoc.

## Progress tracking

`modules/math/progress.ts` (localStorage-first) and `progressService.ts`
(Supabase mirror) mirror Reading's exact pattern. New migration:
`supabase/migrations/202609160001_math_item_progress.sql`, creating
`math_item_progress` with the identical shape and RLS convention as
`reading_item_progress`/`writing_item_progress` (owner-scoped select/
insert/update/delete, `unique(user_id, item_id)`). **Not yet applied to
production** — no database credentials in this environment, same
limitation noted for `reading_item_progress` originally. The app degrades
identically to Reading if it's never applied: `progressService.ts`'s
`recordMathItemCompleted`/`fetchMathProgress` fail silently and the
localStorage cache keeps the screen fully working.

## Navigation

Added a "Numbers" entry to `components/AppLayout.tsx`'s nav, alongside
Reading and Writing, same convention.

## Verification performed

- `tsc --noEmit` and ESLint clean on every touched/new file.
- Full test suite: **432/432 pass** (17 new: `modules/math/matching.test.ts`,
  `modules/adaptive/mathAttempts.test.ts`,
  `modules/adaptive/mathConfusion.test.ts` — the last proves 6/9 detection
  through the real module *default*, not just the pre-existing synthetic
  domain-agnostic test).
- Confirmed in a live dev server that `/math` renders and auth-gates
  identically to `/reading`/`/writing` (redirects to `/login`), zero
  console errors.
- **Not done**: a signed-in walkthrough of an actual spoken/tap round-trip.
  No test-account credentials were available this session — same
  limitation as the Voice Tutor and Edu Tutor rounds. Static verification
  (types, the full test suite including new Math-specific unit tests, and
  a line-by-line diff against Reading's already browser-verified pattern)
  stands in for it here.
