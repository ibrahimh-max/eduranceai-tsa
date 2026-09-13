# Spaced repetition and mastery staleness

The review module is a pure timing projection of Adaptive Engine evidence. It does not record scores, replace AE selection, or create a second Child Mastery Model. Ordinary Reading/Writing attempts still use the same RPC, canonical mastery rows, outbox and reconciliation. No database migration or production operation is required.

## Stored versus effective mastery

Stored mastery is the existing evidence-based score and is never edited by this module. Effective mastery subtracts a bounded inactivity adjustment only after review is due: six points per overdue interval, capped at 30 points and floored at zero. Retention confidence is bounded by stored confidence and qualified evidence, reduced by staleness and halved during relearning. These values are estimates for planning, not changes to historical scores. `asOf` is mandatory in the pure APIs; UTC instants are compared by epoch milliseconds. The application supplies its clock at the selection/restoration boundary.

## Evidence and timing

`deriveAdaptiveReviews` adapts existing evidence to the domain-independent `deriveSkillReview` policy. Qualified outcomes are independent, retry or assisted success and measured incorrect. Technical failure, unmeasured, fallback completion, full support, manual Reading measurements, and Writing attempts without measurement scores are excluded. Neither their timestamps nor counts affect review timing or retention confidence. Inactivity can still increase naturally as the clock advances; that is not a technical-failure penalty.

The existing history adapter supplies pre-attempt mastery and related-skill effects (including discrimination). Timing logic contains no letter IDs, Reading rules or Writing rules. An arbitrary future domain can provide the same `ReviewEvidence` shape; actual new domain persistence still needs its own activity registry and RPC support.

Evidence is deduplicated and ordered by timestamp instant then attempt ID. Conflicting duplicates fail safely; invalid/future evidence timestamps are ignored for scheduling. An independent success initializes a schedule; at least two qualified events and stored mastery of 30 are required for eligibility. An established strong skill can remain in relearning below that threshold. Missing last-success timestamps cannot be mistaken for recent evidence: scheduling depends on actual qualified success events.

Each event exposes its attempt ID, interval, next due date, whether it was spaced review, and an explanation. Success at or after the prior due date extends the interval. Massed success before the due date does not postpone it. Measured failure halves the interval; supported success also halves it. Two consecutive measured failures after previously strong evidence mark relearning; successful measured recovery clears that state. Strong means pre-attempt mastery reached 80 in the canonical history replay.

## States and priority

- `not_ready`: insufficient measured learning or no independent success.
- `fresh`: eligible, outside the due-soon window.
- `due_soon`: inside the final quarter of the interval.
- `due`: the due instant has arrived.
- `overdue`: at least one UTC day late.
- `relearning`: repeated failure after previously strong evidence, even before the shortened due date.

`getReviewState`, `getNextReviewAt`, `getEffectiveMastery`, and `getReviewPriority` accept a pure review input. `getDueSkills` ranks derived reviews with stable skill-ID ties. Priority is bounded: due 40, overdue 60, relearning 80, plus up to 10 for age, 10 for unresolved confusion, and 5 for declining evidence (two failures in the last six qualified attempts). Confusion remediation and existing current-skill/prerequisite safety rules remain ahead of review in AE. Existing loop-escape and technical-failure fallbacks remain available.

At least two measured activities separate scheduled reviews. When this limit is active, AE can choose an eligible unassessed candidate. Literacy sessions reserve a new-learning slot; the shared planner consumes the scheduler's due list. Existing activity support, measurement and UI are unchanged. A session may still focus on remediation when safety/prerequisites require it; the quota limits reviews, not necessary remediation.

## Configuration

All policy defaults live in `src/modules/review/config.ts`:

| Setting | Default |
| --- | --- |
| Scheduling threshold | 30 mastery, 2 qualified evidence items |
| Initial interval | 1 day for previously strong evidence, 0.5 day otherwise |
| Minimum / maximum interval | 0.25 / 60 days |
| High evidence confidence | 0.7; 10 quality-weighted evidence items for full confidence |
| Spaced success growth | 2x at high evidence confidence; otherwise 1.5x |
| Failure / supported success interval factor | 0.5 |
| Due soon / overdue | final 25% of interval / 1 day late |
| Relearning | 2 consecutive failures after pre-attempt mastery >=80 |
| Trend window | last 6 qualified attempts |
| Decay | 6 points per overdue interval, maximum 30 |
| Relearning confidence factor | 0.5 |
| Recently strengthened | spaced success within 7 days, cleared by subsequent failure/support |
| Review spacing quota | 2 measured activities between scheduled reviews |

Growth confidence is reconstructed from evidence available at each historical event (independent/failure weight 1, supported weight 0.5), so future confidence changes cannot rewrite prior intervals. Current stored confidence caps the exposed retention estimate.

## CMM and persistence

CMM exposes `reviews` plus `dueReviews`, `overdueReviews`, `retentionRisk`, `recentlyStrengthened` and `relearning` signals. Its existing `staleSkills` is the legacy evidence-recency signal (60 days); this is descriptive recency, not an alternative due-date calculation. It no longer feeds the literacy review queue. All timing comes from the review module. Canonical skill/concept/domain mastery views remain evidence-based.

No interval table or review-event table is needed. AE hydration now pages through all domain attempts and mastery rows, checks mastery did not change during the read, and rechecks authenticated identity before publishing state. Canonical attempt cache/merge no longer truncates to 120, because that would lose old review intervals after refresh or logout. Pending evidence uses the existing outbox, with duplicate IDs merged once. Login reconstructs scheduling from durable evidence after hydration; no defaults are written when hydration fails.

## Limits and validation

This is an explainable initial policy, not a clinically validated forgetting curve. The browser clock drives the planning projection. Very long histories increase loading, replay and local-storage costs; storage/network failures retain existing safe fallback behavior. A future performance change should preserve complete replay semantics or introduce a reviewed server snapshot, not silently truncate history. Derived review recognition treats any qualified activity completed after its due date as review, without needing a special event type. Browser/live retention UX verification remains separate from deterministic local tests.

Tests cover UTC boundaries, sparse evidence, success/failure/assistance, relearning, bounded decay, conflicting duplicates, future timestamps, ownership, neutral failures, CMM signals, Reading/Writing and generic domains, selector ordering, new-learning reservation, and full-history rehydration after cache clearing.

Branch prerequisite: the current branch omitted the additional Chapter 2/3 files from local commit `4cc05f6`. Those exact missing sources and SQL artifacts were restored into the working tree before this implementation. SQL was restored only as repository content; nothing was applied to production.
