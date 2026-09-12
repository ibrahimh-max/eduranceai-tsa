# Chapter 3: Reading and Writing Learning Systems

Chapter 3 extends the existing Reading and Writing screens. It does not add a second adaptive engine or mastery store.

## Shared architecture

- `useLiteracyLesson` waits for the authenticated Adaptive Engine hydration path, then derives the Child Mastery Model from the hydrated `learning_attempts` and `student_skill_mastery` evidence.
- The model contributes review signals; Adaptive Engine V1 remains responsible for choosing the next activity.
- A session planner creates a stable three-to-seven activity session containing new, reinforcement, remediation, and review work as evidence requires.
- Completion tracking remains a child-facing progress affordance. Only measured evidence changes mastery; technical failures and unmeasured completion remain neutral.
- Reading and Writing share the session, hydration, selection, persistence, and mastery logic. Their differences live in content registries and activity metadata.

## Reading progression

The data registry now represents:

1. uppercase/lowercase symbol and number recognition;
2. letter sounds;
3. existing `b/d`, `b/p`, and `m/n` discrimination remediation;
4. simple CVC blending;
5. simple word recognition; and
6. very short sentence reading.

Each item declares a canonical skill, activity type, learning level, prompt, difficulty, and soft prerequisites. Authored prerequisites form the sound → blend → word → sentence chain. Discrimination remains driven by the existing confusion detector and is not inserted as ordinary new work.

## Writing progression

Each existing uppercase letter and number path is reused at four support levels:

1. trace;
2. faded guide;
3. start-point/direction guided formation; and
4. independent formation with the reference still visible.

`CAT`, `DOG`, and `SUN` provide a realistic first word-copying step using the existing vector-path canvas. Support level is activity metadata, while all variants of the same letter or number share one canonical mastery skill. After a supported final struggle, the next activity temporarily steps back one support level when one exists; the child is never locked.

## Persistence migration

The production RPC currently enforces the original activity/skill allow-list. The prepared migration `supabase/production/202609120002_chapter3_literacy_systems.sql` extends that hardened RPC in place. It preserves its OID, ownership model, grants, RLS, idempotency, concurrency lock, event replay, and server-derived mastery logic. It adds strict activity-to-skill and metadata validation for Chapter 3. It also widens the existing completion-table checks so the new Reading stages and Writing word-copy activity can restore cross-device completion.

The reviewed rollback is `supabase/production/202609120002_chapter3_literacy_systems_rollback.sql`. It disables new Chapter 3 submissions and restores the previous completion constraints without deleting attempts or mastery. Its compatibility RPC retains Chapter 3 replay knowledge so later legacy attempts cannot recalculate existing mastery differently. It deliberately aborts if new completion kinds already exist, because silently deleting or coercing a child's progress is not a safe rollback. Neither file has been applied to production.

## Known V1 boundaries

- Reading response measurement continues to use the existing speech/transcript flow; multiple-choice symbol/sound/word activity types are registered for data-driven expansion but do not add a new screen in this chapter.
- Word writing is guided copying on the existing stroke canvas. There is no OCR or freehand handwriting recognition.
- Review is lightweight and signal-based, not a full spaced-repetition scheduler.
