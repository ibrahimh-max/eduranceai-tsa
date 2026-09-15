import { supabase } from "../../integrations/supabase/client";
import type { LearningAttempt, StudentSkillMastery } from "../adaptive/types";
import { getChildMasteryModel } from "./model";
import { getLearningHistory, type LearningHistoryEntry } from "./learningHistory";
import { DEFAULT_MASTERY_REGISTRY } from "./registry";
import type { ChildMasteryModel, MasteryRegistry } from "./types";

interface MasteryRow {
  student_id: string;
  skill_id: StudentSkillMastery["skillId"];
  domain: StudentSkillMastery["domain"];
  mastery_score: number;
  attempt_count: number;
  successful_attempt_count: number;
  evidence_count: number;
  confidence: number;
  last_attempt_at: string | null;
  last_success_at: string | null;
  updated_at: string;
}
interface AttemptRow {
  id: string;
  student_id: string;
  skill_id: LearningAttempt["skillId"];
  domain: LearningAttempt["domain"];
  activity_type: LearningAttempt["activityType"];
  started_at: string;
  completed_at: string;
  response_time_ms: number | null;
  success: boolean | null;
  attempt_number: number;
  assistance_level: LearningAttempt["assistanceLevel"];
  outcome: LearningAttempt["outcome"];
  metadata_json: LearningAttempt["metadata"];
  created_at: string;
}

const masteryFromRow = (row: MasteryRow): StudentSkillMastery => ({
  studentId: row.student_id,
  skillId: row.skill_id,
  domain: row.domain,
  masteryScore: Number(row.mastery_score),
  attemptCount: row.attempt_count,
  successfulAttemptCount: row.successful_attempt_count,
  evidenceCount: row.evidence_count,
  confidence: Number(row.confidence),
  lastAttemptAt: row.last_attempt_at,
  lastSuccessAt: row.last_success_at,
  updatedAt: row.updated_at,
});
const attemptFromRow = (row: AttemptRow): LearningAttempt =>
  ({
    id: row.id,
    studentId: row.student_id,
    skillId: row.skill_id,
    domain: row.domain,
    activityType: row.activity_type,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    responseTimeMs: row.response_time_ms,
    success: row.success,
    attemptNumber: row.attempt_number,
    assistanceLevel: row.assistance_level,
    outcome: row.outcome,
    metadata: row.metadata_json,
    createdAt: row.created_at,
  }) as LearningAttempt;

interface CanonicalEvidence {
  studentId: string;
  masteries: StudentSkillMastery[];
  attempts: LearningAttempt[];
}

/** Single owner-scoped read of the durable evidence both projections need.
 *  Kept private so there is exactly one hydration path and one set of
 *  consistency checks behind every canonical read below. */
async function hydrateCanonicalEvidence(): Promise<CanonicalEvidence> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  const studentId = userData.user?.id;
  if (!studentId) throw new Error("Child mastery requires an authenticated user");
  const pageSize = 500;
  const loadMasteries = async () => {
    const rows: MasteryRow[] = [];
    for (let from = 0; ; from += pageSize) {
      const result = await supabase
        .from("student_skill_mastery")
        .select("*")
        .eq("student_id", studentId)
        .order("skill_id")
        .range(from, from + pageSize - 1);
      if (result.error) throw result.error;
      const page = (result.data ?? []) as MasteryRow[];
      rows.push(...page);
      if (page.length < pageSize) return rows;
    }
  };
  const loadAttempts = async () => {
    const rows: AttemptRow[] = [];
    for (let from = 0; ; from += pageSize) {
      const result = await supabase
        .from("learning_attempts")
        .select("*")
        .eq("student_id", studentId)
        .order("completed_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, from + pageSize - 1);
      if (result.error) throw result.error;
      const page = (result.data ?? []) as AttemptRow[];
      rows.push(...page);
      if (page.length < pageSize) return rows;
    }
  };
  const [masteryRows, attemptRows] = await Promise.all([loadMasteries(), loadAttempts()]);
  // Separate REST reads are not a transaction snapshot. Never return a profile
  // assembled across a concurrent RPC commit; callers can retry this read.
  const confirmedMasteries = await loadMasteries();
  if (JSON.stringify(masteryRows) !== JSON.stringify(confirmedMasteries)) {
    throw new Error("Mastery changed during profile loading; retry the read");
  }
  // Auth may have changed while durable evidence was loading.
  const { data: current, error: currentError } = await supabase.auth.getUser();
  if (currentError) throw currentError;
  if (current.user?.id !== studentId)
    throw new Error("Auth user changed during child mastery hydration");
  return {
    studentId,
    masteries: masteryRows.map(masteryFromRow),
    attempts: attemptRows.map(attemptFromRow),
  };
}

export async function loadChildMasteryModel(options?: {
  registry?: MasteryRegistry;
  asOf?: string;
}): Promise<ChildMasteryModel> {
  const evidence = await hydrateCanonicalEvidence();
  return getChildMasteryModel({
    ...evidence,
    registry: options?.registry ?? DEFAULT_MASTERY_REGISTRY,
    asOf: options?.asOf ?? new Date().toISOString(),
  });
}

/** The Child Mastery Model and the Student Learning History for one owner,
 *  derived from a single consistent read. Consumers that need both (the
 *  parent dashboard) must use this rather than calling the two loaders in
 *  sequence, which would straddle two snapshots.
 *
 *  Also returns the raw `attempts` this same read already fetched — the
 *  Personalized Learning Roadmap needs them to call the Adaptive Content
 *  Selection System's own `rankCandidates`/`selectNextContent` (which take
 *  `recentHistory: LearningAttempt[]`) without a second Supabase round trip
 *  or a second consistency check. This is the same evidence tuple
 *  `loadChildMasteryModel` already uses internally; only its exposure is
 *  new, not the read itself. */
export async function loadChildLearningSnapshot(options?: {
  registry?: MasteryRegistry;
  asOf?: string;
}): Promise<{
  model: ChildMasteryModel;
  history: LearningHistoryEntry[];
  attempts: LearningAttempt[];
}> {
  const evidence = await hydrateCanonicalEvidence();
  const asOf = options?.asOf ?? new Date().toISOString();
  return {
    model: getChildMasteryModel({
      ...evidence,
      registry: options?.registry ?? DEFAULT_MASTERY_REGISTRY,
      asOf,
    }),
    history: getLearningHistory({
      studentId: evidence.studentId,
      attempts: evidence.attempts,
    }),
    attempts: evidence.attempts,
  };
}
