# Math Learner Scene

## Runtime architecture

The `/math` route uses the shared full-screen `LearnerScene` with the `math-lab` scene identity,
`MinimalHUD`, `EduCharacter`, `FeedbackLayer`, and `RewardEffects`. Math-specific presentation is
contained in `MathLearnerScene`, `MathLearningObject`, `TapChoices`, and `presentation.ts`.

Presentation phases are `intro`, `instruction`, `question`, `listening`, `responding`,
`evaluating`, `success`, `retry`, `help`, `recovery`, `milestone`, and `complete`. They only control
the visible scene and semantic Edu pose. Attempt creation, matching, adaptive selection, confusion
evidence, mastery evidence, persistence, and progression remain owned by the existing Math route
and adaptive modules.

## Supported today

- Number recognition for 0–20 using the existing spoken-response flow.
- Spoken counting for quantities 1–10.
- Tap-to-select counting for quantities 1–10.
- Existing visual 6/9 and spoken 7/17 confusion evidence.
- Existing two-attempt retry and reveal behavior.
- Existing shared prerecorded number audio, including 13–20.

The counting objects are visual only. Individual-object tapping is not part of the current scoring
model and is intentionally not simulated by the presentation layer.

## Future / not implemented

Number formation, comparison, addition, subtraction, and individually tapped counting are not
implemented learning activities. The scene can host those interactions later, but this migration
does not invent their scoring or mastery behavior.

## Edu and audio

Math uses the existing teacher controller through `MathTeacherEventMapper`. It sends lesson start,
one first activity-type transition, genuine error/help, meaningful success/streak/recovery,
ten-item milestone, technical retry, and lesson completion events. Routine success still uses the
controller's existing throttle and recent-history rules.

Teacher dialogue, number pronunciation, and replay all share the existing voice audio channel.
Starting input, replaying a number, changing items, skipping, or leaving cancels obsolete speech.
On repeated help, teacher dialogue finishes before the number pronunciation begins. No spoken
content is hard-coded in Math components and no audio is generated at runtime.
