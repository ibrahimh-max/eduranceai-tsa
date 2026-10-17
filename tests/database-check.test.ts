import { beforeEach, describe, expect, it, vi } from "vitest";

const insert = vi.hoisted(() => vi.fn());
const createClient = vi.hoisted(() => vi.fn(() => ({ from: vi.fn(() => ({ insert })) })));
vi.mock("@supabase/supabase-js", () => ({ createClient }));

import {
  buildDatabaseCheckTelemetry,
  describeWriteResult,
  runDatabaseCheck,
  supabaseProjectRef,
} from "../src/modules/voiceTutor/databaseCheck";
import {
  REMOTE_COOLDOWN_MS,
  insertVoiceAttemptRow,
  recordVoiceAttempt,
  resetVoiceTelemetryForTests,
} from "../src/modules/reading/transcriptLog";
import { SUPABASE_PUBLISHABLE_KEY } from "../src/integrations/supabase/client";

describe("supabaseProjectRef", () => {
  it("returns the project id from the host only", () => {
    expect(supabaseProjectRef("https://puxscqufuccztrwmibsk.supabase.co")).toBe(
      "puxscqufuccztrwmibsk",
    );
    expect(supabaseProjectRef("https://abc123.supabase.co/rest/v1/?apikey=SECRET")).toBe("abc123");
  });
  it("falls back to the host for a custom domain and null for junk", () => {
    expect(supabaseProjectRef("https://db.example.com")).toBe("db.example.com");
    expect(supabaseProjectRef("not a url")).toBeNull();
  });
});

describe("database check probe row", () => {
  it("is marked test and carries no learner, transcript or device data", () => {
    const t = buildDatabaseCheckTelemetry(new Date("2026-10-18T10:00:00Z"));
    expect(t.test).toBe(true);
    expect(t).toMatchObject({
      itemId: "diagnostics-database-check",
      rawTranscript: null,
      normalizedTranscript: null,
      userAgent: null,
      attemptNumber: null,
      bytes: null,
    });
  });
});

describe("describeWriteResult", () => {
  it("prints PASS with the status", () => {
    expect(describeWriteResult({ ok: true, status: 201, code: null, message: null })).toBe(
      "PASS - HTTP status 201",
    );
  });
  it("prints the exact status, code and message on FAIL", () => {
    expect(
      describeWriteResult({
        ok: false,
        status: 400,
        code: "PGRST204",
        message: "Could not find the 'telemetry' column",
      }),
    ).toBe(
      "FAIL - HTTP status 400, error code PGRST204, message: Could not find the 'telemetry' column",
    );
    expect(
      describeWriteResult({ ok: false, status: null, code: "TypeError", message: "x" }),
    ).toContain("no response");
  });
});

describe("the write goes through the shared insert", () => {
  beforeEach(() => {
    insert.mockReset();
  });

  it("reports a 201 as PASS and sends a test-marked row in the telemetry shape", async () => {
    insert.mockResolvedValue({ error: null, status: 201 });
    const { result, text } = await runDatabaseCheck();
    expect(result).toEqual({ ok: true, status: 201, code: null, message: null });
    expect(text).toBe("PASS - HTTP status 201");
    expect(insert).toHaveBeenCalledTimes(1);
    const row = insert.mock.calls[0][0];
    expect(row).toMatchObject({ event_type: "voice_attempt", telemetry: { test: true } });
    expect(JSON.stringify(row)).not.toContain(SUPABASE_PUBLISHABLE_KEY);
  });

  it("surfaces the exact rejection from the database", async () => {
    insert.mockResolvedValue({
      error: { code: "42703", message: 'column "telemetry" does not exist' },
      status: 400,
    });
    const { result, text } = await runDatabaseCheck();
    expect(result).toMatchObject({ ok: false, status: 400, code: "42703" });
    expect(text).toBe(
      'FAIL - HTTP status 400, error code 42703, message: column "telemetry" does not exist',
    );
  });

  it("turns a thrown network error into a FAIL instead of throwing", async () => {
    insert.mockRejectedValue(new TypeError("Failed to fetch"));
    const result = await insertVoiceAttemptRow(buildDatabaseCheckTelemetry());
    expect(result).toMatchObject({ ok: false, status: null, code: "TypeError" });
  });

  it("a rejected real attempt pauses writes briefly, then retries; the check is never paused", async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(console, "log").mockImplementation(() => {});
      resetVoiceTelemetryForTests();
      insert.mockResolvedValue({ error: { code: "42703", message: "nope" }, status: 400 });
      const t = buildDatabaseCheckTelemetry();
      await recordVoiceAttempt(t);
      await recordVoiceAttempt(t); // inside the cool-down: skipped
      expect(insert).toHaveBeenCalledTimes(1);
      // The diagnostics check is not subject to the pause.
      await runDatabaseCheck();
      expect(insert).toHaveBeenCalledTimes(2);
      vi.advanceTimersByTime(REMOTE_COOLDOWN_MS);
      await recordVoiceAttempt(t); // cool-down over: tries again
      expect(insert).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });
});
