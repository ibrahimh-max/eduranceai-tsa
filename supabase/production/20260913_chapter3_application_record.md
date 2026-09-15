# Chapter 3 production application — 2026-09-13

Project: `puxscqufuccztrwmibsk`. Branch: `feature/adaptive-engine-v1`.

Only `202609120002_chapter3_literacy_systems.sql` was applied through `supabase db query --linked --file`. No historical migration, rollback, deployment, merge, or push was performed.

Forward SHA256: `782DE825DC3CB061E51CA0B74967C589732AC64808C78DB83E72A35932851C22`.
Rollback SHA256: `B04150148DA6C7424E150F0A2D609BEA618D5B382295F67ECF4B9CA9BD3C65E9`.
Both files retained these hashes throughout this application.

Fresh ignored backup: `supabase/backups/pre-chapter3-2026-09-13/`.
Artifacts: schema.sql (88173 bytes), data.sql (88226 bytes), roles.sql (358 bytes).
Schema includes application tables/functions/policies; data includes all four affected tables and auth records. Managed auth/storage schema definitions and storage object bytes are not a full project disaster-recovery image. Previous Adaptive backup remains intact.

Production RPC OID remains 41809. Marker changed from `edurance-adaptive-atomic-v1-20260912` to `edurance-adaptive-chapter3-20260912`; source MD5 is `929025e21d02a0e0b4e7983b4d9455af`. SECURITY DEFINER, fixed search path, and execute ACL remain intact.

All four affected tables had identical counts and full-row aggregate fingerprints before application and after rollback-safe smoke testing:

| Table | Rows | MD5 aggregate |
| --- | ---: | --- |
| learning_attempts | 62 | 44710c3a5d4a9134e0253c7ccd04c544 |
| student_skill_mastery | 40 | be1a3aea291802d5db0ed627be130dc3 |
| reading_item_progress | 73 | 18ac024450b6d0e00917383a03531aec |
| writing_item_progress | 23 | 62d8ce3f8081e1e3bdd8a8270afd213d |

RLS remains enabled; policy counts remain 1, 1, 4, 4 respectively. All constraints are validated.

Production smoke used the previously authorized founder account with SET LOCAL ROLE authenticated and transaction-local JWT subject. The entire smoke transaction ended in ROLLBACK, retaining no test evidence. It verified Chapter 3 Reading/Writing RPC writes, mastery, metadata, duplicate no-op/mastery neutrality, all six Reading and three Writing progress kinds, spoofed progress rejection, direct mastery-write denial, cross-user read isolation, and unauthenticated RPC rejection. This tests the database authorization contract, not a browser login/JWT exchange.

Validation: TypeScript PASS; 141/141 tests PASS (including 7 Chapter 3 migration tests); production build PASS. Existing nonfatal build warnings remain.

Manual browser verification remains required using the Chapter 3 application against this database: sign in, verify restored Reading/Writing activity, complete each, confirm progression/support behavior, hard refresh, then logout/login and verify restoration without resetting to the first item. The public production site will not gain Chapter 3 UI until a separately authorized application deployment.
