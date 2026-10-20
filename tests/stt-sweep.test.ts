import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_PASS_BAR,
  describeSummary,
  judge,
  rowsToCsv,
  summarize,
  targetFor,
  type SweepRow,
} from "../src/modules/voiceTutor/sweep/sweepModel";
import {
  levelsOf,
  runSweepPrompt,
  type RawRecording,
  type TranscribeRequest,
} from "../src/modules/voiceTutor/sweep/sweepRunner";
import { STT_CONFIGS, sttConfigByName, type SttConfig } from "../src/modules/voiceTutor/sttConfig";
import { buildVoiceAttemptTelemetry } from "../src/modules/voiceTutor/voiceTelemetry";
import { meterPercent, toDbfs } from "../src/modules/voiceTutor/sweep/MicLevelMeter";

const SR = 16000;
function tone(ms: number, amp: number, leadMs = 600, tailMs = 900): Float32Array {
  const n = (x: number) => Math.round((x * SR) / 1000);
  const out = new Float32Array(n(leadMs + ms + tailMs));
  for (let i = 0; i < n(ms); i++) out[n(leadMs) + i] = amp * Math.sin((2 * Math.PI * 220 * i) / SR);
  return out;
}
const speech: RawRecording = { pcm: tone(400, 0.2), sampleRate: SR };
const silence: RawRecording = { pcm: new Float32Array(SR * 3), sampleRate: SR };
const ok = (transcript: string, extra: Record<string, unknown> = {}) => ({
  transcript,
  errorCategory: null,
  diagnostics: {
    providerStatus: 200,
    providerLatencyMs: 300,
    audioBytes: 9000,
    mimeReceived: "audio/wav",
    extensionSent: "wav",
    providerError: null,
    noSpeechProb: 0.01,
    avgLogprob: -0.2,
    segmentCount: 1,
    ...extra,
  },
});
const STRONG = {
  noSpeechProb: 0.01,
  avgLogprob: -0.2,
  peakRms: 0.1,
  durationMs: 2000,
  voicedMs: 400,
};

describe("S1 judge(): the same verdict production gives", () => {
  it("accepted / wrong / not heard / technical", () => {
    expect(judge("A", ok("A."), STRONG).verdict).toBe("accepted");
    expect(judge("B", ok("see"), STRONG)).toEqual({ verdict: "wrong", failureClass: "mismatch" });
    expect(judge("A", ok("Thank you."), { noSpeechProb: 0.72, avgLogprob: -1.31 }).verdict).toBe(
      "not_heard",
    );
    expect(judge("A", { transcript: null, errorCategory: "timeout" }, {})).toEqual({
      verdict: "technical",
      failureClass: "provider_timeout",
    });
    expect(judge("A", { transcript: null, errorCategory: "empty_transcript" }, {}).verdict).toBe(
      "not_heard",
    );
    expect(judge("A", null, {}).verdict).toBe("technical");
  });
});

describe("S1 summary and pass bar", () => {
  const row = (over: Partial<SweepRow>): SweepRow => ({
    round: "letters",
    index: 0,
    config: "safe-default",
    expected: "A",
    heard: "A.",
    verdict: "accepted",
    failureClass: null,
    noSpeechProb: 0,
    avgLogprob: -0.2,
    peakRms: 0.1,
    noiseFloor: 0.001,
    stopReason: "speech_found",
    clipMs: 3500,
    latencyMs: 400,
    retries: 0,
    ...over,
  });
  it("percentages per configuration, false accepts from silence/noise only", () => {
    const rows = [
      ...Array.from({ length: 9 }, (_, i) => row({ index: i })),
      row({ index: 9, verdict: "wrong" }),
      ...Array.from({ length: 4 }, (_, i) =>
        row({ round: "silence", index: i, verdict: "not_heard" }),
      ),
      row({ round: "noise", index: 0, verdict: "accepted" }),
      row({ config: "hint-on", latencyMs: 800 }),
    ];
    const [safe, hint] = summarize(rows);
    expect(safe).toMatchObject({
      config: "safe-default",
      letters: 10,
      acceptedPct: 90,
      wrongPct: 10,
      notHeardPct: 0,
      controls: 5,
      falseAcceptPct: 20,
      avgLatencyMs: 400,
      meetsBar: false, // 90% accepted is fine, 20% false accepts is not
    });
    expect(hint).toMatchObject({ config: "hint-on", letters: 1, controls: 0, meetsBar: null });
    expect(describeSummary(safe)).toContain("does NOT meet pass bar");
    expect(describeSummary(hint)).toContain("not enough data yet");
  });
  it("meets the bar at >= 90% accepted and <= 2% false accepts (configurable)", () => {
    const rows = [
      ...Array.from({ length: 26 }, (_, i) => row({ index: i })),
      ...Array.from({ length: 10 }, (_, i) =>
        row({ round: i < 5 ? "silence" : "noise", index: i % 5, verdict: "not_heard" }),
      ),
    ];
    expect(summarize(rows)[0].meetsBar).toBe(true);
    expect(summarize(rows, { ...DEFAULT_PASS_BAR, minAcceptedPct: 100.1 })[0].meetsBar).toBe(false);
  });
});

describe("S1 the sweep runs every configuration on the SAME recording", () => {
  const configs = [sttConfigByName("safe-default")!, sttConfigByName("hint-on")!];

  it("records once per microphone setting and sends that audio for each configuration", async () => {
    const record = vi.fn(async () => speech);
    const requests: TranscribeRequest[] = [];
    const transcribe = vi.fn(async (r: TranscribeRequest) => {
      requests.push(r);
      return ok("B.");
    });
    let t = 1000;
    const rows = await runSweepPrompt("letters", 1, configs, {
      record,
      transcribe,
      now: () => (t += 250),
    });
    expect(record).toHaveBeenCalledTimes(1);
    expect(transcribe).toHaveBeenCalledTimes(2);
    expect(requests[0].audioBase64).toBe(requests[1].audioBase64); // same audio
    expect(requests.map((r) => r.hint)).toEqual([undefined, "A. B. C. The letter B."]);
    expect(
      requests.every((r) => r.model === "whisper-large-v3-turbo" && r.mimeType === "audio/wav"),
    ).toBe(true);
    expect(rows.map((r) => [r.config, r.expected, r.verdict, r.latencyMs])).toEqual([
      ["safe-default", "B", "accepted", 250],
      ["hint-on", "B", "accepted", 250],
    ]);
    expect(rows[0]).toMatchObject({ stopReason: "speech_found", clipMs: 1900, noiseFloor: 0 });
  });

  it("configurations with different microphone settings each get their own recording", async () => {
    const withMic: SttConfig = {
      ...configs[0],
      name: "agc-off",
      mic: { autoGainControl: false, noiseSuppression: true, echoCancellation: true },
    };
    const record = vi.fn(async () => speech);
    await runSweepPrompt("letters", 0, [configs[0], withMic], {
      record,
      transcribe: async () => ok("A"),
    });
    expect(record).toHaveBeenCalledTimes(2);
    expect(record.mock.calls.map(([c]) => c.name)).toEqual(["safe-default", "agc-off"]);
  });

  it("silence is not sent at all and counts as not heard", async () => {
    const transcribe = vi.fn();
    const rows = await runSweepPrompt("silence", 0, [configs[0]], {
      record: async () => silence,
      transcribe,
    });
    expect(transcribe).not.toHaveBeenCalled();
    expect(rows[0]).toMatchObject({
      verdict: "not_heard",
      stopReason: "silent",
      expected: targetFor("silence", 0),
    });
  });

  it("a provider failure is a technical row, not a crash", async () => {
    const rows = await runSweepPrompt("letters", 0, [configs[0]], {
      record: async () => speech,
      transcribe: async () => {
        throw new Error("network");
      },
    });
    expect(rows[0].verdict).toBe("technical");
  });

  it("each row reaches onRow with its transcription, for a sweep-marked telemetry row", async () => {
    const onRow = vi.fn();
    await runSweepPrompt("letters", 0, [configs[0]], {
      record: async () => speech,
      transcribe: async () => ok("A"),
      onRow,
    });
    expect(onRow).toHaveBeenCalledTimes(1);
    const [row, config, transcription] = onRow.mock.calls[0];
    const t = buildVoiceAttemptTelemetry({
      itemId: `sweep-${row.round}-a`,
      expectedAnswer: "A",
      capture: null,
      transcription,
      matched: true,
      marks: { sweep: true, configName: config.name, sweepRound: row.round },
    });
    expect(t).toMatchObject({ sweep: true, configName: "safe-default", sweepRound: "letters" });
    expect(JSON.stringify(t)).not.toMatch(/base64|audioBase64/);
  });
});

describe("S1 levels, CSV and meter", () => {
  it("peak and noise floor of a recording", () => {
    // A 20 ms frame holds 4.4 periods of 220 Hz, so a frame's RMS is within a
    // couple of percent of the ideal 0.2 / sqrt(2) = 0.1414.
    expect(Math.abs(levelsOf(speech).peakRms - 0.1414) / 0.1414).toBeLessThan(0.02);
    expect(levelsOf(silence)).toEqual({ peakRms: 0, noiseFloor: 0 });
  });
  it("CSV has the table columns and escapes text", () => {
    const csv = rowsToCsv([
      {
        round: "letters",
        index: 0,
        config: "safe-default",
        expected: "A",
        heard: 'Thank you, "A"',
        verdict: "not_heard",
        failureClass: "not_heard",
        noSpeechProb: 0.7,
        avgLogprob: -1.3,
        peakRms: 0.01,
        noiseFloor: 0.001,
        stopReason: "speech_found",
        clipMs: 3500,
        latencyMs: 410,
        retries: 0,
      },
    ]);
    expect(csv.split("\n")[0]).toBe(
      "round,index,config,expected,heard,verdict,failureClass,noSpeechProb,avgLogprob,peakRms,noiseFloor,stopReason,clipMs,latencyMs,retries,take,model,httpStatus,providerError,providerMessage,rateLimitRemaining,rateLimitReset,serverMs,attemptMs,rateLimitWaitMs,acceptRepeats,mode,engine,alternatives",
    );
    expect(csv).toContain('"Thank you, ""A"""');
  });
  it("mic meter scale", () => {
    expect(toDbfs(1)).toBe(0);
    expect(toDbfs(0.01)).toBe(-40);
    expect(toDbfs(0)).toBe(-90);
    expect(meterPercent(1)).toBe(100);
    expect(meterPercent(0)).toBe(0);
  });
  it("the safe default is the first configuration", () => {
    expect(STT_CONFIGS[0].name).toBe("safe-default");
  });
});
