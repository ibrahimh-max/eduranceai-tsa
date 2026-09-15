# Edurance AI Pre-Build Audit

Audit date: 2026-09-02  
Scope: checked-in source, static assets, scripts, configuration, and package metadata.  
Constraint: inspection only. No application code, schema, dependency, deployment, or git-history changes were made.

## 1. Executive Summary

The repository is a substantial TanStack Start learning application with a real authenticated student flow, a deterministic diagnostic/question-bank/MRI/roadmap pipeline, and early Reading and Writing practice modules. The strongest implemented vertical is diagnostic → analysis → report → roadmap. Reading and Writing are usable learning activities, but their progression is fixed and their durable data is completion-only rather than attempt/mastery data.

The adaptive-learning foundation does not yet exist as one generic engine. There are several adjacent deterministic schedulers and mastery-like calculations: diagnostic tier ordering, prerequisite prioritization, roadmap concept completion, assessment comparison, and weekly pulse scheduling. They are separate namespaces and data models. None is a reusable child-skill mastery model consumed by Reading and Writing.

Parent screens are not a real parent system: both `/parent` and `/parent/weekly-report` redirect to `/dashboard` before rendering, and the components contain hardcoded placeholder datasets. There is no teacher portal, assignment schema, homework loop, or parent/teacher relationship model.

The voice stack is split. Reading input uses browser `MediaRecorder` plus a server-side Sarvam STT function when `SARVAM_API_KEY` is available. Reading output attempts pre-generated ElevenLabs MP3s and falls back to browser `speechSynthesis`; the repository contains the generator but no checked-in `public/audio/` directory in the inspected tree. Teaching narration and doubt voice use browser Web Speech APIs, with an OpenAI-compatible/Lovable server function used for text answers, not active audio generation.

| Area | Engineering/product readiness estimate |
| --- | ---: |
| Reading | 65% |
| Writing | 65% |
| Diagnostic + MRI | 75% |
| Roadmap | 65% |
| Adaptive Engine | 15% |
| Parent Progress System | 10% |
| Teacher/Homework System | 5% |
| Voice Pipeline | 60% |

These are readiness estimates, not code coverage. Build and TypeScript checks pass. `npm run lint` fails with 26,053 Prettier errors, mostly CRLF/style normalization errors, so repository hygiene is not currently green.

## 2. Current Architecture

Verified stack:

- TanStack Start with Vite and TanStack Router.
- React 19 and TypeScript.
- Tailwind CSS v4 via `@tailwindcss/vite`, Radix/shadcn-style UI primitives, Lucide icons, Recharts, KaTeX.
- TanStack Query provider at `src/routes/__root.tsx`.
- Supabase JS client at `src/integrations/supabase/client.ts`.
- Supabase Auth is the identity source. The client persists auth in `sessionStorage` under `edurance.auth`.
- Client-side `AuthGuard` protects selected screens; database services scope normal reads/writes with `auth.getUser()` and `user_id`.
- TanStack Start server functions are used for selected server-bound APIs: `src/lib/readingSpeech.functions.ts`, `src/lib/lesson.functions.ts`, `src/lib/doubt.functions.ts`, and diagnostic validation.
- Cloudflare Worker deployment is configured in `wrangler.jsonc`; `src/server.ts` wraps the TanStack server entry and normalizes SSR failures.

Major module boundaries:

```text
src/routes              screen and route composition
src/modules/auth        Supabase session, guards, onboarding state
src/modules/reading     early reading registry, matching, recorder, progress
src/modules/writing     tracing canvas, stroke matching, progress
src/modules/diagnostic  question repository, session, scoring, MRI, prerequisites
src/modules/evaluation  reusable diagnostic/assessment analysis modules
src/modules/roadmap     prerequisite roadmap and concept completion
src/modules/pulse       reassessment scheduling and served-question history
src/modules/reports     diagnostic report persistence and report helpers
src/modules/teaching    lesson player, interactions, AI teacher/doubt UI
src/modules/learning    local learning queue built from MRI/roadmap
src/modules/content     static subject/chapter/concept/lecture catalogs
src/modules/admin       CRUD/admin presentation and data access
src/data                static question banks, diagnostics, audio manifest
src/lib                 server functions, backend helpers, shared utilities
```

The app has two persistence patterns: local/session storage for instant UI state and Supabase best-effort mirrors for many features. Remote failures are frequently swallowed so the child flow continues. This is resilient for demos but makes live-data correctness dependent on the remote schema and RLS being present.

## 3. Existing Screens and Routes

There are 35 route files registered in `src/routes` and represented in `src/routeTree.gen.ts`.

| Path | Purpose / role | Status and dependencies |
| --- | --- | --- |
| `/` | Landing/welcome | UI route; auth-aware navigation; mostly client UI |
| `/welcome` | Welcome/onboarding entry | UI; uses auth/session and Edu |
| `/login` | Supabase email/password login | Real Auth call; live Supabase required |
| `/signup` | Account creation | Real Auth call; live Supabase/email confirmation required |
| `/verify-email` | Verification continuation | Auth/session UI; local optimistic verification state |
| `/onboarding/board` | Board selection | Session state; profile flow |
| `/onboarding/grade` | Grade selection | Session state; profile flow |
| `/onboarding/profile` | Student profile | Writes `student_profiles`; live Supabase required |
| `/dashboard` | Student home/dashboard | Mixed local/remote diagnostic/roadmap data; functional only with expected backend |
| `/diagnostic` | Timed diagnostic | Static question bank, local session, evaluation, Supabase attempt/answer persistence |
| `/assessment` | Assessment/improvement flow | Deterministic assessment modules; database dependencies vary by path |
| `/report` | Diagnostic/MRI report | Reads local/remote MRI/report state; functional path depends on persisted data |
| `/queue` | Learning roadmap queue | Builds from MRI report and local learning completion; static catalogs/placeholders |
| `/learn` | Learning catalog | Static content/catalog UI |
| `/learn/$subject` | Subject learning view | Static content and lesson data; AI calls may be optional |
| `/teaching` | Lesson/AI teacher experience | Real lesson UI and interactions; narration is browser speech; teacher video is placeholder |
| `/reading` | Early reading practice | Functional child interaction; fixed static sequence; remote sync best effort |
| `/writing` | Early writing/tracing practice | Functional canvas interaction; fixed static sequence; remote sync best effort |
| `/pulse` | Weekly reassessment | Local schedule plus remote mirror; diagnostic/pulse content and persistence |
| `/parent` | Intended parent dashboard | **Redirects to `/dashboard` in `beforeLoad`; component is not reachable** |
| `/parent/weekly-report` | Intended weekly report | **Redirects to `/dashboard`; hardcoded placeholder data** |
| `/admin` | Admin shell | Auth/admin guard; live data depends on Supabase tables/RLS |
| `/admin/*` | Boards, grades, subjects, chapters, concepts, questions, lectures, reports, students, tags, Bloom, moderation, waitlist, flagged attempts | Admin CRUD/read UI; live verification requires admin account and schema |

The parent route files are therefore UI-only prototypes, not working parent functionality. No teacher-specific route is registered.

## 4. Existing Feature Matrix

| Feature | Status | Evidence | Problems |
| --- | --- | --- | --- |
| Supabase email/password auth | PARTIALLY WORKING / UNVERIFIED | `src/modules/auth/session.ts`, `src/routes/login.tsx`, `src/routes/signup.tsx` | Requires live project, email configuration, and expected schema |
| Auth guard | WORKING in code | `src/modules/auth/AuthGuard.tsx` | Browser/live-session behavior not manually tested |
| Student onboarding/profile | PARTIALLY WORKING | `src/modules/students/service.ts`, onboarding routes | Depends on absent checked-in migrations/RLS |
| Diagnostic question bank | WORKING locally | `src/modules/diagnostic/localJsonRepository.ts`, `src/data/question-bank/**` | Large static catalog; remote ingestion path is separate |
| Timed diagnostic | WORKING in code | `src/modules/diagnostic/session.ts`, `/diagnostic` | Browser flow not manually verified |
| Deterministic scoring | WORKING locally | `src/modules/diagnostic/evaluation.ts`, `src/modules/evaluation/**` | Separate diagnostic/assessment models exist |
| Learning MRI | PARTIALLY WORKING | `src/modules/diagnostic/mri.ts`, `mriStorage.ts` | Remote table/RLS unverified; namespace drift risk |
| Prerequisite roadmap | PARTIALLY WORKING | `src/modules/roadmap/generator.ts`, prerequisite JSON | Concept IDs must align across catalogs; persistence schema unverified |
| Weekly pulse | PARTIALLY WORKING | `src/modules/pulse/**`, `/pulse` | Local-first scheduling; live table/RLS unverified |
| Reading practice | WORKING as fixed practice | `src/routes/reading.tsx`, `src/modules/reading/**` | No mastery model, timing, or real attempt history |
| Writing practice | WORKING as fixed practice | `src/routes/writing.tsx`, `src/modules/writing/**` | No stroke history/mastery model; thresholds are guessed |
| Reading STT | PARTIALLY WORKING | `src/lib/readingSpeech.functions.ts` | Sarvam key/provider/network/browser permissions unverified |
| Reading TTS | PARTIALLY WORKING | `src/modules/audio/player.ts`, `src/data/audio/manifest.ts` | MP3 presence not verified; fallback is browser-dependent |
| Teaching lesson player | PARTIALLY WORKING | `src/modules/teaching/components/LessonPlayer.tsx` | Video assets and some content are placeholders |
| AI doubt answer | PARTIALLY WORKING | `src/lib/doubt.functions.ts` | Requires `LOVABLE_API_KEY`; hard-fails when missing |
| Parent dashboard | PLACEHOLDER / UNREACHABLE | `src/routes/parent.tsx` | Redirects; hardcoded stats |
| Weekly parent report | PLACEHOLDER / UNREACHABLE | `src/routes/parent.weekly-report.tsx` | Redirects; hardcoded report and browser print/share only |
| Teacher portal | NOT BUILT | No teacher route/role/assignment model found | Teaching means AI lesson experience, not teacher administration |
| Generic adaptive engine | NOT BUILT | No caller-connected generic engine found | Existing “adaptive” terms refer to unrelated systems |

## 5. Reading System

### Content and sequence

`src/modules/reading/index.ts` imports `letterItems`, `numberItems`, and `wordItems`, concatenates them, and sorts by numeric `order`. The declared stage order is letter → number → word. The data files are:

- `src/modules/reading/data/letters.ts`
- `src/modules/reading/data/numbers.ts`
- `src/modules/reading/data/words.ts`

No sentence, rhyme, passage, discrimination, similar-item, or adaptive content registry was found in the Reading module.

### Runtime flow

1. `/reading` renders `ReadingPage` behind `AuthGuard`.
2. `getReadingItems()` loads the in-memory static registry.
3. Local completed IDs are read from `edurance.reading.completed.v1`; the first uncompleted item is selected. If all are complete, the last item remains selected.
4. `fetchReadingProgress()` queries `reading_item_progress` for the authenticated user and unions remote completions into local storage.
5. Listen uses `playClip(currentItem.id)`. The player tries `/audio/<id>.mp3`; on load/play failure it calls browser `speechSynthesis` using the manifest text.
6. Your turn calls `useMicRecorder`, converts the Blob to base64, and calls the TanStack server function `transcribeReadingAttempt`.
7. The server function reads `SARVAM_API_KEY`, sends multipart audio to `https://api.sarvam.ai/speech-to-text` using model `saaras:v3`, and returns `{ transcript: string | null }`.
8. `matchTranscript(currentItem, transcript)` applies the local accepted-transcript logic. A non-`no_match` outcome celebrates and advances.
9. A real unmatched transcript is best-effort logged to `reading_unmatched_transcript_log`.
10. A missing transcript, API failure, recording failure, or exception uses “say it together”, plays the item, and advances. A real mismatch gets one retry; after two attempts it also advances.
11. Advancement calls `readingProgress.markCompleted`, writes local completion, best-effort mirrors to `reading_item_progress`, and selects `getNextReadingItem(currentItem.id)`.

The next item is selected **only by the static sorted `order` field**. Accuracy, transcript quality, attempts, time, speed, history, difficulty, and mastery do not affect selection. The child cannot enter a permanent failure state, which is intentional, but the system currently treats fallback/failed recognition as completion.

## 6. Writing System

### Content and sequence

`src/modules/writing/index.ts` combines `src/modules/writing/data/letters.ts` and `src/modules/writing/data/numbers.ts`, sorts by `order`, and exposes `getNextWritingItem`. There is no lowercase dataset, word dataset, or adaptive progression in this module unless represented indirectly by future data not present in the registry.

### Runtime flow

1. `/writing` renders behind `AuthGuard` and loads the static writing registry.
2. Local completion is read from `edurance.writing.completed.v1`; remote completion is reconciled from `writing_item_progress`.
3. `WritingCanvas` collects pointer/touch input and samples points through `strokeSampling.ts`.
4. Noise strokes are discarded when below `MIN_STROKE_POINTS = 4` or `MIN_STROKE_LENGTH = 3`.
5. `strokeMatching.ts` compares the accumulated trace against guide strokes using nearest-distance checks.
6. A trace passes when containment is at least 80% and guide coverage is at least 70%, with a band tolerance of 12.
7. The algorithm is explicitly stroke-order independent. It does not enforce order.
8. On success, `writingProgress.markCompleted` writes local completion and best-effort mirrors to `writing_item_progress`; the next static `order` item is selected.
9. On failure, the UI permits a second try and `attemptLog.ts` records failed scores/attempt number to `writing_failed_attempt_log` best effort. Failure does not create a mastery decrement or adaptive recommendation.

The implementation has real canvas/pointer evaluation, but thresholds are starting guesses and the durable log is failure-only. There is no response-time measurement, full stroke payload, success attempt record, stroke-order score, confusion model, or generic mastery update.

## 7. Diagnostic System

The diagnostic system is the most developed learning-data pipeline.

- Static question banks live under `src/data/question-bank/<board>/Grade_<n>/<subject>/tier{1,2,3>...json`.
- Diagnostic-specific datasets also exist under `src/data/diagnostics/cbse` and `src/data/diagnostics/ssc`.
- `src/modules/diagnostic/localJsonRepository.ts` registers the local repository at router startup in `src/router.tsx`.
- `src/modules/diagnostic/repository.ts` defines a repository abstraction with filtering and sorting by tier, Bloom, difficulty, subject, concept, and tags.
- Question metadata includes board, grade, subject, chapter/concept, tier, difficulty, Bloom, options, correct answer, explanations, misconception labels, and source metadata where supplied.
- `src/modules/diagnostic/session.ts` maintains a timed session in localStorage, orders questions by subject/tier, records answers, and packages a submission.
- `src/modules/diagnostic/evaluation.ts` and `src/modules/evaluation/**` calculate deterministic correctness, per-subject/per-concept performance, score bands, and analysis.
- `src/modules/diagnostic/attemptService.ts` and `src/modules/diagnostic/service.ts` persist diagnostic attempts and answers to Supabase.
- `src/modules/diagnostic/prerequisiteMap.ts` consumes prerequisite JSON such as `src/data/prerequisites/ssc_grade10_math.json`.
- `scripts/ingest-questions.ts` is an ingestion utility; it is not the runtime repository.

The diagnostic score, misconception assignment from question metadata, concept aggregation, tier logic, and prerequisite calculations are deterministic in the inspected code. LLM-powered code is separate: `src/lib/lesson.functions.ts` and `src/lib/doubt.functions.ts` call an OpenAI-compatible Lovable endpoint using `LOVABLE_API_KEY` for lesson/doubt functionality. No LLM is required for the core diagnostic scoring/MRI calculation.

## 8. Learning MRI

The effective flow is:

```text
question bank
  → local diagnostic session and answer record
  → deterministic evaluation
  → concept/topic aggregation and misconception signals
  → prerequisite/dependency analysis
  → priority/roadmap generation
  → local MRI cache plus best-effort Supabase persistence
  → report and learning queue screens
```

Relevant files include `src/modules/diagnostic/evaluation.ts`, `analysis.ts`, `mri.ts`, `mriStorage.ts`, `conceptDictionary.ts`, `conceptDictionaryData.ts`, `prerequisiteMap.ts`, `src/modules/reports/service.ts`, and `src/modules/roadmap/generator.ts`.

The MRI is a report/analysis snapshot, not a continuously updated child mastery model. It contains scores, strong/weak areas, gaps, and roadmap implications, but the Reading/Writing modules do not call it to choose their next item.

High-priority namespace risk: the repository contains static question-bank concepts, diagnostic datasets, `src/modules/content/data/concepts.ts`, and a separate `conceptDictionaryData.ts`. The code has lookup/fallback paths such as “General”, “Science”, or generated display names when a concept lookup misses. This is resilient for rendering but can silently turn an ID mismatch into a non-canonical concept. The code should be treated as partially verified until representative board/grade runs are compared end-to-end.

## 9. Roadmap System

`src/modules/roadmap/generator.ts` prioritizes concepts using diagnostic analysis, prerequisites, downstream unlock information, phase/grouping logic, and mastery bands. `src/modules/roadmap/progress.ts` stores local concept-understood/regressed state; `progressService.ts` mirrors it to `roadmap_concept_progress`.

`src/modules/learning/engine.ts` then builds a lecture queue from the MRI report roadmap. Its MVP rules are deterministic: strong concepts or locally completed concepts are completed; the first non-completed card is current; later cards are locked. Teacher, thumbnail, and video values come from placeholder arrays in `src/modules/learning/data/placeholders.ts`.

This is reusable as prerequisite and prioritization infrastructure, but it cannot yet consume a unified Child Mastery Model without an adapter. Its “mastery” is primarily report-band/completion state rather than item-level longitudinal mastery.

## 10. Weekly Pulse System

`src/modules/pulse/scheduling.ts` stores a local schedule and mirrors it to `pulse_schedule`. A pulse is due after seven days or early after three concepts are marked complete, whichever comes first. `src/modules/pulse/servedQuestions.ts` and `servedQuestionsService.ts` track served questions to avoid repeated delivery. `/pulse` loads the schedule, serves a deterministic set, evaluates before/after concept performance, and updates related progress/report state.

Reusable pieces:

- due-date scheduling and early trigger logic;
- served-question history;
- before/after comparison in `src/modules/assessment/improvement.ts`;
- concept regression/completion persistence;
- report/roadmap refresh hooks.

Limitations: pulse is a reassessment workflow around diagnostic concepts, not a generalized scheduler for Reading/Writing skills. Mastery changes are report/assessment comparisons, not a common event-based mastery update. Repeated-question behavior and live Supabase state remain unverified.

## 11. Voice System

### Input — child speech

- Microphone: browser `MediaRecorder` via `src/modules/reading/useMicRecorder.ts`.
- Submission: Blob → base64 in `src/modules/reading/audioEncoding.ts` → TanStack server function.
- Provider: Sarvam STT at `https://api.sarvam.ai/speech-to-text`.
- Server secret: `SARVAM_API_KEY`.
- Model/mode: `saaras:v3`, `transcribe`.
- Matching: local `src/modules/reading/matching.ts`.
- Failure: missing key, denied microphone, empty audio, network failure, non-OK response, or malformed response returns null/advances through together-fallback. A real nonmatching transcript is logged and may receive one retry.

This is implemented in code but requires manual browser permission testing and a valid Sarvam account to verify operational behavior.

### Output — child hears Edurance

- Runtime primary attempt: static MP3 path `/audio/<manifest-file>.mp3` through `src/modules/audio/player.ts`.
- Static registry: `src/data/audio/manifest.ts`, derived from Reading data plus Edu phrases.
- Generation: `scripts/generate-audio.ts` calls ElevenLabs offline/build-time only.
- Build-time secrets: `ELEVENLABS_API_KEY`, optional `ELEVENLABS_VOICE_ID`.
- Runtime fallback: browser `window.speechSynthesis`, `en-IN`, rate 0.85, pitch 1.05.
- Checked-in audio: no `public/audio/` directory was found in the inspected repository listing, so the MP3 path is architecture-ready but not verified as populated.

Teaching narration in `src/modules/teaching/ai/useAITeacher.ts` and `LessonPlayer.tsx` uses browser `speechSynthesis` directly. It does not call ElevenLabs. Comments describe a future OpenAI TTS route, but no active TTS server function was found. OpenAI-compatible/Lovable calls are used for text lesson/doubt generation, not the Reading pronunciation path.

## 12. Database

No checked-in `supabase`, `db`, or `migrations` directory was discovered. The table names below are inferred from source queries and comments; whether migrations have been applied to the live Supabase project cannot be established from this repository.

| Table | Purpose | Feature using it | Read/write path | RLS status from repo |
| --- | --- | --- | --- | --- |
| `student_profiles` | Auth-user student profile | Auth/onboarding | `students/service.ts` get/upsert | Expected in comments; not verifiable |
| `diagnostic_attempts` | Diagnostic/pulse attempts | Diagnostic/reports | `diagnostic/service.ts`, `attemptService.ts`, `reports/service.ts` | Not verifiable |
| `diagnostic_answers` | Per-question answers | Diagnostic | `diagnostic/service.ts` | Not verifiable |
| `diagnostic_reports` | Saved diagnostic analysis | Reports | `reports/service.ts` | Expected in comments; not verifiable |
| `learning_mri_reports` | MRI snapshots/history | MRI storage | `diagnostic/mriStorage.ts` | Not verifiable |
| `reading_item_progress` | Completed Reading items | Reading | `reading/progressService.ts` | Not verifiable |
| `writing_item_progress` | Completed Writing items | Writing | `writing/progressService.ts` | Not verifiable |
| `reading_unmatched_transcript_log` | Real unmatched transcripts | Reading telemetry | `reading/transcriptLog.ts` | Not verifiable; insert client uses minimal unauthenticated client |
| `writing_failed_attempt_log` | Failed trace scores | Writing telemetry | `writing/attemptLog.ts` | Not verifiable; insert client uses minimal unauthenticated client |
| `roadmap_concept_progress` | Understood/regressed concepts | Roadmap/pulse | `roadmap/progressService.ts` | Not verifiable |
| `pulse_schedule` | Next pulse and last attempt | Pulse | `pulse/schedulingService.ts` | Not verifiable |
| `served_questions` | Pulse question history | Pulse | `pulse/servedQuestionsService.ts` | Not verifiable |
| `learning_plans` | Learning-plan persistence | Learning plan | `learning-plan/service.ts` | Not verifiable |
| `moderation_log` | Moderation events | Shared/admin | `shared/moderationLog.ts` | Not verifiable |

The client falls back to a hardcoded public Supabase URL and publishable key if Vite variables are absent. A publishable/anon key is normally client-safe, but the repository does not prove RLS correctness. No privileged service-role key was found in source. The log writers do not visibly attach the authenticated user ID in their insert payloads, which makes their security posture especially dependent on table policies and database defaults.

## 13. Authentication and Roles

The actual user model is one Supabase Auth user with a student profile row. `session.ts` names the UI identity `MockUser` and derives a parent display name from Auth metadata, but this is presentation naming, not a parent role.

Present:

- Supabase Auth session and email confirmation handling.
- `student_profiles` ownership by `user_id`.
- `AuthGuard` for authenticated screens.
- `AdminGuard` and `adminAccess.ts` for admin access checks.
- User-scoped local cache purge on auth-user changes.

Missing:

- parent profile table and parent role;
- teacher profile/role;
- school/class entities;
- parent-child relationship table;
- teacher-student relationship table;
- assignment/homework entities;
- role-aware route and data policies.

## 14. External Services

| Service | Usage | Active status |
| --- | --- | --- |
| Supabase Auth/Postgres | Auth, profiles, attempts, reports, progress mirrors | Code-connected; live schema/RLS unverified |
| Sarvam | Reading STT server function | Code-connected when key exists; runtime unverified |
| ElevenLabs | Offline MP3 generation only | Script exists; generated assets not verified |
| Lovable/OpenAI-compatible API | Lesson/doubt text generation | Server functions exist; key/config/runtime unverified |
| Cloudflare Workers | Deployment target | Configured; not deployed/tested in this audit |
| Browser Web Speech API | TTS and teaching narration; browser STT in doubt UI | Code-connected; browser support unverified |

## 15. Security Findings

### HIGH

- RLS cannot be verified because no migrations/schema policies are checked in. The application assumes user-scoped tables and policies exist.
- `reading/transcriptLog.ts` and `writing/attemptLog.ts` create a minimal Supabase client with `persistSession: false` and insert without visibly supplying `user_id`. If the corresponding tables permit anon inserts, telemetry can be spoofed or cross-user; if RLS blocks anon, logging silently fails.
- Parent/report prototypes contain fabricated student performance and teacher-recommendation content. If exposed by removing redirects without replacing data access, this would present false progress to users.

### MEDIUM

- The public Supabase URL and publishable key have hardcoded fallbacks in `src/integrations/supabase/client.ts`. The key is intended to be public, but environment-specific configuration is obscured and cannot be rotated solely through checked-in config.
- User-scoped local/session cache handling is complex and some module keys are explicitly described as un-namespaced; correctness relies on the auth cache purge sequence.
- Base64 microphone audio is accepted by a server function with a schema requiring only a nonempty string. There is no explicit size limit in the function before decoding/uploading.

### LOW

- LLM-backed doubt/lesson inputs are user-controlled and passed into prompts/server requests. The audit found no systematic prompt-injection boundary or output policy beyond the provider call.
- Browser clipboard/share and print flows fail silently, reducing diagnosability.

No service-role or other privileged Supabase key was found in the inspected source.

## 16. Bugs and Broken Behaviour

### CRITICAL

- None proven by static inspection.

### HIGH

- `/parent` and `/parent/weekly-report` are unreachable because `beforeLoad` redirects to `/dashboard`.
- Parent screens use hardcoded placeholder data and are not connected to reports/progress.
- Adaptive behavior is absent from Reading and Writing: every completion advances the fixed registry, including recognition fallback.
- Database migrations/RLS are absent from the repository, so a fresh environment cannot be reliably reproduced from source alone.

### MEDIUM

- `npm run lint` fails with 26,053 errors. Build and TypeScript still pass, but CI quality gates using lint will fail.
- Reading and Writing remote persistence is best effort and completion-only; important telemetry may disappear if the table is missing or a write fails.
- No checked-in generated MP3 audio directory was found; output depends on browser speech fallback unless generation occurs elsewhere.
- Edu expression registry includes `focused` and `solve`, while the inspected `public/edu` listing contains `edu-happy`, `edu-thinking`, `edu-idea`, `edu-excited`, `edu-greatjob`, `edu-confused`, `edu-awesome`, `edu-wave`, `edu-study`, `edu-reading`, and related files but not `edu-focused.png` or `edu-solve.png`. `EduAvatar` has a happy fallback, so these expressions may render the wrong asset.

### LOW

- Build emits a warning that `vite-tsconfig-paths` is redundant with the current Vite version.
- Build emits a large-chunk warning, including a large main client chunk and a large Teaching chunk.
- Silent catch blocks are widespread by design for child-facing resilience, but they make production observability incomplete.

## 17. Placeholder / Mock / Dead Systems

- `src/routes/parent.tsx`: hardcoded overview, weekly activity, mastery, weak concepts, lesson history, and roadmap; unreachable due to redirect.
- `src/routes/parent.weekly-report.tsx`: hardcoded report, teacher recommendation, scores, dates, and goals; print/share are browser-only; unreachable due to redirect.
- `src/modules/parent/README.md`: explicitly says placeholder/no implementation.
- `src/modules/reports/README.md`: explicitly says placeholder/no implementation, despite `reports/service.ts` supporting diagnostic report persistence.
- `src/modules/learning/data/placeholders.ts`: placeholder teachers, gradients, and video URLs used by queue generation.
- `src/modules/teaching/components/TeacherVideoPlaceholder.tsx`: explicit placeholder for future video assets.
- `src/modules/teaching/ai/narration.ts` and `useAITeacher.ts`: mock/static narration scripts with browser speech; comments describe future OpenAI TTS.
- `src/modules/learning/storage.ts`: localStorage-backed placeholder persistence for learning queue completion.
- `src/modules/diagnostic/storage.ts`: local latest-diagnostic placeholder storage alongside more developed MRI storage, creating a duplicated persistence namespace.
- Content catalogs exist in both `src/modules/content/data/*` and diagnostic/question-bank namespaces. Fallback display names reduce crashes but can hide mismatched IDs.
- Audio manifest/generator architecture exists, but generated MP3 presence is not established from the checked-in tree.

## 18. Technical Debt

- No repository-owned migrations or generated database types means the schema contract is comments plus query strings.
- Completion, diagnostic score bands, roadmap concept progress, pulse comparison, assessment improvement, and future mastery would currently be separate data models.
- Local-first caches are useful for responsiveness but are not consistently user-namespaced across modules.
- Best-effort persistence without a durable retry/outbox makes data loss possible while keeping the UI apparently successful.
- Parent and teacher product concepts are represented by screens/comments but not by domain models.
- Static duplicated content namespaces risk canonical-ID drift.
- Lint formatting debt is large enough to obscure genuine lint findings.
- No automated unit/e2e test script is defined in `package.json`; critical flows remain manually unverified.

## 19. Reusable Components for Adaptive Learning

Preserve and adapt:

- `src/modules/diagnostic/repository.ts`: repository abstraction and metadata filters.
- `src/modules/diagnostic/session.ts`: event/session shape, timing boundary, answer records, and local resume mechanics.
- `src/modules/diagnostic/evaluation.ts` and `src/modules/evaluation/**`: deterministic scoring/aggregation patterns.
- `src/modules/diagnostic/mri.ts`: concept-level aggregation and gap analysis ideas.
- `src/modules/diagnostic/prerequisiteMap.ts` and `src/data/prerequisites/**`: prerequisite graph inputs.
- `src/modules/roadmap/generator.ts`: prioritization/downstream unlock concepts.
- `src/modules/pulse/**`: schedule, served-question history, reassessment, and regression concepts.
- `src/modules/reading/matching.ts`: transcript normalization/matching boundary.
- `src/modules/writing/strokeMatching.ts`: measurable containment/coverage scores.
- Reading/Writing registries and stable item IDs.
- `reading_item_progress`/`writing_item_progress` as migration seeds, not sufficient final schemas.
- `EduAvatar` and shared expression API, after fixing asset coverage.
- Server-function boundary for provider secrets.

## 20. Missing Foundations for the 30-Feature Build

| # | Feature | Classification |
| ---: | --- | --- |
| 1 | Adaptive Learning Engine | PARTIAL adjacent logic; not built generically |
| 2 | Child Mastery Model | NOT BUILT |
| 3 | Reading Learning System | PARTIAL; fixed practice exists |
| 4 | Writing Learning System | PARTIAL; fixed tracing exists |
| 5 | Early Mathematics Learning System | PARTIAL content/teaching only; not early-learning mastery system |
| 6 | Adaptive Content Selection | NOT BUILT |
| 7 | Skill & Prerequisite Graph | PARTIAL; prerequisite maps exist for selected content |
| 8 | Learning Attempt Tracking | PARTIAL diagnostic/failed logs; not unified |
| 9 | Confusion Detection | PARTIAL misconception metadata; no child-level confusion engine |
| 10 | Spaced Repetition & Decay | NOT BUILT |
| 11 | Parent Dashboard | PLACEHOLDER/unreachable |
| 12 | Parent Progress Reports | PLACEHOLDER/unreachable |
| 13 | Teacher Dashboard | NOT BUILT |
| 14 | Teacher Assignment System | NOT BUILT |
| 15 | Student Homework System | NOT BUILT |
| 16 | Teacher Progress Reports | NOT BUILT |
| 17 | Parent–Teacher Update System | NOT BUILT |
| 18 | Student Learning History | PARTIAL snapshots/progress; no unified history |
| 19 | Voice Tutor System | PARTIAL teaching narration and doubt UI |
| 20 | Child Speech Recognition | PARTIAL Reading Sarvam path |
| 21 | Pronunciation Assessment | PARTIAL transcript matching only |
| 22 | Edu Tutor Interaction | PARTIAL; avatar/AI teacher/interactions |
| 23 | Personalized Learning Roadmap | PARTIAL diagnostic-based roadmap |
| 24 | Weekly Progress & Reassessment | PARTIAL pulse/assessment |
| 25 | Adaptive Recommendation System | NOT BUILT |
| 26 | Notification & Reminder System | NOT BUILT; pulse due logic is not notification delivery |
| 27 | School/Class/Student Management | NOT BUILT; admin student screen is not classroom domain model |
| 28 | Parent–Student Linking | NOT BUILT |
| 29 | Teacher–Student Linking | NOT BUILT |
| 30 | Learning Analytics & Insight | PARTIAL diagnostic analysis; no unified analytics layer |

## 21. Dependency Map

```mermaid
flowchart TD
  Events[Unified learning attempts] --> Mastery[Child mastery model]
  Skills[Canonical skill/item IDs] --> Mastery
  Prereqs[Prerequisite graph] --> Selector[Adaptive content selector]
  Mastery --> Selector
  History[Longitudinal learning history] --> Mastery
  Selector --> Reading[Reading]
  Selector --> Writing[Writing]
  Selector --> Math[Early mathematics]
  Reading --> Events
  Writing --> Events
  Math --> Events
  Mastery --> Parent[Parent reporting]
  Mastery --> Teacher[Teacher reporting]
  Assignments[Teacher assignments] --> Homework[Student homework]
  Homework --> Events
  ParentLink[Parent/student links] --> Parent
  TeacherLink[Teacher/student links] --> Teacher
  Scheduler[Spaced repetition + pulse scheduler] --> Selector
  Voice[Voice input/output] --> Reading
```

The first dependency is not UI. It is canonical item/skill identity plus a unified attempt event shape that Reading, Writing, Diagnostic, Pulse, and future Math can all emit.

## 22. Recommended Build Order

For a three-day sprint, the dependency-optimized sequence is:

1. Freeze canonical item/skill identifiers and define the unified learning-attempt contract.
2. Define the child mastery state and deterministic update rules using existing accuracy, score, attempts, time, and recency signals.
3. Build one adaptive selector with explicit fallback behavior, then make Reading the first consumer.
4. Add Writing as the second consumer using containment/coverage scores and retry metadata.
5. Persist attempts/mastery/history durably and reconcile local-first state without silent data loss.
6. Connect the existing roadmap/pulse concepts to the same mastery state.
7. Replace parent prototypes with real data-backed progress summaries.
8. Only then add teacher/student links and the minimal assign → complete → report loop.
9. Harden voice telemetry and provider fallback after the learning event contract exists.

Do not start with parent visual polish or teacher UI: both depend on trustworthy attempt/mastery data.

## 23. Immediate Blockers

- Establish a source-controlled Supabase schema/migration process and verify RLS policies for every referenced table.
- Resolve canonical IDs across question banks, diagnostic concepts, content catalogs, and prerequisite maps.
- Define the unified attempt event before implementing adaptive selection.
- Decide whether recognition fallback counts as completion or as an unmeasured/support outcome; the current Reading behavior would otherwise inflate mastery.
- Add a durable strategy for remote-write failure and cross-device reconciliation.
- Make the lint/format baseline actionable so future changes are reviewable.
- Manually verify auth/onboarding, diagnostic submission, report, roadmap, Reading microphone/STT, and Writing pointer/touch flows in a configured environment.

## Terminal Summary

- Total routes: 35 route files.
- Working features by code-path inspection: auth/session flow, static learning content, diagnostic engine, deterministic scoring, Reading fixed practice, Writing fixed practice, parts of roadmap/pulse, Edu avatar component.
- Partial features: onboarding persistence, MRI/report persistence, roadmap persistence, pulse, Reading/Writing remote sync, Sarvam STT, ElevenLabs audio path, teaching/AI tutor.
- Broken/unreachable features: parent dashboard and weekly report routes redirect before render; lint command fails.
- Critical bugs proven: none.
- Database tables discovered from source: 14.
- Migrations discovered: 0 checked-in migration files/directories.
- Highest-risk architectural issue: there is no canonical, unified, durable learning-attempt/mastery model; existing “adaptive” pieces are disconnected and parent UI is fabricated.
- Adaptive Engine readiness: **NOT READY** for production implementation until canonical IDs, attempt contract, persistence/RLS, and fallback semantics are fixed.

