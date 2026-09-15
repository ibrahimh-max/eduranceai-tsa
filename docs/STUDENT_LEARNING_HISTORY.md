# Student Learning History

`getLearningHistory`, `getRecentLearningHistory`, and `filterLearningHistory` are exported from the existing mastery module. They build a chronological read projection from canonical attempts; no table, writes, subscriptions, or new event service exist.

Pass the authenticated student ID and the complete history returned by existing hydration/reconciliation. Ownership is filtered before deduplication; this pure function is not an authorization boundary for fetching arbitrary users. Existing authenticated repositories and RLS remain responsible for access. Pending outbox records are included through existing reconciliation, not another retry system.

Each attempt produces exactly one entry, identified by its attempt ID, with canonical classification, category, academic result, review result, diagnostic flag, mastery changes, and confusion transitions. Technical and unmeasured outcomes have neutral academic results. Review outcomes describe observed review attempts; due dates remain owned by the existing scheduler.

Mastery changes reuse `getMasteryHistory` and describe replayed evidence, not a second stored mastery balance. Confusion transitions reuse `detectConfusions` on successive history prefixes, preserving emergence, improvement, resolution and recurrence without duplicating its rules. This prefix replay costs quadratic work for long histories; callers should build once per hydrated history version and use `filterLearningHistory` for display changes. Full canonical attempts retain the evidence even when recent views omit older entries.

Ordering uses completion time then attempt ID, independently of synchronization time. Exact replay duplicates collapse; conflicting duplicates and malformed owned evidence fail closed with an explicit error. Callers should retain their last valid view and reload rather than present fabricated academic results. Legacy attempts with valid measurements and omitted categories remain readable.

Filters use inclusive completion-time bounds, domain, and primary/related skill. They run after derivation so older evidence still contributes correctly. Recent queries return the latest N entries in chronological order. An empty history is valid. No UI progression, database migration, or production change is needed.
