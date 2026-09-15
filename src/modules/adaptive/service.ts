import { supabase } from "@/integrations/supabase/client";
import { finalizeLearningAttempt, normalizeAttempt } from "./attempts";
import { detectConfusions, getActiveConfusions } from "./confusion";
import { logAdaptiveDecision, logAdaptiveError, logAdaptivePersistence } from "./debug";
import { discriminationCandidates, updateDiscriminationMasteries } from "./discrimination";
import { updateMastery } from "./mastery";
import { reconcileAdaptiveState } from "./reconciliation";
import { skillGraphFromCandidates } from "./prerequisites";
import { selectNextActivity } from "./selector";
import { adaptiveStorage, type AdaptiveOutboxEntry } from "./storage";
import type {
  AdaptiveCandidate,
  AdaptiveDecision,
  LearningAttempt,
  LearningAttemptDraft,
  LearningDomain,
  SelectionHistoryEntry,
  SelectionMode,
  SelectionSessionPolicy,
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
  return normalizeAttempt({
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
  } as LearningAttempt);
}

async function getStudentId(): Promise<string | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session?.user.id ?? null;
}

async function loadDomainRows(
  table: "learning_attempts" | "student_skill_mastery",
  studentId: string,
  domain: LearningDomain,
) {
  const pageSize = 500;
  const rows: unknown[] = [];
  for (let from = 0; ; from += pageSize) {
    const result = await supabase
      .from(table)
      .select("*")
      .eq("student_id", studentId)
      .eq("domain", domain)
      .order(table === "learning_attempts" ? "completed_at" : "skill_id", { ascending: true })
      .order(table === "learning_attempts" ? "id" : "skill_id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (result.error) throw result.error;
    const page = result.data ?? [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

class AdaptiveOwnershipError extends Error {}

async function persistEntry(
  authenticatedStudentId: string,
  entry: AdaptiveOutboxEntry,
): Promise<void> {
  const { attempt, mastery, relatedMasteries = [] } = entry;
  const hasMismatchedOwner =
    attempt.studentId !== authenticatedStudentId ||
    mastery.studentId !== authenticatedStudentId ||
    relatedMasteries.some((related) => related.studentId !== authenticatedStudentId);
  if (hasMismatchedOwner) {
    throw new AdaptiveOwnershipError("Adaptive outbox ownership does not match auth session");
  }
  const { error } = await supabase.rpc("record_learning_attempt_v1", {
    p_attempt_id: attempt.id,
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
  });
  if (error) throw error;
}

export type AdaptiveFlushStatus =
  "empty" | "persisted" | "failed" | "unauthenticated" | "ownership_mismatch";

export interface AdaptiveFlushResult {
  status: AdaptiveFlushStatus;
  attempted: number;
  persisted: number;
  pending: number;
}

const activeFlushes = new Map<string, Promise<AdaptiveFlushResult>>();

export async function flushAdaptiveOutbox(
  requestedStudentId?: string,
): Promise<AdaptiveFlushResult> {
  let authenticatedStudentId: string | null = null;
  try {
    authenticatedStudentId = await getStudentId();
  } catch (error) {
    logAdaptiveError("persistence", error);
    return { status: "failed", attempted: 0, persisted: 0, pending: 0 };
  }
  if (!authenticatedStudentId) {
    logAdaptivePersistence({
      event: "flush",
      studentId: null,
      status: "unauthenticated",
      pendingOutboxCount: 0,
    });
    return { status: "unauthenticated", attempted: 0, persisted: 0, pending: 0 };
  }
  if (requestedStudentId && requestedStudentId !== authenticatedStudentId) {
    const pending = adaptiveStorage.countOutbox(authenticatedStudentId);
    logAdaptivePersistence({
      event: "flush",
      studentId: authenticatedStudentId,
      status: "ownership_mismatch",
      pendingOutboxCount: pending,
    });
    return { status: "ownership_mismatch", attempted: 0, persisted: 0, pending };
  }

  const studentId = authenticatedStudentId;
  const active = activeFlushes.get(studentId);
  if (active) return active;
  const flush = (async () => {
    let attempted = 0;
    let persisted = 0;
    let status: AdaptiveFlushStatus = "empty";
    logAdaptivePersistence({
      event: "flush",
      studentId,
      status: "flushing",
      pendingOutboxCount: adaptiveStorage.countOutbox(studentId),
    });
    while (true) {
      const entry = adaptiveStorage.readOutbox(studentId)[0];
      if (!entry) break;
      attempted += 1;
      try {
        await persistEntry(studentId, entry);
        if (!adaptiveStorage.removeFromOutbox(studentId, entry.attempt.id)) {
          throw new Error("Persisted adaptive attempt could not be removed from local outbox");
        }
        persisted += 1;
        status = "persisted";
      } catch (error) {
        logAdaptiveError("persistence", error);
        status = error instanceof AdaptiveOwnershipError ? "ownership_mismatch" : "failed";
        break;
      }
    }
    const pending = adaptiveStorage.countOutbox(studentId);
    logAdaptivePersistence({
      event: "flush",
      studentId,
      status:
        status === "failed"
          ? "failed"
          : status === "ownership_mismatch"
            ? "ownership_mismatch"
            : status === "empty"
              ? "idle"
              : "persisted",
      pendingOutboxCount: pending,
      latestAttempt: adaptiveStorage.readHistory(studentId).at(-1) ?? null,
      masteries: adaptiveStorage.readMasteries(studentId),
    });
    return { status, attempted, persisted, pending };
  })().finally(() => activeFlushes.delete(studentId));
  activeFlushes.set(studentId, flush);
  return flush;
}

let reconnectHandlerInstalled = false;

function ensureReconnectHandler(): void {
  if (reconnectHandlerInstalled || typeof window === "undefined") return;
  window.addEventListener("online", () => {
    void flushAdaptiveOutbox();
  });
  reconnectHandlerInstalled = true;
}

export interface AdaptiveHydrationResult {
  status: "hydrated" | "local_only" | "unauthenticated";
  studentId: string | null;
  domain: LearningDomain;
  pendingOutboxCount: number;
}

export interface RecordAndSelectInput {
  attempt: LearningAttemptDraft;
  selectionMode: SelectionMode;
  candidates: AdaptiveCandidate[];
  prerequisites?: SkillPrerequisite[];
  progressionSkillId?: StudentSkillMastery["skillId"];
  currentActivityId?: string;
  sessionHistory?: SelectionHistoryEntry[];
  selectionPolicy?: Partial<SelectionSessionPolicy>;
}

export const adaptiveService = {
  async hydrate(domain: LearningDomain): Promise<AdaptiveHydrationResult> {
    ensureReconnectHandler();
    let studentId: string | null = null;
    try {
      studentId = await getStudentId();
      if (!studentId) {
        logAdaptivePersistence({
          event: "hydrate",
          studentId: null,
          domain,
          status: "unauthenticated",
          pendingOutboxCount: 0,
        });
        return { status: "unauthenticated", studentId: null, domain, pendingOutboxCount: 0 };
      }
      logAdaptivePersistence({
        event: "hydrate",
        studentId,
        domain,
        status: "hydrating",
        pendingOutboxCount: adaptiveStorage.countOutbox(studentId),
      });

      // Drain pending writes first. If the network is still unavailable the
      // entries remain in the outbox and are overlaid on the remote snapshot.
      await flushAdaptiveOutbox(studentId);
      const [masteryRows, historyRows] = await Promise.all([
        loadDomainRows("student_skill_mastery", studentId, domain),
        loadDomainRows("learning_attempts", studentId, domain),
      ]);
      const confirmed = await loadDomainRows("student_skill_mastery", studentId, domain);
      if (JSON.stringify(confirmed) !== JSON.stringify(masteryRows))
        throw new Error("Adaptive evidence changed during hydration; retain safe local state");
      // A logout/user switch may have cleared caches while these reads ran.
      if ((await getStudentId()) !== studentId) {
        return { status: "unauthenticated", studentId: null, domain, pendingOutboxCount: 0 };
      }
      const remoteMasteries = masteryRows.map((row) => rowToMastery(row as MasteryRow));
      const canonical = reconcileAdaptiveState({
        localMasteries: adaptiveStorage.readMasteries(studentId),
        remoteMasteries,
        localHistory: adaptiveStorage.readHistory(studentId),
        remoteHistory: historyRows.map((row) => rowToAttempt(row as AttemptRow)),
        pendingOutbox: adaptiveStorage.readOutbox(studentId),
      });
      adaptiveStorage.writeMasteries(studentId, canonical.masteries);
      adaptiveStorage.mergeHistory(studentId, canonical.history);
      logAdaptivePersistence({
        event: "hydrate",
        studentId,
        domain,
        status: "hydrated",
        pendingOutboxCount: canonical.pendingOutboxCount,
        latestAttempt: canonical.history.at(-1) ?? null,
        masteries: canonical.masteries,
      });
      return {
        status: "hydrated",
        studentId,
        domain,
        pendingOutboxCount: canonical.pendingOutboxCount,
      };
    } catch (error) {
      logAdaptiveError("persistence", error);
      const pendingOutboxCount = studentId ? adaptiveStorage.countOutbox(studentId) : 0;
      logAdaptivePersistence({
        event: "hydrate",
        studentId,
        domain,
        status: "local_only",
        pendingOutboxCount,
        latestAttempt: studentId ? (adaptiveStorage.readHistory(studentId).at(-1) ?? null) : null,
        masteries: studentId ? adaptiveStorage.readMasteries(studentId) : [],
        error,
      });
      return { status: "local_only", studentId, domain, pendingOutboxCount };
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

    let attempt: LearningAttempt;
    try {
      const draft = finalizeLearningAttempt(input.attempt, studentId);
      const candidates =
        draft.activityType === "reading_discrimination"
          ? [
              ...input.candidates,
              ...discriminationCandidates().filter(
                (candidate) =>
                  !input.candidates.some(
                    (existing) => existing.activityId === candidate.activityId,
                  ),
              ),
            ]
          : input.candidates;
      const graph = skillGraphFromCandidates(candidates, input.prerequisites);
      attempt = normalizeAttempt(draft, {
        graph,
        requireKnownActivity: Boolean(draft.metadata.activityId),
        asOf: new Date().toISOString(),
      });
    } catch (error) {
      logAdaptiveError("persistence", error);
      return null;
    }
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

    const masteryStored = masteryChanges
      .map((change) => adaptiveStorage.upsertMastery(studentId, change.current))
      .every(Boolean);
    const historyStored = adaptiveStorage.appendHistory(studentId, attempt);
    const queued = adaptiveStorage.enqueue(studentId, {
      attempt,
      mastery,
      relatedMasteries: masteryChanges
        .map((change) => change.current)
        .filter((entry) => entry.skillId !== mastery.skillId),
    });
    if (!masteryStored || !historyStored || !queued) {
      logAdaptiveError("persistence", new Error("Adaptive local storage is unavailable"));
    }
    void flushAdaptiveOutbox(studentId);

    let selection;
    try {
      selection = selectNextActivity({
        mode: input.selectionMode,
        currentSkillId: attempt.skillId,
        currentActivityId: input.currentActivityId,
        progressionSkillId: input.progressionSkillId,
        candidates: input.candidates,
        masteries: adaptiveStorage.readMasteries(studentId),
        recentHistory: adaptiveStorage.readHistory(studentId, attempt.domain),
        sessionHistory: input.sessionHistory,
        prerequisites: input.prerequisites,
        policy: input.selectionPolicy,
        asOf: new Date().toISOString(),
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
        getActiveConfusions(
          detectConfusions(adaptiveStorage.readHistory(studentId, attempt.domain)),
        )[0] ?? null,
      selection,
      persistence: "queued",
    };
    logAdaptivePersistence({
      event: "queue",
      studentId,
      domain: attempt.domain,
      status: queued ? "queued" : "failed",
      pendingOutboxCount: adaptiveStorage.countOutbox(studentId),
      latestAttempt: attempt,
      masteries: masteryChanges.map((change) => change.current),
      selectorReason: selection.reason,
    });
    logAdaptiveDecision(decision);
    return decision;
  },
};
