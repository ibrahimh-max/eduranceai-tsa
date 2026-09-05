import { supabase } from "@/integrations/supabase/client";
import { finalizeLearningAttempt } from "./attempts";
import { detectConfusions } from "./confusion";
import { logAdaptiveDecision, logAdaptiveError } from "./debug";
import { updateDiscriminationMasteries } from "./discrimination";
import { updateMastery } from "./mastery";
import { mergeMasteries } from "./reconciliation";
import { selectNextActivity } from "./selector";
import { adaptiveStorage, type AdaptiveOutboxEntry } from "./storage";
import type {
  AdaptiveCandidate,
  AdaptiveDecision,
  LearningAttempt,
  LearningAttemptDraft,
  LearningDomain,
  SkillPrerequisite,
  StudentSkillMastery,
} from "./types";

interface MasteryRow {
  student_id: string;
  skill_id: StudentSkillMastery["skillId"];
  domain: LearningDomain;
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
  domain: LearningDomain;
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

function rowToMastery(row: MasteryRow): StudentSkillMastery {
  return {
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
  };
}

function rowToAttempt(row: AttemptRow): LearningAttempt {
  return {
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
  } as LearningAttempt;
}

async function getStudentId(): Promise<string | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session?.user.id ?? null;
}

async function persistEntry(entry: AdaptiveOutboxEntry): Promise<void> {
  const { attempt, mastery, relatedMasteries = [] } = entry;
  const { error } = await supabase.rpc("record_learning_attempt_v1", {
    p_attempt_id: attempt.id,
    p_student_id: attempt.studentId,
    p_skill_id: attempt.skillId,
    p_domain: attempt.domain,
    p_activity_type: attempt.activityType,
    p_started_at: attempt.startedAt,
    p_completed_at: attempt.completedAt,
    p_response_time_ms: attempt.responseTimeMs,
    p_success: attempt.success,
    p_attempt_number: attempt.attemptNumber,
    p_assistance_level: attempt.assistanceLevel,
    p_outcome: attempt.outcome,
    p_metadata_json: attempt.metadata,
    p_mastery_score: mastery.masteryScore,
    p_attempt_count: mastery.attemptCount,
    p_successful_attempt_count: mastery.successfulAttemptCount,
    p_evidence_count: mastery.evidenceCount,
    p_confidence: mastery.confidence,
    p_last_attempt_at: mastery.lastAttemptAt,
    p_last_success_at: mastery.lastSuccessAt,
    p_mastery_updated_at: mastery.updatedAt,
    p_related_masteries: relatedMasteries.map((related) => ({
      skill_id: related.skillId,
      domain: related.domain,
      mastery_score: related.masteryScore,
      attempt_count: related.attemptCount,
      successful_attempt_count: related.successfulAttemptCount,
      evidence_count: related.evidenceCount,
      confidence: related.confidence,
      last_attempt_at: related.lastAttemptAt,
      last_success_at: related.lastSuccessAt,
      updated_at: related.updatedAt,
    })),
  });
  if (error) throw error;
}

const activeFlushes = new Map<string, Promise<void>>();

export function flushAdaptiveOutbox(studentId: string): Promise<void> {
  const active = activeFlushes.get(studentId);
  if (active) return active;
  const flush = (async () => {
    while (true) {
      const entry = adaptiveStorage.readOutbox(studentId)[0];
      if (!entry) break;
      try {
        await persistEntry(entry);
        adaptiveStorage.removeFromOutbox(studentId, entry.attempt.id);
      } catch (error) {
        logAdaptiveError("persistence", error);
        break;
      }
    }
  })().finally(() => activeFlushes.delete(studentId));
  activeFlushes.set(studentId, flush);
  return flush;
}

export interface RecordAndSelectInput {
  attempt: LearningAttemptDraft;
  candidates: AdaptiveCandidate[];
  prerequisites?: SkillPrerequisite[];
  progressionSkillId?: StudentSkillMastery["skillId"];
}

export const adaptiveService = {
  async hydrate(domain: LearningDomain): Promise<void> {
    let studentId: string | null = null;
    try {
      studentId = await getStudentId();
      if (!studentId) return;
      void flushAdaptiveOutbox(studentId);
      const [masteryResult, historyResult] = await Promise.all([
        supabase
          .from("student_skill_mastery")
          .select("*")
          .eq("student_id", studentId)
          .eq("domain", domain),
        supabase
          .from("learning_attempts")
          .select("*")
          .eq("student_id", studentId)
          .eq("domain", domain)
          .order("completed_at", { ascending: false })
          .limit(120),
      ]);
      if (masteryResult.error) throw masteryResult.error;
      if (historyResult.error) throw historyResult.error;
      const remoteMasteries = (masteryResult.data ?? []).map((row) =>
        rowToMastery(row as MasteryRow),
      );
      adaptiveStorage.writeMasteries(
        studentId,
        mergeMasteries(adaptiveStorage.readMasteries(studentId), remoteMasteries),
      );
      adaptiveStorage.mergeHistory(
        studentId,
        (historyResult.data ?? []).map((row) => rowToAttempt(row as AttemptRow)),
      );
    } catch (error) {
      logAdaptiveError("persistence", error);
    }
  },

  async recordAndSelect(input: RecordAndSelectInput): Promise<AdaptiveDecision | null> {
    let studentId: string | null = null;
    try {
      studentId = await getStudentId();
      if (!studentId) return null;
    } catch (error) {
      logAdaptiveError("persistence", error);
      return null;
    }

    const attempt = finalizeLearningAttempt(input.attempt, studentId);
    const masteries = adaptiveStorage.readMasteries(studentId);
    const previousMastery = masteries.find((entry) => entry.skillId === attempt.skillId) ?? null;
    let mastery: StudentSkillMastery;
    let masteryChanges: AdaptiveDecision["masteryChanges"];
    try {
      if (attempt.domain === "reading" && attempt.activityType === "reading_discrimination") {
        const updated = updateDiscriminationMasteries(masteries, attempt);
        mastery = updated.find((entry) => entry.skillId === attempt.skillId) ?? updated[0];
        masteryChanges = updated.map((current) => ({
          previous: masteries.find((entry) => entry.skillId === current.skillId) ?? null,
          current,
        }));
      } else {
        mastery = updateMastery(previousMastery, attempt);
        masteryChanges = [{ previous: previousMastery, current: mastery }];
      }
    } catch (error) {
      logAdaptiveError("mastery", error);
      return null;
    }

    for (const change of masteryChanges) adaptiveStorage.upsertMastery(studentId, change.current);
    adaptiveStorage.appendHistory(studentId, attempt);
    adaptiveStorage.enqueue(studentId, {
      attempt,
      mastery,
      relatedMasteries: masteryChanges
        .map((change) => change.current)
        .filter((entry) => entry.skillId !== mastery.skillId),
    });
    void flushAdaptiveOutbox(studentId);

    let selection;
    try {
      selection = selectNextActivity({
        currentSkillId: attempt.skillId,
        progressionSkillId: input.progressionSkillId,
        candidates: input.candidates,
        masteries: adaptiveStorage.readMasteries(studentId),
        recentHistory: adaptiveStorage.readHistory(studentId, attempt.domain),
        prerequisites: input.prerequisites,
      });
    } catch (error) {
      logAdaptiveError("selector", error);
      return null;
    }

    const decision: AdaptiveDecision = {
      attempt,
      previousMastery,
      mastery,
      masteryChanges,
      confusion:
        detectConfusions(adaptiveStorage.readHistory(studentId, attempt.domain)).find(
          (signal) => !signal.resolved,
        ) ?? null,
      selection,
      persistence: "queued",
    };
    logAdaptiveDecision(decision);
    return decision;
  },
};
