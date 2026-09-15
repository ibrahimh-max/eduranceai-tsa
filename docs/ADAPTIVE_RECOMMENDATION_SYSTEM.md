# Adaptive Recommendation System — gap analysis (closed, no new system built)

`EDURANCE_PREBUILD_AUDIT.md` lists "Adaptive Recommendation System" (#25) as
"NOT BUILT," alongside "Notification & Reminder System" (#26) and
"Personalized Learning Roadmap" (#23), written before any of Adaptive
Content Selection's non-sequential modes, the Roadmap, or Notifications
existed as real consumers. This investigation asks the question the audit
line never resolved: is "Adaptive Recommendation System" a distinct fourth
thing, or is it already satisfied by systems built for other reasons?

## Finding: no gap exists. This checklist item is already fully satisfied.

A recommendation system needs three things: a ranking engine, a surface that
shows the recommendation to someone, and a way to proactively resurface it
without being asked. All three already exist, built for other features:

| Need | Already satisfied by |
|---|---|
| Ranking engine — decide what to do next, with reasons | `modules/adaptive/selector.ts` (`rankCandidates`/`selectNextContent`) — six modes, priority scoring, contributing signals, human-readable explanation. This **is** the adaptive recommendation engine. |
| Cross-domain surface — merge and explain recommendations for a person to read | `modules/learningRoadmap/nextSteps.ts` (Feature 1) — calls the ranking engine once per domain (reading, writing — the only modes it can score), merges by `priorityScore`, translates `SelectionReason` to plain language, and adds prerequisite-chain and confusion context. |
| Proactive resurfacing — "here's something to look at" without visiting a screen | `modules/notifications/derive.ts` (Feature 2) — `practice_due` reuses `model.signals.dueReviews/overdueReviews/relearning` (Spaced Repetition's own due-ness) as exactly the "haven't practised X in a while" nudge the brief describes; it does not duplicate that logic. |

A concrete, previously-undocumented fact from this investigation: `docs/ADAPTIVE_CONTENT_SELECTION.md` already states that Reading and Writing call the selector in `SEQUENTIAL` mode only ("adaptive restoration must be explicitly requested"). Grepping the whole `src/` tree confirms this — outside of tests, the only production code that ever invokes a non-`SEQUENTIAL` mode is `modules/learningRoadmap/nextSteps.ts` (`MIXED`) and the opt-in `progression: "adaptive"` branch of `modules/adaptive/restoration.ts`, which no live route currently selects. In other words: the "adaptive recommendation" capability was built and tested as part of Content Selection, sat unused by any real screen, and Feature 1's Roadmap is what actually turned it on for users. There was never a missing fourth system — there was an already-built engine waiting for the surface (Roadmap) and the nudge (Notifications) that this same round of work supplied.

## What was considered and rejected as scope for a separate system

- **A domain-balance recommendation** ("spend more time on Reading, it's behind Writing") — not requested anywhere in the product brief; would require inventing a new cross-domain weighting formula, which is exactly the kind of new scoring logic this investigation was told not to add.
- **A longer-horizon (multi-day/weekly) recommendation** — this is Feature 4's job (Learning Analytics & Insight System's trend view), not a fourth adaptive system. Building it here would duplicate that work.
- **Re-deriving "hasn't practised in a while" independently** — this is Spaced Repetition's due/overdue state, already surfaced verbatim by Notifications' `practice_due`. The brief explicitly names this as the shape of a *non*-gap, and investigation confirms it: `ChildMasteryModel.signals.dueReviews/overdueReviews` already exist and are already consumed.

## Conclusion

No code was written for Feature 3. Building a distinct "Adaptive Recommendation System" module would duplicate `modules/adaptive/selector.ts`, `modules/learningRoadmap/nextSteps.ts`, and `modules/notifications/derive.ts` without adding any capability those three don't already provide together. This document is the formal closure of audit item #25: satisfied by existing work, no further build needed.
