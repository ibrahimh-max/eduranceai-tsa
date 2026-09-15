import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createReadingAttempt, createWritingAttempt, finalizeLearningAttempt } from "./attempts";
import { updateMastery } from "./mastery";
import { reconcileAdaptiveState } from "./reconciliation";
import { restoreAdaptiveLesson } from "./restoration";
import { adaptiveService, flushAdaptiveOutbox } from "./service";
import { readingCandidates, writingCandidates } from "./skills";
import { adaptiveStorage, type AdaptiveOutboxEntry } from "./storage";
import type { LearningAttempt, StudentSkillMastery } from "./types";
import { getReadingItems } from "../reading";
import { getWritingItems } from "../writing";
import { deriveAdaptiveReviews } from "../review/adaptive";

const supabaseMock = vi.hoisted(() => ({
  getSession: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getSession: supabaseMock.getSession },
    rpc: supabaseMock.rpc,
    from: supabaseMock.from,
  },
}));

class MemoryStorage implements Storage {
  private values = new Map<string, string>();

  get length(): number {
    return this.values.size;
  }

  clear(): void {
    this.values.clear();
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

const studentA = "00000000-0000-4000-8000-000000000001";
const studentB = "00000000-0000-4000-8000-000000000002";
const attemptId = "10000000-0000-4000-8000-000000000001";
const localStorage = new MemoryStorage();

function attempt(
  studentId = studentA,
  id = attemptId,
  completedAt = "2026-09-10T10:00:04.000Z",
): LearningAttempt {
  const startedAt = new Date(Date.parse(completedAt) - 4_000).toISOString();
  return finalizeLearningAttempt(
    createReadingAttempt({
      skillId: "reading.letter.uppercase.A",
      expectedText: "A",
      transcript: "A",
      matchType: "match",
      attemptNumber: 1,
      startedAt,
      completedAt,
      responseTimeMs: 4_000,
    }),
    studentId,
    id,
  );
}

function writingAttempt(): LearningAttempt {
  return finalizeLearningAttempt(
    createWritingAttempt({
      skillId: "writing.letter.uppercase.A",
      passed: true,
      attemptNumber: 1,
      startedAt: "2026-09-10T11:00:00.000Z",
      completedAt: "2026-09-10T11:00:05.000Z",
      responseTimeMs: 5_000,
      containmentScore: 94,
      coverageScore: 91,
      strokeCount: 3,
      usedDemonstration: false,
      activityType: "writing_trace",
      activityId: "letter-a",
      supportLevel: "trace",
    }),
    studentA,
    "20000000-0000-4000-8000-000000000001",
  );
}

function mastery(
  studentId: string,
  score: number,
  updatedAt: string,
  evidenceCount = 1,
): StudentSkillMastery {
  return {
    studentId,
    skillId: "reading.letter.uppercase.A",
    domain: "reading",
    masteryScore: score,
    attemptCount: evidenceCount,
    successfulAttemptCount: evidenceCount,
    evidenceCount,
    confidence: Math.min(1, evidenceCount / 10),
    lastAttemptAt: updatedAt,
    lastSuccessAt: updatedAt,
    updatedAt,
  };
}

function entry(owner = studentA): AdaptiveOutboxEntry {
  const learningAttempt = attempt(owner);
  return {
    attempt: learningAttempt,
    mastery: updateMastery(null, learningAttempt),
  };
}

function remoteMasteryRow(value: StudentSkillMastery) {
  return {
    student_id: value.studentId,
    skill_id: value.skillId,
    domain: value.domain,
    mastery_score: value.masteryScore,
    attempt_count: value.attemptCount,
    successful_attempt_count: value.successfulAttemptCount,
    evidence_count: value.evidenceCount,
    confidence: value.confidence,
    last_attempt_at: value.lastAttemptAt,
    last_success_at: value.lastSuccessAt,
    updated_at: value.updatedAt,
  };
}

function remoteAttemptRow(value: LearningAttempt) {
  return {
    id: value.id,
    student_id: value.studentId,
    skill_id: value.skillId,
    domain: value.domain,
    activity_type: value.activityType,
    started_at: value.startedAt,
    completed_at: value.completedAt,
    response_time_ms: value.responseTimeMs,
    success: value.success,
    attempt_number: value.attemptNumber,
    assistance_level: value.assistanceLevel,
    outcome: value.outcome,
    metadata_json: value.metadata,
    created_at: value.createdAt,
  };
}

function queryResult(data: unknown[]) {
  let selected = data;
  const query = {
    select: () => query,
    eq: () => query,
    order: () => query,
    limit: () => query,
    range: (from: number, to: number) => {
      selected = data.slice(from, to + 1);
      return query;
    },
    then: (
      resolve: (value: { data: unknown[]; error: null }) => unknown,
      reject?: (reason: unknown) => unknown,
    ) => Promise.resolve({ data: selected, error: null }).then(resolve, reject),
  };
  return query;
}

beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage,
      addEventListener: vi.fn(),
    },
  });
  supabaseMock.getSession.mockReset();
  supabaseMock.rpc.mockReset();
  supabaseMock.from.mockReset();
  supabaseMock.getSession.mockResolvedValue({
    data: { session: { user: { id: studentA } } },
    error: null,
  });
  supabaseMock.rpc.mockResolvedValue({ data: true, error: null });
  vi.spyOn(console, "debug").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => vi.restoreAllMocks());

describe("adaptive failure recovery", () => {
  it.each(["reading", "writing"] as const)(
    "restores sequential %s at R/S after refresh and logout/login",
    async (domain) => {
      const draft = domain === "reading" ? attempt() : writingAttempt();
      const durable = {
        ...draft,
        skillId: `${domain}.letter.uppercase.R`,
        metadata: { ...draft.metadata, activityId: "letter-r" },
      } as LearningAttempt;
      const candidates =
        domain === "reading"
          ? readingCandidates(getReadingItems())
          : writingCandidates(getWritingItems().filter((item) => item.supportLevel === "trace"));
      supabaseMock.from.mockImplementation((table: string) =>
        queryResult(
          table === "student_skill_mastery"
            ? [remoteMasteryRow(updateMastery(null, durable))]
            : [remoteAttemptRow(durable)],
        ),
      );
      for (let login = 0; login < 2; login++) {
        localStorage.clear();
        const restored = await restoreAdaptiveLesson({
          studentId: studentA,
          domain,
          candidates,
          progression: "sequential",
          loadCompleted: async () => [],
          isCurrent: () => true,
        });
        expect(restored?.candidate.activityId).toBe("letter-s");
      }
      const failed = { ...durable, outcome: "technical_failure", success: null } as LearningAttempt;
      localStorage.clear();
      supabaseMock.from.mockImplementation((table: string) =>
        queryResult(
          table === "student_skill_mastery"
            ? [remoteMasteryRow(updateMastery(null, failed))]
            : [remoteAttemptRow(failed)],
        ),
      );
      expect(
        (
          await restoreAdaptiveLesson({
            studentId: studentA,
            domain,
            candidates,
            progression: "sequential",
            loadCompleted: async () => [],
            isCurrent: () => true,
          })
        )?.candidate.activityId,
      ).toBe("letter-r");
    },
  );
  it("rehydrates all review evidence after logout and paginates beyond the old history limit", async () => {
    const durable = Array.from({ length: 503 }, (_, i) =>
      attempt(
        studentA,
        `attempt-${i}`,
        new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString(),
      ),
    );
    let durableMastery: StudentSkillMastery | null = null;
    for (const a of durable) durableMastery = updateMastery(durableMastery, a);
    const expected = deriveAdaptiveReviews({
      studentId: studentA,
      masteries: [durableMastery!],
      attempts: durable,
      asOf: "2028-01-01T00:00:00Z",
    });
    supabaseMock.from.mockImplementation((table: string) =>
      queryResult(
        table === "student_skill_mastery"
          ? [remoteMasteryRow(durableMastery!)]
          : durable.map(remoteAttemptRow),
      ),
    );
    for (let login = 0; login < 2; login++) {
      localStorage.clear();
      expect((await adaptiveService.hydrate("reading")).status).toBe("hydrated");
      expect(adaptiveStorage.readHistory(studentA)).toHaveLength(503);
      expect(
        deriveAdaptiveReviews({
          studentId: studentA,
          masteries: adaptiveStorage.readMasteries(studentA),
          attempts: adaptiveStorage.readHistory(studentA),
          asOf: "2028-01-01T00:00:00Z",
        }),
      ).toEqual(expected);
    }
  });

  it("keeps selection non-blocking when the remote write fails", async () => {
    supabaseMock.rpc.mockResolvedValue({ data: null, error: new Error("offline") });
    const draft = createReadingAttempt({
      skillId: "reading.letter.uppercase.A",
      expectedText: "A",
      transcript: "A",
      matchType: "match",
      attemptNumber: 1,
      startedAt: "2026-09-10T10:00:00.000Z",
      completedAt: "2026-09-10T10:00:04.000Z",
      responseTimeMs: 4_000,
    });

    const decision = await adaptiveService.recordAndSelect({
      attempt: draft,
      selectionMode: "SEQUENTIAL",
      candidates: [
        {
          activityId: "letter-a",
          skillId: "reading.letter.uppercase.A",
          domain: "reading",
          activityType: "reading_pronunciation",
          order: 1,
          difficulty: 1,
        },
      ],
    });
    const flush = await flushAdaptiveOutbox(studentA);

    expect(decision?.selection.candidate.activityId).toBe("letter-a");
    expect(decision?.persistence).toBe("queued");
    expect(flush.status).toBe("failed");
    expect(adaptiveStorage.countOutbox(studentA)).toBe(1);
  });

  it("keeps a failed write queued and persists it exactly once after reconnect", async () => {
    const queued = entry();
    adaptiveStorage.enqueue(studentA, queued);
    adaptiveStorage.enqueue(studentA, queued);
    supabaseMock.rpc
      .mockResolvedValueOnce({ data: null, error: new Error("offline") })
      .mockResolvedValueOnce({ data: true, error: null });

    const offline = await flushAdaptiveOutbox(studentA);
    expect(offline).toEqual({ status: "failed", attempted: 1, persisted: 0, pending: 1 });
    expect(adaptiveStorage.countOutbox(studentA)).toBe(1);

    const reconnected = await flushAdaptiveOutbox(studentA);
    expect(reconnected).toEqual({ status: "persisted", attempted: 1, persisted: 1, pending: 0 });
    expect(await flushAdaptiveOutbox(studentA)).toEqual({
      status: "empty",
      attempted: 0,
      persisted: 0,
      pending: 0,
    });
    expect(supabaseMock.rpc).toHaveBeenCalledTimes(2);
    expect(supabaseMock.rpc.mock.calls[1][1].p_attempt_id).toBe(attemptId);
    expect(supabaseMock.rpc.mock.calls[1][1]).not.toHaveProperty("p_student_id");
    expect(supabaseMock.rpc.mock.calls[1][1]).not.toHaveProperty("p_mastery_score");
    expect(supabaseMock.rpc.mock.calls[1][1]).not.toHaveProperty("p_evidence_count");
    expect(supabaseMock.rpc.mock.calls[1][1]).not.toHaveProperty("p_related_masteries");
  });

  it("never flushes another student's queue or a tampered outbox entry", async () => {
    adaptiveStorage.enqueue(studentA, entry(studentA));
    supabaseMock.getSession.mockResolvedValue({
      data: { session: { user: { id: studentB } } },
      error: null,
    });

    expect(await flushAdaptiveOutbox(studentA)).toMatchObject({
      status: "ownership_mismatch",
      attempted: 0,
    });

    adaptiveStorage.enqueue(studentB, entry(studentA));
    expect(await flushAdaptiveOutbox(studentB)).toMatchObject({
      status: "ownership_mismatch",
      attempted: 1,
      pending: 1,
    });
    expect(supabaseMock.rpc).not.toHaveBeenCalled();
  });

  it("hydrates Reading through the shared canonical state path", async () => {
    const older = mastery(studentA, 44, "2026-09-10T09:00:00.000Z");
    const newer = mastery(studentA, 61, "2026-09-10T10:00:04.000Z", 2);
    const durableAttempt = attempt();
    adaptiveStorage.writeMasteries(studentA, [older]);
    supabaseMock.from.mockImplementation((table: string) =>
      table === "student_skill_mastery"
        ? queryResult([remoteMasteryRow(newer)])
        : queryResult([remoteAttemptRow(durableAttempt)]),
    );

    const result = await adaptiveService.hydrate("reading");

    expect(result).toEqual({
      status: "hydrated",
      studentId: studentA,
      domain: "reading",
      pendingOutboxCount: 0,
    });
    expect(adaptiveStorage.readMasteries(studentA)).toEqual([newer]);
    expect(adaptiveStorage.readHistory(studentA)).toEqual([durableAttempt]);
  });

  it("hydrates Writing through the same canonical state path", async () => {
    const durableAttempt = writingAttempt();
    const durableMastery = updateMastery(null, durableAttempt);
    supabaseMock.from.mockImplementation((table: string) =>
      table === "student_skill_mastery"
        ? queryResult([remoteMasteryRow(durableMastery)])
        : queryResult([remoteAttemptRow(durableAttempt)]),
    );

    const result = await adaptiveService.hydrate("writing");

    expect(result.status).toBe("hydrated");
    expect(result.domain).toBe("writing");
    expect(adaptiveStorage.readMasteries(studentA)).toEqual([durableMastery]);
    expect(adaptiveStorage.readHistory(studentA, "writing")).toEqual([durableAttempt]);
  });

  it("restores Reading and Writing from the last persisted activity before selecting", async () => {
    const durableWritingAttempt = writingAttempt();
    const durableWritingMastery = updateMastery(null, durableWritingAttempt);
    supabaseMock.from.mockImplementation((table: string) =>
      table === "student_skill_mastery"
        ? queryResult([remoteMasteryRow(durableWritingMastery)])
        : queryResult([remoteAttemptRow(durableWritingAttempt)]),
    );
    const writing = await restoreAdaptiveLesson({
      studentId: studentA,
      domain: "writing",
      candidates: writingCandidates(
        getWritingItems().filter((item) => item.skillId === "writing.letter.uppercase.A"),
      ),
      loadCompleted: async () => ["letter-a"],
      isCurrent: () => true,
    });
    expect(writing?.candidate.activityId).toBe("letter-a-faded");

    localStorage.clear();
    const durableReadingAttempt = finalizeLearningAttempt(
      createReadingAttempt({
        skillId: "reading.letter.uppercase.A",
        activityType: "speak_symbol",
        activityId: "letter-a",
        learningLevel: "symbol_recognition",
        expectedText: "A",
        transcript: "A",
        matchType: "match",
        attemptNumber: 1,
        startedAt: "2026-09-10T10:00:00.000Z",
        completedAt: "2026-09-10T10:00:04.000Z",
        responseTimeMs: 4_000,
      }),
      studentA,
      "30000000-0000-4000-8000-000000000001",
    );
    const durableReadingMastery = updateMastery(null, durableReadingAttempt);
    supabaseMock.from.mockImplementation((table: string) =>
      table === "student_skill_mastery"
        ? queryResult([remoteMasteryRow(durableReadingMastery)])
        : queryResult([remoteAttemptRow(durableReadingAttempt)]),
    );
    const reading = await restoreAdaptiveLesson({
      studentId: studentA,
      domain: "reading",
      candidates: readingCandidates(getReadingItems().slice(0, 2)),
      loadCompleted: async () => ["letter-a"],
      isCurrent: () => true,
    });
    expect(reading?.candidate.activityId).toBe("letter-b");
  });
});

describe("two-tab reconciliation", () => {
  it("keeps the newest durable mastery and deduplicates attempt history", () => {
    const staleTabMastery = mastery(studentA, 44, "2026-09-10T09:00:00.000Z");
    const durableMastery = mastery(studentA, 61, "2026-09-10T10:00:04.000Z", 2);
    const durableAttempt = attempt();

    const canonical = reconcileAdaptiveState({
      localMasteries: [staleTabMastery],
      remoteMasteries: [durableMastery],
      localHistory: [durableAttempt],
      remoteHistory: [durableAttempt],
      pendingOutbox: [],
    });

    expect(canonical.masteries).toEqual([durableMastery]);
    expect(canonical.history).toEqual([durableAttempt]);
    expect(canonical.history).toHaveLength(1);
    expect(canonical.masteries[0].evidenceCount).toBe(2);
  });

  it("overlays a newer pending write when remote state is older", () => {
    const remote = mastery(studentA, 44, "2026-09-10T09:00:00.000Z");
    const pendingAttempt = attempt();
    const pendingMastery = mastery(studentA, 52, pendingAttempt.completedAt, 2);

    const canonical = reconcileAdaptiveState({
      localMasteries: [remote],
      remoteMasteries: [remote],
      localHistory: [],
      remoteHistory: [],
      pendingOutbox: [{ attempt: pendingAttempt, mastery: pendingMastery }],
    });

    expect(canonical.masteries).toEqual([pendingMastery]);
    expect(canonical.history).toEqual([pendingAttempt]);
    expect(canonical.pendingOutboxCount).toBe(1);
  });
});
