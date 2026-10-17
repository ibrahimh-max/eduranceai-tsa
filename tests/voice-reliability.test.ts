import { describe, expect, it, vi } from "vitest";
import {
  VOICE_FAILURE_CLASSES,
  VOICE_FAILURE_EXPLANATION,
  classifyGetUserMediaError,
  classifyRecordingSignalResult,
  classifyTranscribeThrow,
  classifyTranscriptionCategory,
  isPipelineFailure,
} from "../src/modules/voiceTutor/voiceErrors";
import { buildVoiceAttemptTelemetry } from "../src/modules/voiceTutor/voiceTelemetry";
import { buildSelfTestReport, type SelfTestFacts } from "../src/modules/voiceTutor/selfTest";
import { getVoiceHealth } from "../src/lib/voiceHealth";
import type { VoiceCaptureDiagnostics } from "../src/modules/voiceTutor/useMicRecorder";

const domError = (name: string) => Object.assign(new Error(name), { name });

const capture = (over: Partial<VoiceCaptureDiagnostics> = {}): VoiceCaptureDiagnostics => ({
  stage: "upload",
  failure: null,
  detail: "usable",
  secureContext: true,
  permissionState: "granted",
  mimeRequested: "audio/webm;codecs=opus",
  mimeActual: "audio/webm;codecs=opus",
  bytes: 21000,
  durationMs: 4500,
  peakRms: 0.08123456,
  audibleFrames: 30,
  signalAnalysis: "detected",
  userAgent: "UA/1.0",
  startedAt: "2026-10-17T00:00:00.000Z",
  ...over,
});

describe("voice failure taxonomy", () => {
  it("names every class the audit asked for, each with an explanation", () => {
    for (const name of [
      "permission_denied",
      "no_device",
      "insecure_context",
      "recorder_unsupported",
      "silence",
      "too_short",
      "network",
      "server_config",
      "provider_rejected",
      "provider_timeout",
      "no_speech",
      "mismatch",
    ]) {
      expect(VOICE_FAILURE_CLASSES).toContain(name);
    }
    for (const c of VOICE_FAILURE_CLASSES) expect(VOICE_FAILURE_EXPLANATION[c]).toBeTruthy();
  });

  it.each([
    ["NotAllowedError", true, "permission_denied"],
    ["NotAllowedError", false, "insecure_context"],
    ["NotFoundError", true, "no_device"],
    ["NotReadableError", true, "device_busy"],
    ["TypeError", false, "insecure_context"],
    ["TypeError", true, "recorder_unsupported"],
    ["Whatever", true, "unknown"],
  ])("getUserMedia %s (secure=%s) -> %s", (name, secureContext, expected) => {
    expect(classifyGetUserMediaError(domError(name), { secureContext })).toBe(expected);
  });

  it("an unanswered permission prompt is its own class", () => {
    expect(classifyGetUserMediaError(new Error("Speech timeout"), { secureContext: true })).toBe(
      "permission_timeout",
    );
  });

  it("maps the silence gate and each server category to a distinct class", () => {
    expect(classifyRecordingSignalResult("usable")).toBeNull();
    expect(classifyRecordingSignalResult("empty")).toBe("too_short");
    expect(classifyRecordingSignalResult("muted")).toBe("silence");
    expect(classifyRecordingSignalResult("silent")).toBe("silence");
    expect(classifyTranscriptionCategory("missing_configuration")).toBe("server_config");
    expect(classifyTranscriptionCategory("upstream_rejected")).toBe("provider_rejected");
    expect(classifyTranscriptionCategory("timeout")).toBe("provider_timeout");
    expect(classifyTranscriptionCategory("empty_transcript")).toBe("no_speech");
    expect(classifyTranscriptionCategory("empty_audio")).toBe("too_short");
    expect(classifyTranscriptionCategory("request_failed")).toBe("network");
    expect(classifyTranscriptionCategory(null)).toBeNull();
    expect(classifyTranscribeThrow(new Error("Speech timeout"))).toBe("provider_timeout");
    expect(classifyTranscribeThrow(new Error("fetch failed"))).toBe("network");
  });

  it("a wrong answer is not a pipeline failure", () => {
    expect(isPipelineFailure("mismatch")).toBe(false);
    expect(isPipelineFailure(null)).toBe(false);
    expect(isPipelineFailure("server_config")).toBe(true);
  });
});

describe("voice attempt telemetry", () => {
  const base = { itemId: "letter-a", expectedAnswer: "A", now: new Date("2026-10-17T10:00:00Z") };
  const good = {
    transcript: "A.",
    errorCategory: null,
    diagnostics: {
      providerStatus: 200,
      providerLatencyMs: 640,
      audioBytes: 21000,
      mimeReceived: "audio/webm;codecs=opus",
      extensionSent: "webm",
      providerError: null,
    },
  };

  it("records a success with everything the audit asked for", () => {
    const t = buildVoiceAttemptTelemetry({
      ...base,
      capture: capture(),
      transcription: good,
      matched: true,
      normalizedTranscript: "a",
      roundTripMs: 900,
      attemptNumber: 1,
    });
    expect(t).toMatchObject({
      outcome: "success",
      stage: "done",
      failureClass: null,
      matched: true,
      rawTranscript: "A.",
      normalizedTranscript: "a",
      expectedAnswer: "A",
      mimeCaptured: "audio/webm;codecs=opus",
      mimeRequested: "audio/webm;codecs=opus",
      bytes: 21000,
      durationMs: 4500,
      peakRms: 0.0812,
      userAgent: "UA/1.0",
      providerStatus: 200,
      providerLatencyMs: 640,
      roundTripMs: 900,
    });
  });

  it("separates a wrong answer from a broken pipeline", () => {
    const miss = buildVoiceAttemptTelemetry({
      ...base,
      capture: capture(),
      transcription: { ...good, transcript: "B" },
      matched: false,
      normalizedTranscript: "b",
    });
    expect(miss).toMatchObject({ outcome: "mismatch", failureClass: "mismatch", stage: "match" });

    const noKey = buildVoiceAttemptTelemetry({
      ...base,
      capture: capture(),
      transcription: { transcript: null, errorCategory: "missing_configuration" },
    });
    expect(noKey).toMatchObject({
      outcome: "failure",
      failureClass: "server_config",
      stage: "provider",
      matched: null,
    });
  });

  it("gives a capture that never reached the server its own class and stage", () => {
    const denied = buildVoiceAttemptTelemetry({
      ...base,
      capture: capture({
        stage: "permission",
        failure: "permission_denied",
        detail: "NotAllowedError",
        bytes: 0,
      }),
    });
    expect(denied).toMatchObject({
      outcome: "failure",
      stage: "permission",
      failureClass: "permission_denied",
      failureDetail: "NotAllowedError",
    });
    const silent = buildVoiceAttemptTelemetry({
      ...base,
      capture: capture({ stage: "signal", failure: "silence", detail: "silent" }),
    });
    expect(silent.failureClass).toBe("silence");
  });

  it("classifies a thrown server call", () => {
    expect(
      buildVoiceAttemptTelemetry({
        ...base,
        capture: capture(),
        thrown: new Error("Speech timeout"),
      }).failureClass,
    ).toBe("provider_timeout");
    expect(
      buildVoiceAttemptTelemetry({ ...base, capture: capture(), thrown: new Error("boom") })
        .failureClass,
    ).toBe("network");
  });

  it("never carries audio, a learner id or a name", () => {
    const t = buildVoiceAttemptTelemetry({
      ...base,
      capture: capture(),
      transcription: good,
      matched: true,
    });
    const keys = Object.keys(t).join(",").toLowerCase();
    expect(keys).not.toMatch(/audio(?!frames)|blob|base64|learner|student|child|userid|name/);
    expect(JSON.stringify(t)).not.toMatch(/base64|data:audio/);
  });

  it("truncates a pathological transcript", () => {
    const t = buildVoiceAttemptTelemetry({
      ...base,
      capture: capture(),
      transcription: { ...good, transcript: "x".repeat(5000) },
      matched: false,
    });
    expect(t.rawTranscript!.length).toBeLessThanOrEqual(120);
  });
});

describe("/api/health/voice", () => {
  it("reports booleans and a SHA, never the key", async () => {
    const probe = vi.fn().mockResolvedValue(true);
    const health = await getVoiceHealth(
      { GROQ_API_KEY: "gsk_SECRET_VALUE", VERCEL_GIT_COMMIT_SHA: "abc1234" },
      probe,
    );
    expect(health).toEqual({
      sttKeyPresent: true,
      elevenLabsKeyPresent: false,
      providerReachable: true,
      commitSha: "abc1234",
    });
    expect(JSON.stringify(health)).not.toContain("SECRET");
    expect(probe).toHaveBeenCalledWith("gsk_SECRET_VALUE");
  });

  it("does not call the provider when there is no key", async () => {
    const probe = vi.fn();
    const health = await getVoiceHealth({ GROQ_API_KEY: "   " }, probe);
    expect(health).toMatchObject({
      sttKeyPresent: false,
      providerReachable: false,
      commitSha: null,
    });
    expect(probe).not.toHaveBeenCalled();
  });

  it("reports an unreachable provider as false rather than throwing", async () => {
    const health = await getVoiceHealth(
      { GROQ_API_KEY: "k", ELEVENLABS_API_KEY: "e" },
      async () => false,
    );
    expect(health).toMatchObject({
      sttKeyPresent: true,
      elevenLabsKeyPresent: true,
      providerReachable: false,
    });
  });
});

describe("guided self-test report", () => {
  const facts = (over: Partial<SelfTestFacts> = {}): SelfTestFacts => ({
    secureContext: true,
    hasMediaRecorder: true,
    hasGetUserMedia: true,
    audioInputCount: 1,
    capture: capture(),
    health: {
      sttKeyPresent: true,
      elevenLabsKeyPresent: false,
      providerReachable: true,
      commitSha: "abc1234def",
    },
    transcription: {
      transcript: "A",
      errorCategory: null,
      diagnostics: {
        providerStatus: 200,
        providerLatencyMs: 500,
        audioBytes: 21000,
        mimeReceived: "audio/webm",
        extensionSent: "webm",
        providerError: null,
      },
    },
    expected: "A",
    ...over,
  });
  const byId = (rows: ReturnType<typeof buildSelfTestReport>) =>
    Object.fromEntries(rows.map((r) => [r.id, r]));

  it("passes every stage on a healthy device", () => {
    const rows = buildSelfTestReport(facts());
    expect(rows.every((r) => r.status === "pass")).toBe(true);
  });

  it("names the blocked stage and skips the ones that cannot run", () => {
    const rows = byId(
      buildSelfTestReport(
        facts({
          capture: capture({
            stage: "permission",
            failure: "permission_denied",
            detail: "NotAllowedError",
            bytes: 0,
          }),
          transcription: null,
        }),
      ),
    );
    expect(rows.permission).toMatchObject({ status: "fail", failureClass: "permission_denied" });
    expect(rows.capture.status).toBe("skip");
    expect(rows.signal.status).toBe("skip");
    expect(rows.stt.status).toBe("skip");
  });

  it("reports a missing server key as server_config even if the mic is fine", () => {
    const rows = byId(
      buildSelfTestReport(
        facts({
          health: {
            sttKeyPresent: false,
            elevenLabsKeyPresent: false,
            providerReachable: false,
            commitSha: null,
          },
          transcription: { transcript: null, errorCategory: "missing_configuration" },
        }),
      ),
    );
    expect(rows.server).toMatchObject({ status: "fail", failureClass: "server_config" });
    expect(rows.stt).toMatchObject({ status: "fail", failureClass: "server_config" });
    expect(rows.signal.status).toBe("pass");
  });

  it("flags an insecure context and a silent recording", () => {
    const rows = byId(
      buildSelfTestReport(
        facts({
          secureContext: false,
          capture: capture({ stage: "signal", failure: "silence", detail: "silent", peakRms: 0 }),
          transcription: null,
        }),
      ),
    );
    expect(rows.secure).toMatchObject({ status: "fail", failureClass: "insecure_context" });
    expect(rows.signal).toMatchObject({ status: "fail", failureClass: "silence" });
  });

  it("fails the match row when the wrong letter was heard", () => {
    const rows = byId(
      buildSelfTestReport(facts({ transcription: { transcript: "Bee", errorCategory: null } })),
    );
    expect(rows.stt.status).toBe("pass");
    expect(rows.match).toMatchObject({ status: "fail", failureClass: "mismatch" });
  });
});
