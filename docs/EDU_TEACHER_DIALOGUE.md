# Edu Teacher Dialogue Layer

## Source of truth

[`src/data/edu/dialogue.json`](../src/data/edu/dialogue.json) is the runtime source of truth for
everything Edu can say. It contains the 60 preserved prerecorded lines plus one context-scoped
Writing demonstration line, grouped by teacher event, with each stable dialogue ID, exact spoken
text, and expected MP3 filename.

Change wording, add a reviewed phrase, or update an expected audio filename in `dialogue.json`.
Do not copy spoken lines into TypeScript or maintain a second inventory in this document. Dialogue
IDs are persistent audio identifiers and should not be renamed. Audio filenames must stay
synchronized with their JSON entries and with generated files under `public/audio/`.

This Markdown file documents behavior only. It is not a phrase manifest and is not consumed at
runtime. The JSON file itself is the reviewable and machine-readable audio manifest.

## Runtime architecture

- `dialogue.json` defines **what** Edu can say.
- `dialogueBank.ts` validates that external data and attaches TypeScript-owned priority, behavior,
  and selection-context policy. It contains no spoken lines.
- `selectDialogue.ts` decides **which** eligible phrase to use.
- `teacherController.ts` decides **when** Edu should speak and owns throttling, priority,
  interruption, and recent-history behavior.
- The shared audio layer decides **how** Edu speaks and guarantees cancellation and non-overlap.

The JSON boundary is validated immediately when the bank loads. Validation requires every
supported event category to have at least one entry; non-empty event-matching IDs, spoken text, and
MP3 filenames; known categories only; unique IDs; unique filenames; valid optional context lists;
boolean optional availability flags; and safe basename-only lowercase `.mp3` filenames. Invalid
data throws an `Invalid Edu dialogue data` error during development, tests, or startup.

The original 60 JSON entries retain their reviewed prerecorded files under `public/audio/`. The
Writing demonstration reserves `edu-demonstration-writing-01.mp3` with `available: false`; the
existing speech-synthesis fallback reads its exact text until that reviewed clip is generated. No
audio is generated at runtime.

## Reading triggers and throttling

- `lesson_started`: once, when the restored first item is ready.
- `activity_started`: when an adaptive discrimination activity begins.
- `skill_transition`: when the Reading item type changes.
- `first_success`: the first measured success in the session.
- `success`: a measured success that is not first, a recovery, or every third consecutive success.
  Only every third `success` event is spoken.
- `streak`: every third consecutive measured success.
- `first_error`: first genuine non-matching attempt on an item.
- `repeated_error`: second genuine non-matching attempt; followed by `demonstration` and the item
  pronunciation.
- `recovery`: first measured success after repeated help.
- `technical_retry`: microphone, transcription, API, network, or timeout failure. It does not alter
  genuine-error, streak, or recovery counters.
- `lesson_completed`: the four-item Reading summary.
- `milestone`: every second four-item summary.
- `instruction` and `hint` are supported for future Reading call sites, but are not invented from
  state the current lesson does not own.

Transitions, required instructions, demonstrations, technical retries, and higher-priority help
may replace obsolete speech. Equal/lower-priority incidental speech is suppressed while an
important line is playing. Starting the microphone, playing the current item, moving to the next
item, leaving the route, or continuing the lesson cancels obsolete narration. Spoken clips share
one channel and cannot overlap; sound effects remain independent.

Phrase selection rotates deterministically within the JSON array order, remembers six recent IDs,
and avoids the latest three whenever the event bank permits it.

## Writing triggers

- `lesson_started`: once, when the restored first tracing item is ready. It reuses the existing
  generic greeting.
- `activity_started`: only when the session crosses from letter tracing to number tracing, avoiding
  narration on every item.
- `demonstration`: when the learner explicitly chooses **Watch me**. This selects the Writing-only
  `Watch me trace it first.` entry.
- `first_error` and `repeated_error`: only for the first and second genuine measured poor traces.
  Existing supportive lines are reused.
- `first_success`, throttled `success`, and `streak`: measured unassisted successes, using the shared
  controller's existing counters and throttling.
- `recovery`: a measured success after the built-in demonstration/help has been used.
- `technical_retry`: an invalid trace measurement. It remains neutral and never consumes a genuine
  error event.
- `lesson_completed`: a measured success on the final remaining tracing item.

Starting a trace, clearing, skipping, advancing, changing items, or replaying a demonstration
cancels obsolete teacher speech through the shared voice channel. The Writing demonstration is
visual and has no independent audio track, so it cannot overlap another lesson-audio source.

## Semantic renderer contract

The controller exposes only `idle`, `talking`, `pointing`, `listening`, `thinking`, `encouraging`,
`helping`, and `celebrating`. The current image renderer maps those states to existing poses. No
animation library, animation filename, or numeric state assumption is part of this contract.

## Visual-message audit

- Retained because the learner must see them: the learning item, progress, Listen/Your Turn/Try
  Again controls, microphone and processing state, neutral technical-failure cue, and lesson
  summary.
- Shortened for combined visual/audio support: genuine retry is visually `Try once more.` while Edu
  supplies the spoken support.
- Removed from the large bubble because they are mainly heard: routine praise, success,
  processing/listening chatter, remediation chatter, and completion praise. Exact teacher dialogue
  remains in a polite screen-reader live region.

## Learner-name personalization

Edu uses the learner's name at two relationship moments only, in the **bubble text** — never in
routine feedback, and never in audio (the prerecorded clips cannot say an arbitrary name, and no
runtime TTS is used for it).

- **Source:** `student_profiles.name`, via `useSession().onboarding.profile`, reduced to a safe first
  name by `learnerFirstName`; a missing or unusable name falls back to generic copy.
- **New vs returning:** any completed Reading, Writing or Math item (local progress cache, merged
  with Supabase progress where hydrated) means returning; none means new.
- **Moments:** one greeting at lesson start, and one milestone/completion line — at most two uses of
  the name per browser session, guarded by `sessionStorage` (`personalMoments`). A refresh, a new
  question or moving between Reading, Writing and Math does not repeat them; a new tab session does.
- **Tone:** one copy table keyed by learning stage (`personalization/copy.ts`).
- **Known mismatch:** the prerecorded `edu.lesson_started.01` line says "Welcome back" for Writing
  regardless of whether the learner is new; changing it means re-recording, which this does not do.
