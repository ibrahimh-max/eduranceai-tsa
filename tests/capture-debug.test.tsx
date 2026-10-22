// Capture diagnostics (D1-D4): what was asked of the microphone, what the
// browser applied, what is inside the clip that was sent, and what the
// provider and the scorer did with it. A fake microphone and MediaRecorder
// drive the real recorder hook; no provider is called.
import { act, create } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMicRecorder, type RecordedClip, type VoiceCaptureDiagnostics } from "../src/modules/voiceTutor/useMicRecorder";
import {
  CONSTRAINT_PRESETS,
  appliedTrackSettings,
  constraintPreset,
  describeConstraints,
  describeTrackSettings,
  pickTrackSettings,
} from "../src/modules/voiceTutor/captureDebug";
import { captureDetailRows } from "../src/modules/voiceTutor/CaptureDetails";
import { buildVoiceAttemptTelemetry } from "../src/modules/voiceTutor/voiceTelemetry";
import { DEBUG_CSV_COLUMNS, rowsToCsv } from "../src/modules/voiceTutor/sweep/sweepModel";
import { runSweepPrompt } from "../src/modules/voiceTutor/sweep/sweepRunner";
import { sttConfigByName } from "../src/modules/voiceTutor/sttConfig";

// ---------------------------------------------------------------- fake browser
const SETTINGS = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  sampleRate: 48000,
  channelCount: 1,
  deviceId: "device-id-must-not-be-kept",
  groupId: "group-id-must-not-be-kept",
};
const fake = {
  constraints: [] as unknown[],
  startArgs: [] as unknown[][],
  settings: { ...SETTINGS } as Record<string, unknown>,
};

class FakeRecorder {
  static isTypeSupported = (t: string) => t.startsWith("audio/webm");
  state = "inactive";
  mimeType: string;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  constructor(_stream: unknown, opts?: { mimeType?: string }) {
    this.mimeType = opts?.mimeType ?? "audio/webm;codecs=opus";
  }
  start(...args: unknown[]) {
    fake.startArgs.push(args);
    this.state = "recording";
    setTimeout(() => this.stop(), 10);
  }
  stop() {
    if (this.state === "inactive") return;
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4])], { type: this.mimeType }) });
    this.onstop?.();
  }
}

function installFakeMicrophone() {
  const track = {
    enabled: true,
    muted: false,
    readyState: "live",
    stop: () => {},
    getSettings: () => fake.settings,
  };
  (globalThis as any).window = Object.assign(globalThis.window ?? {}, {
    isSecureContext: true,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  });
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  Object.defineProperty(globalThis.navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: vi.fn(async (c: unknown) => {
        fake.constraints.push(c);
        return { getAudioTracks: () => [track], getTracks: () => [track] };
      }),
    },
  });
}

/** Render the real hook and return its API. */
async function recorderHook() {
  let api!: ReturnType<typeof useMicRecorder>;
  function Probe() {
    api = useMicRecorder();
    return null;
  }
  await act(async () => {
    create(<Probe />);
  });
  return () => api;
}

beforeEach(() => {
  fake.constraints = [];
  fake.startArgs = [];
  fake.settings = { ...SETTINGS };
  installFakeMicrophone();
  vi.spyOn(console, "debug").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (globalThis.navigator as any).mediaDevices;
});

// ---------------------------------------------------------------- D1
describe("D1 constraints requested, settings applied, recorder format", () => {
  it("picks the five settings that matter, never the device or group id", () => {
    expect(pickTrackSettings(SETTINGS as MediaTrackSettings)).toEqual({
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      sampleRate: 48000,
      channelCount: 1,
    });
    expect(pickTrackSettings({})).toEqual({ echoCancellation: null, noiseSuppression: null, autoGainControl: null, sampleRate: null, channelCount: null });
    expect(appliedTrackSettings({ getAudioTracks: () => [] })).toBeNull();
    expect(appliedTrackSettings({ getAudioTracks: () => [{}] })).toBeNull(); // no getSettings()
    expect(describeTrackSettings(pickTrackSettings({ noiseSuppression: false, sampleRate: 44100 }))).toBe("ec=? ns=off agc=? 44100 Hz ? ch");
    expect(describeConstraints(true)).toBe("browser-default");
    expect(describeConstraints({ noiseSuppression: false })).toEqual({ noiseSuppression: false });
  });

  it("the real recorder records them on every attempt (production path, unchanged request)", async () => {
    const mic = await recorderHook();
    let clip: RecordedClip | null = null;
    await act(async () => {
      clip = await mic().record();
    });
    expect(clip).not.toBeNull();
    // Production asks exactly what it did before: the active configuration's constraints.
    expect(fake.constraints).toEqual([{ audio: true }]);
    expect(fake.startArgs).toEqual([[]]); // no timeslice
    const d = mic().lastCapture()!;
    expect(d).toMatchObject({
      constraintsRequested: "browser-default",
      constraintsSource: "config",
      trackSettings: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, sampleRate: 48000, channelCount: 1 },
      recorderMimeType: "audio/webm;codecs=opus",
      recordingMode: "single_blob",
      chunkCount: 1,
    });
    expect(JSON.stringify(d)).not.toContain("device-id-must-not-be-kept");
  });

  it("telemetry carries them (no device id)", () => {
    const capture = {
      constraintsRequested: { noiseSuppression: false },
      constraintsSource: "diagnostics",
      trackSettings: pickTrackSettings({ echoCancellation: true, noiseSuppression: false, autoGainControl: true, sampleRate: 48000, channelCount: 1 }),
      recorderMimeType: "audio/webm;codecs=opus",
      recordingMode: "single_blob",
      chunkCount: 1,
      peakRms: 0.1,
    } as unknown as VoiceCaptureDiagnostics;
    const t = buildVoiceAttemptTelemetry({ itemId: "letter-a", expectedAnswer: "A", capture, transcription: { transcript: "A", errorCategory: null }, matched: true });
    expect(t).toMatchObject({
      constraintsRequested: '{"noiseSuppression":false}',
      constraintsSource: "diagnostics",
      trackEchoCancellation: true,
      trackNoiseSuppression: false,
      trackAutoGainControl: true,
      trackSampleRate: 48000,
      trackChannelCount: 1,
      recorderMimeType: "audio/webm;codecs=opus",
      recordingMode: "single_blob",
      chunkCount: 1,
    });
  });

  it("/diagnostics/voice shows them for the last attempt", () => {
    const rows = Object.fromEntries(
      captureDetailRows({
        constraintsRequested: "browser-default",
        constraintsSource: "config",
        trackSettings: pickTrackSettings(SETTINGS as MediaTrackSettings),
        recorderMimeType: "audio/webm;codecs=opus",
        mimeRequested: "audio/webm;codecs=opus",
        recordingMode: "single_blob",
        chunkCount: 1,
        bytes: 8,
        durationMs: 10,
        mimeSent: "audio/webm;codecs=opus",
      } as unknown as VoiceCaptureDiagnostics),
    );
    expect(rows).toMatchObject({
      "Constraints requested": '"browser-default"',
      "Applied by the browser": "ec=on ns=on agc=on 48000 Hz 1 ch",
      "  noise suppression": "on",
      "  sample rate": "48000 Hz",
      "MediaRecorder.mimeType": "audio/webm;codecs=opus",
      Recording: "single_blob (1 chunk)",
    });
  });

  it("the sweep records them per recording; its CSV adds the columns only on request", async () => {
    const pcm = new Float32Array(32000);
    for (let i = 0; i < 6400; i++) pcm[9600 + i] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / 16000);
    const rows = await runSweepPrompt("letters", 0, [sttConfigByName("safe-default")!], {
      record: async () => ({
        pcm,
        sampleRate: 16000,
        capture: {
          constraintsRequested: "browser-default",
          trackSettings: pickTrackSettings({ echoCancellation: true, noiseSuppression: false, autoGainControl: true, sampleRate: 48000, channelCount: 1 }),
          recorderMimeType: "audio/webm;codecs=opus",
          recordingMode: "single_blob",
          chunkCount: 1,
        },
      }),
      transcribe: async () => ({ transcript: "A", errorCategory: null }),
    });
    expect(rows[0]).toMatchObject({
      micRequested: '"browser-default"',
      micApplied: "ec=on ns=off agc=on 48000 Hz 1 ch",
      recorderMimeType: "audio/webm;codecs=opus",
      recordingMode: "single_blob (1 chunk)",
    });
    const header = rowsToCsv(rows, true, true).split("\n")[0];
    expect(header.endsWith("," + DEBUG_CSV_COLUMNS.join(","))).toBe(true);
    expect(rowsToCsv(rows).split("\n")[0].split(",")).not.toContain("micApplied");
  });
});


// ---------------------------------------------------------------- D2
describe("D2 diagnostics-only microphone processing switch", () => {
  it("presets: the default is production's; the combinations are explicit", () => {
    expect(CONSTRAINT_PRESETS[0]).toEqual({ id: "default", label: "As production (default)", constraints: null });
    expect(Object.fromEntries(CONSTRAINT_PRESETS.map((p) => [p.id, p.constraints]))).toEqual({
      default: null,
      "ns-off": { noiseSuppression: false },
      "agc-off": { autoGainControl: false },
      "ns-agc-off": { noiseSuppression: false, autoGainControl: false },
      "all-off": { noiseSuppression: false, autoGainControl: false, echoCancellation: false },
      "all-on": { noiseSuppression: true, autoGainControl: true, echoCancellation: true },
    });
    expect(constraintPreset("nonsense").id).toBe("default");
    expect(constraintPreset(undefined).id).toBe("default");
  });

  it("an override is used for that one recording and recorded as such; without one nothing changes", async () => {
    const mic = await recorderHook();
    fake.settings = { ...SETTINGS, noiseSuppression: false, autoGainControl: false };
    await act(async () => {
      await mic().record({ constraints: { noiseSuppression: false, autoGainControl: false } });
    });
    expect(fake.constraints.at(-1)).toEqual({ audio: { noiseSuppression: false, autoGainControl: false } });
    expect(mic().lastCapture()).toMatchObject({
      constraintsRequested: { noiseSuppression: false, autoGainControl: false },
      constraintsSource: "diagnostics",
      trackSettings: { noiseSuppression: false, autoGainControl: false },
    });
    await act(async () => {
      await mic().record();
    });
    expect(fake.constraints.at(-1)).toEqual({ audio: true });
    expect(mic().lastCapture()).toMatchObject({ constraintsRequested: "browser-default", constraintsSource: "config" });
    await act(async () => {
      await mic().record({ constraints: null });
    });
    expect(fake.constraints.at(-1)).toEqual({ audio: true });
  });

  it("no learner screen passes options: Reading and Math still call record() with nothing", async () => {
    const { readFileSync } = await import("node:fs");
    for (const file of ["src/routes/reading.tsx", "src/routes/math.tsx"]) {
      const src = readFileSync(file, "utf8");
      expect(src, file).toMatch(/voice\.record\(\)/);
      expect(src, file).not.toMatch(/voice\.record\(\s*\{/);
    }
  });

  it("the sweep can compare noise suppression + auto gain off on its own recording", async () => {
    const { audioConstraints, micKey, DEFAULT_STT_CONFIG_NAME } = await import("../src/modules/voiceTutor/sttConfig");
    const c = sttConfigByName("mic-ns-agc-off")!;
    expect(audioConstraints(c)).toEqual({ autoGainControl: false, noiseSuppression: false, echoCancellation: true });
    expect(micKey(c)).not.toBe(micKey(sttConfigByName("safe-default")!));
    expect(DEFAULT_STT_CONFIG_NAME).toBe("safe-default");
  });
});
