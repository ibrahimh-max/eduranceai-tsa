# Launch fixes (Samsung Galaxy A14 test, October 2026)

Fixes for what an 8-year-old ran into on a Samsung Galaxy A14 5G (Chrome and
Samsung Internet, about 412 px wide). Speech recognition and scoring were not
changed: no STT provider, model, scoring rule, alias or default was touched.

Browser checks live in `scripts/launch-checks/` and run against a dev server
started with every provider key blanked:

```
node scripts/dev-no-provider-keys.mjs --port 5174
node scripts/launch-checks/<check>.mjs
```

They use Playwright with the Chromium already installed by Playwright
(`playwright-core`, no browser download), a fake microphone, a fake signed-in
session and a local stand-in for Supabase. No provider is ever called.

## G1 — "Try again" and "Tap and speak" always work

The stuck state came from waiting: a failed attempt waited for progress to
save (Supabase, which can hang on a phone network) before re-arming the
microphone; Math's Listen and its reveal waited for an audio "ended" event
that some phones never send; and a recorder whose `stop` event never arrives
held the attempt forever.

- Every unfinished result (not heard, too quiet, close, wrong, technical
  error, provider timeout) goes through one `readyForNextTry()` per screen.
- Saving runs in the background; a screen that waits on it waits at most
  1.5 s (`voiceTutor/settle.ts`).
- Clip playback that never ends is cut off after 6 s.
- The recorder has a 2 s stop watchdog.

Evidence: `tests/launch-g1-retry.test.tsx` (each state pressed 10 times in a
row on the real screens, with a working and a stuck network: 13 of those fail
on the old code), `tests/launch-g1-recorder.test.tsx`, and
`docs/launch-checks/g1-retry-browser.txt`.

## G2 — Never moved on or skipped without learning

One rule for Reading, Math and Writing (`src/modules/lessonFlow/itemFlow.ts`):

| Wrong try | What happens |
| --- | --- |
| 1 | A hint (the targeted hint when one fits) and the child tries again |
| 2 | Edu demonstrates ("Listen to me first.") and the child repeats it |
| 3 | "Good trying! We'll come back to this one later." and **Skip for now** appears |

- Not heard, too quiet, close and technical problems never use up a try.
- Nothing moves on by itself after a failed try.
- **Next** (Reading's **Continue**) appears only after a success.
- **Skip for now** puts the item back near the end of the same lesson (once;
  a second skip carries it to tomorrow) and marks it for review the next day
  (browser storage, `lessonFlow/reviewMarks.ts`).
- A wrong choice in a "which one?" activity stays on it.

Edu's "we'll come back to it later" line is new: it is shown as text and is
silent until its clip is generated (it is on the regeneration list).

## G3 — Bigger lessons and a daily plan

- A lesson is the next new letters or numbers in curriculum order plus a
  review block of at most 3 earlier items, 8 to 10 in all
  (`lessonFlow/buildLesson.ts`). Items skipped yesterday come first in the
  block; the rest are the two most recent plus picks spread across everything
  learned before. Review comes AFTER the new items, never between them — see
  "Lessons run strictly in order" below.
- A brand-new learner has nothing to review yet, so their first lesson is 8
  new items.
- Reading's lesson-complete moment comes after the whole lesson.
- Today's plan (`src/modules/dayPlan`) on the home screen: 6 activities for a
  new learner, 7 for a returning one (warm-up review, listen and repeat, say
  it, tracing, counting objects, mini review, celebration).

Not done: the plan does not tick activities off as they are finished, and
"Say it: numbers" and "Counting objects" both open the Numbers lesson, which
mixes both kinds of item. Writing keeps short 4-item queues.

## G4 — Edu says the child's name

The greeting is "Welcome back," (or "Hi,") + the name + Edu's recorded line.
Where the name's sound comes from, in order:

1. a clip already stored for that name (on this device, or on the server);
2. a clip made by the voice service (ElevenLabs), when `ELEVENLABS_API_KEY` is
   set on the server (`src/lib/nameClip.functions.ts`);
3. the browser's own voice, an en-IN voice when the device has one;
4. text only (the bubble always shows the name).

The greeting never waits more than 1 second for steps 1–2; a clip that arrives
later is kept for next time. Names are never written to server logs. A
respelling table (`edu/personalization/nameRespelling.ts`) fixes how a few
common Indian names are said; add names there as families report them.

The words before the name ("Welcome back,", "Hi,") are new clips on the
regeneration list. Until they exist, the browser voice says them together with
the name.

Storage: the server keeps clips in memory for as long as an instance lives,
and each device keeps its own copy. A durable store shared by all servers
needs a storage bucket (not set up).

### Privacy and consent

When `ELEVENLABS_API_KEY` is set, **the child's first name is sent to
ElevenLabs** to make the spoken clip. Only the first name is sent, once per
name. The sign-up or profile screen needs a line that tells parents this and
asks for their consent, for example:

> Edu says your child's first name out loud. To do this, the first name is
> sent to our voice provider (ElevenLabs) once to make a short audio clip.

Without the key nothing is sent and the device's own voice is used.

## G5 — Writing screens trace the right shapes

Checked by eye on the preview sheet (`npx vite-node scripts/writing-trace-sheet.ts`,
`docs/launch-checks/writing-traces.png`): every letter and digit with its start
point, stroke numbers and direction arrows.

| Character | Was | Now |
| --- | --- | --- |
| 0 | the letter O's exact path | its own narrower oval, counter-clockwise from the top |
| N | one stroke starting at the bottom | down from the top-left, then slant down and push up |
| 9 | stem dropping from the middle of the loop | circle back from the top right, then straight down the right side |
| O, Q | clockwise | counter-clockwise from the top |
| A, M | first stroke drawn upward from the bottom | every stroke starts at the top |
| Y | second arm drawn upward | both arms slant down to the middle, then the stem |
| 5 | flat top first, one stroke | down, round the belly, then the flat top |
| 8 | started in the middle | starts at the top like an S |

Unsure (they vary between handwriting schemes; left as they were): T (across
first, some schemes pull down first), 1 (the small lead-in flag), K (the third
stroke starts at the middle) and the exact loop of 8.

"Watch me": the animation's clock started at the click, but the first frame's
timestamp can be earlier than that, so the first frame threw and the
animation stopped. The clock now starts at the first frame. Tests:
`tests/launch-g5-writing.test.tsx` (the old code fails them with that error).

## G6 — Phone layout

**Not tested on the Samsung phone.** Every check below is Chromium (Playwright)
with a phone user agent at the given widths; the Samsung browser, its display
size setting and its GPU were not available.

What was wrong (reproduced at 320 and 360 px, which is what a 412 px phone
with a larger display size gives): in portrait the controls share the bottom
row with Edu's 140 px column, leaving about 112 px for buttons 168-200 px wide,
so Your turn / Listen / Continue spilled past the left edge, and Math's Listen
and Next overlapped. At 320 px Reading's 8-dot progress pill also ran under the
Back button.

Fix (CSS, portrait up to 480 px wide; reworked after the Samsung report that
Listen and Next overlapped on "Name the number" and Your turn touched the left
edge): Edu's column, size and place are left exactly as on main. The action
buttons wrap onto rows instead (Math's and Writing's main button gets a row of
its own, the others wrap below it), with no fixed minimum widths, labels that
may wrap inside the button, a 48 px tap target, the scene's own 16 px side
gutter, and a bottom row that grows taller when the buttons need it (the board
above gives up the height). The scene can no longer be scrolled by script or
focus (`overflow: clip`): with large text, a scrolled scene had shifted every
control off the side and top. Buttons no longer grow on hover on narrow
screens (hover sticks after a tap on a phone). The compact header Math already
had now applies to every learner screen.

**Button check** — `scripts/launch-checks/buttons-layout.mjs`: Reading, Math
and Writing at 320, 360, 390, 412, 600, 768 and 1024 px, each with text at
100%, 130% and 150% (every element's font size scaled, as a phone's font-size
setting does), in each state the buttons change (start, ready, after a wrong
try, "come back later" with Skip for now, after a success with Continue/Next).
For every visible button: no two buttons' boxes intersect, it stays inside a
16 px side gutter and on screen, its tap target is at least 44 x 44 px, its
label is not clipped, and the scene has not scrolled. On origin/main it fails
(Listen overlaps Next at 412 px / 150%, and Listen sits 6 px from the edge);
results in `docs/launch-checks/buttons-layout-new.txt` and `-main.txt`.
Screenshots of Math "Name the number" at 412 px and 150% text:
`buttons-before-math-412-150.png` (origin/main) and
`buttons-after-math-412-150.png`.

Not covered: at 320 px with 150% text, Writing's longest speech bubble ("We'll
come back to this one later") runs up behind the tracing board and is partly
hidden. The bubble is not a button and its placement is unchanged.

Earlier check: `scripts/launch-checks/g6-layout.mjs` at 320, 360, 390, 412, 600, 768
and 1024 px, Reading and Math, before speaking / ready / after a wrong try /
after a success: no two controls (or a control and the speech bubble or the
progress pill) overlap, nothing is cut off at the sides or off screen.
224 checks passed against the production build before this rework
(`docs/launch-checks/g6-layout-browser.txt`).

### Edu's animation

Edu's live animation works on the Samsung phone, so it is left exactly as on
main. An extra fallback (a still picture when the browser lacks WebAssembly or
a 2D canvas) was added in c89e944 and removed again on request; the Edu
rendering files are identical to origin/main. `tests/launch-g6-edu.test.tsx`
covers main's own fallbacks (load error, a start that throws, a lost GPU
context, a load that never finishes).

## G7 — Edu's voice clips

**Pronunciation cannot be checked by a machine.** Which take sounds right is
for a person to decide on the audition page.

1. **Check every clip** — `npx vite-node scripts/check-audio-clips.ts` decodes
   all 175 files with the browser's decoder and checks: exists, not empty or
   silent, length, clipping, noise floor between words, silence before and
   after, speech level. Report: `docs/audio/clip-report.md`.
   First run: 5 failed (letter E and sound P: background noise; number 8: 0.7 s
   of silence at the end; sounds M and W: too loud). The clips you reported
   measured clean except number 4, which is 6–8 dB quieter than the other
   numbers (likely the "silent or dead" one on a phone speaker). The noise
   you heard in V, W, X and Y is not measurable as background between words.
2. **Safe local fix** — `npx vite-node scripts/fix-audio-clips.ts [--apply]`
   trims the ends, levels the speech to -17 dBFS (peak under -1 dBFS) and
   lowers the background between words by 12 dB. There is no ffmpeg on this
   machine, so it used the built-in path (Chromium to decode, JavaScript to
   process, an MP3 encoder); with ffmpeg installed, `--engine ffmpeg` uses
   silenceremove, afftdn and loudnorm instead. The 5 failing clips pass after
   it and were replaced (originals kept in `audition/old/`); every clip now
   passes the check (`docs/audio/local-fix-report.md`).
3. **Regeneration list** — `scripts/audio/regenerateList.ts`: H (Aitch),
   K (Kay), O (Oh), P (Pee), Y (Why), V (Vee), W (Double-you), X (Ex), number 4
   (four, Reading and Math), 5 (five, both), 10 (ten), 13 (thirteen), plus the
   new lines "Good trying! We'll come back to this one later.", "Welcome back,"
   and "Hi,". 3 takes each.
4. **Make them** — on your computer, with `ELEVENLABS_API_KEY` in the untracked
   `.env` (or the environment):
   ```
   npx vite-node scripts/regenerate-clips.ts            # dry run: lists all 51 takes, sends nothing
   npx vite-node scripts/regenerate-clips.ts --apply    # makes them in audition/candidates/
   ```
5. **Choose by ear** — `npx vite-node scripts/build-audition.ts`, then open
   `audition/index.html`: original, shipped now, local fix and each take side
   by side. The page writes the command that ships your pick, e.g.
   `npx vite-node scripts/regenerate-clips.ts --promote letter-h.mp3=v2`. For
   the three new lines, also set them to available (`src/data/edu/dialogue.json`
   for the dialogue line, `src/data/audio/manifest.ts` for the two prefixes).

`audition/` is gitignored and never shipped. None of the reported clips is
marked unavailable in the manifest (tested).

## G8 — The profile choice leads to the right place

| Option on sign-up | First screen before | First screen now |
| --- | --- | --- |
| Starting out (Pre-K, KG) | Dashboard | Reading (letters first) |
| Building the basics (Grades 1–5) | Dashboard | Reading (letters first) |
| Growing skills (Grades 6–8) | Dashboard | Diagnostic |
| High school (Grades 9–10) | Diagnostic | Diagnostic |
| `/onboarding/profile` (Grades 6–10, the older path) | Dashboard | Diagnostic |

Writing and Numbers follow from today's plan on the dashboard. "Starting
out" was not named in the brief; it is sent to Reading too, since it is the
earliest stage (change `firstRunDestination` in `src/modules/onboarding/flow.ts`
if it should land on the dashboard instead). A returning learner still goes to
the dashboard. Tests: `tests/launch-g8-first-screen.test.tsx`, one per option
through the real sign-up screen, and the Grade 6–10 profile screen.

## Edu's live animation starts loading with the page

Edu's animation file (`/animations/edu/edu-tutor.riv`, 2.7 MB) and the Rive
runtime (`rive.wasm`, 1.9 MB) used to be requested only once Edu's code had
loaded, so the still picture showed first. They are now preloaded from the
root head (`src/lib/eduRivePreload.ts`, used in `src/routes/__root.tsx`), at
low priority so they never hold up the page's own scripts. When the app
mounts, the warm-up makes sure the preload links are present; it does not call
`fetch()` itself, because that used up the preload and the runtime then
downloaded both files a second time. `vercel.json` gives `/assets/*` a one-year
immutable cache and `/animations/*` a one-week cache. Edu's rendering files
are unchanged.

Time from page load to `data-rive-status="ready"` (median; main and this
branch measured alternately, run by run, fresh profile each run, with the
`vercel.json` headers applied by a local proxy):

| Page | Normal: main → branch (7 runs) | Slow phone link: main → branch (5 runs) |
| --- | --- | --- |
| /math 412×915 | 1,828 → 1,716 ms | 14,711 → 15,140 ms (slower) |
| /math 1280×800 | 1,995 → 1,870 ms | 15,571 → 11,533 ms |
| /reading 412×915 | 1,980 → 1,843 ms | 15,241 → 10,678 ms |
| /reading 1280×800 | 1,952 → 1,901 ms | 15,452 → 14,423 ms |
| /writing 412×915 | 1,858 → 1,781 ms | 15,670 → 11,456 ms |
| /writing 1280×800 | 1,931 → 1,847 ms | 15,529 → 12,039 ms |

Slow link: 150 ms latency, 9 Mbit/s, 4× slower CPU. Open issue: on the slow
link Chrome sometimes does not reuse the preloaded `.riv` when Edu asks for it
10–15 s in, and downloads it again (seen in 3 of 5 traces, despite the cache
header). Those runs take about as long as main or longer (up to about 21 s),
while the others take 10–12 s. Re-measure with
`node scripts/launch-checks/edu-ready-time.mjs --vercel-headers --against <main URL> [--throttle]`.

## Lessons run strictly in order, with a labelled review block

A returning child on the Reading letters lesson saw this:

    i h j g k e l b m l n k o h p c q p r o s k t d u v s w n x e y x z

Every other letter is the real lesson (i j k l m n o p q r s t u v w x y z);
the ones in between are earlier letters coming back as review. Nothing on
screen said so, so it looked like the app was skipping and jumping at random.

Why it happened, and only to returning users: `buildLesson` built the queue as
N R N R N R… — one review item after each new one. A brand-new learner has
nothing learned yet, so there were no review items to interleave and their
lesson was already in order; a returning user with progress got the mix.

Now:

- The lesson's own items run strictly forward: after item N comes item N+1,
  and no earlier item appears between two new ones.
- Review comes afterwards as its own block, capped at 3 items
  (`REVIEW_BLOCK_MAX`). The screen shows "Quick review" over the board
  (`ReviewBlockLabel`) and Edu's bubble says it is a review
  (`REVIEW_BLOCK_COPY`), in Reading, Numbers and Writing.
- "Skip for now" puts the item at the very END of the lesson, inside that
  labelled block, instead of a couple of items ahead (which was a second way
  an earlier item reappeared mid-lesson).
- A missed item is retried in place, with the "Try again" button — never a
  silent repeat somewhere later.

Recorded on the production build at 412x915 as a returning user with letters
a-h finished and b-h marked for review
(`scripts/launch-checks/lesson-order.mjs`):

    I J K L M H(review) G(review) C(review) N O P Q R M(review) L(review)
    F(review) S T U V W R(review) Q(review) H(review) X Y

Tests: `tests/lesson-strict-order.test.ts` (letters, numbers and writing).

## Letter Z says "zed"; letter E is cleaner

The shipped Z clip said a drawn-out "zaa" with no closing consonant —
Deepgram was unavailable (no key), so Groq's Whisper stood in, and it heard
the old clip as "Zo" on all three listens. The manifest now asks for "Zed"
(`SPOKEN_RESPELLING`), the letter name `LETTER_SAY_AS` already tells the child
to say; speech recognition already accepted both "zed" and "zee", and
`tests/letter-z-e-audio.test.ts` pins that.

How the replacements were chosen, with no one listening: 8 candidates per
pronunciation per round (different written forms, seeds and stability or
similarity), each transcribed three times, then gated on

- the transcript being the letter in every listen, never "zaa"/"za"/"sir";
- at most 0.3 s of silence at either end, and no clipping;
- loudness inside the band the neighbouring clips span — Y to A for Z, D to F
  for E (those clips are 7 dB and 1.8 dB apart, so a tight window around their
  average would have been meaningless);
- "high confidence" calibrated on the 26 shipped letter clips themselves,
  which score -1.15 to -0.45 avg logprob and 0.01 to 0.82 no-speech: Whisper
  scores a lone letter poorly however clear it is, so the bar is "heard at
  least as clearly as the clips already in the app" (>= -0.85 and <= 0.80).

Among those passing, the closest to the neighbours in length and loudness won.

| Clip | Before | After |
| --- | --- | --- |
| letter-z.mp3 | 13,836 B / 0.789 s / -20.2 dBFS, heard "Zo" | 12,163 B / 0.697 s / -17.5 dBFS, heard "Zed" |
| letter-e.mp3 | 8,777 B / 0.549 s / -17.6 dBFS, heard "Eeeeeee" | 9,238 B / 0.511 s / -15.3 dBFS, heard "E." |

Z: "Zed." at stability 0.6, similarity 0.8, seed 3039 (5 of 16 passed).
E: "E." at stability 0.5, similarity 0.75, seed 3000 (1 of 16 passed), and it
beats the old clip on every check, which is why it was replaced.
Every candidate, including the best "zee" take, is in `audition/z-alternates/`
and `audition/e-alternates/` to listen to (gitignored).

## Clip volumes levelled (P, N, X and Reading's 4)

`letter-p.mp3` broke the project's own loudness rule at -8.6 dBFS (the ceiling
for an item is -10), the single failure in the clip check. It is now -12.9,
which matches its neighbours O (-12.1) and Q (-12.8).

Three more clips sat far outside the band their neighbours span, which a child
hears as one letter suddenly shouting or mumbling, so they were levelled the
same way:

| Clip | Before | After | Its neighbours |
| --- | --- | --- | --- |
| letter-p.mp3 | -8.6 dBFS | -12.9 | O -12.1, Q -12.8 |
| letter-n.mp3 | -22.5 dBFS | -15.3 | M -17.1, O -12.1 |
| letter-x.mp3 | -14.2 dBFS | -19.3 | W -18.5, Y -19.1 |
| number-4.mp3 | -12.7 dBFS | -19.3 | 3 -19.4, 5 -18.2 |

`scripts/level-clips.ts` does it: one constant gain over the whole clip
(`gainClip`) and nothing else — no re-recording, no trimming, no filtering, no
loudness normalisation — held back so the loudest sample stays under -1 dBFS
(`gainForTarget`), then re-encoded to the same name and format (mono MP3, 128
kbps). ffmpeg is not installed here, so the gain is applied to the decoded
samples with the project's own encoder. It picks a clip two ways: it breaks
the loudness rule in `scripts/audio/measure.ts`, or it is more than 4 dB
outside its neighbours' band (`--tolerance`). Letters, Reading's numbers and
Math's numbers were all checked — 57 clips — and a second run selects nothing,
so no clip is ever gained twice.

Two honest side effects of re-encoding (there is no lossless MP3 gain tool on
this machine): each levelled clip grew about 0.03-0.05 s of inaudible padding
silence at the edges, and its noise floor rose to the encoder's own (worst:
Reading's 4 at -62 dBFS, still 12 dB below the -50 limit). All 175 clips now
pass `scripts/check-audio-clips.ts`.

Reading's 4 and Math's 4 were the same recording and now differ by 6 dB: each
is levelled against its own neighbours, and Math's numbers run louder.
