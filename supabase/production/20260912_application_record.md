# Production migration execution record

- Date: 2026-09-12
- Project: `puxscqufuccztrwmibsk`
- Branch: `feature/adaptive-engine-v1`
- Explicit user authorization: apply only the atomic forward artifact.
- Executed: `supabase db query --linked --file supabase/production/202609120001_adaptive_engine_atomic.sql --output json`
- Result: exit 0; a separate catalog query confirmed committed objects.
- Forward SHA-256: `58B58726D641AD6CDE2428306C35F396643D326F5E90F01E694A1AD947051318`
- Live normalized RPC source MD5: `3b6b762a935e3ab22570ead2f6cddef3` (matches reviewed rollback fingerprint).
- Verified: both tables, six indexes, two authenticated SELECT-own policies, RLS enabled, postgres ownership, only the final 12-argument SECURITY DEFINER RPC with fixed search path.
- Effective privileges: authenticated SELECT only on tables and EXECUTE on RPC; anon neither. Neither client role has INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER privileges. Trusted service_role privileges remain as expected.
- Immediately after application: zero attempts and zero mastery rows.
- All three pre-migration backup files remained present and non-empty; no backups committed or deleted.
- Historical two-step migrations were not executed. No application deployment, merge, commit or push performed.
- User subsequently identified and authorized an internal/founder account. `internal_smoke_20260912.sql` ran under SET LOCAL ROLE authenticated with that account's ownership claim, not a browser JWT. All assertions passed and the transaction committed four tagged Reading evidence rows: independent success, technical_failure, fallback_completed, and unmeasured. Duplicate submission returned false without changing score/count. An attempted direct UPDATE was denied. This verifies database-role behavior, not browser authentication.
- A separate read-only authenticated-role session recovered four attempts, one successful attempt, and mastery 45.71 for the tested skill. Real browser refresh restoration remains NOT TESTED: browser tooling exposed no tabs.
- No critical catalog/integrity discrepancy found; rollback not indicated. The rollback remains empty-installation-only and was not executed.

This execution record supersedes older NOT APPLIED statements in preparation documents. Database schema installation and the controlled SQL-role smoke test succeeded. End-to-end production readiness remains conditional on browser-session/refresh verification. With smoke evidence present, the empty-only rollback now deliberately refuses execution; preserve evidence and review recovery before any rollback.
