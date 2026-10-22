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

// ---------------------------------------------------------------- D3
import {
  analyseClip,
  clipFileName,
  describeHeader,
  describeTrim,
  inspectAudioHeader,
  pcmStats,
  trimSummary,
  wavSamples,
} from "../src/modules/voiceTutor/captureDebug";
import { clipAnalysisRows } from "../src/modules/voiceTutor/CaptureDetails";

function wavBytes(samples: number[], { rate = 16000, channels = 1, bits = 16, declared }: { rate?: number; channels?: number; bits?: number; declared?: number } = {}) {
  const data = samples.length * 2;
  const b = Buffer.alloc(44 + data);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + data, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(channels, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * channels * (bits / 8), 28);
  b.writeUInt16LE(channels * (bits / 8), 32);
  b.writeUInt16LE(bits, 34);
  b.write("data", 36);
  b.writeUInt32LE(declared ?? data, 40);
  samples.forEach((s, i) => b.writeInt16LE(Math.round(s * 32767), 44 + i * 2));
  return new Uint8Array(b);
}
const tone = (n: number, amp: number) => Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * 220 * i) / 16000));

describe("D3 header check", () => {
  it("WAV: sample rate, channels, bit depth, declared vs actual data length, duration", () => {
    const h = inspectAudioHeader(wavBytes(tone(6400, 0.3)));
    expect(h).toMatchObject({
      container: "wav",
      sampleRate: 16000,
      channels: 1,
      bitDepth: 16,
      formatCode: 1,
      declaredDataBytes: 12800,
      actualDataBytes: 12800,
      dataLengthMatches: true,
      durationMs: 400,
      notes: [],
    });
    expect(describeHeader(h)).toBe("wav 16000 Hz 1 ch 16-bit PCM data 12800/12800 bytes (ok) 400 ms");
  });

  it("WAV: a truncated or mis-declared data chunk is flagged", () => {
    const bad = inspectAudioHeader(wavBytes(tone(1000, 0.3), { declared: 4000 }));
    expect(bad).toMatchObject({ declaredDataBytes: 4000, actualDataBytes: 2000, dataLengthMatches: false });
    expect(describeHeader(bad)).toContain("MISMATCH");
    const cut = wavBytes(tone(1000, 0.3)).subarray(0, 1044);
    expect(inspectAudioHeader(cut)).toMatchObject({ dataLengthMatches: false, actualDataBytes: 1000 });
    expect(inspectAudioHeader(cut).notes[0]).toMatch(/RIFF size says 2044 bytes, file has 1044/);
  });

  it("WebM: sampling frequency, channels, bit depth and the live segment size", () => {
    const f64 = Buffer.alloc(8);
    f64.writeDoubleBE(48000);
    const webm = new Uint8Array([
      0x1a, 0x45, 0xdf, 0xa3, 0x84, 0x42, 0x82, 0x84, 0x77,
      0x18, 0x53, 0x80, 0x67, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,
      0xb5, 0x88, ...f64,
      0x9f, 0x81, 0x01,
      0x62, 0x64, 0x81, 0x20,
    ]);
    const h = inspectAudioHeader(webm);
    expect(h).toMatchObject({ container: "webm", sampleRate: 48000, channels: 1, bitDepth: 32, declaredDataBytes: null });
    expect(h.notes.join(" ")).toContain("segment size unknown");
  });

  it("Ogg Opus: channels and input sample rate from OpusHead; MP4 and unknown are named", () => {
    const ogg = Buffer.alloc(64);
    ogg.write("OggS", 0);
    ogg.write("OpusHead", 28);
    ogg[36] = 1;
    ogg[37] = 2;
    ogg.writeUInt32LE(48000, 40);
    expect(inspectAudioHeader(new Uint8Array(ogg))).toMatchObject({ container: "ogg", channels: 2, sampleRate: 48000 });
    const mp4 = Buffer.alloc(16);
    mp4.write("ftypM4A ", 4);
    expect(inspectAudioHeader(new Uint8Array(mp4)).container).toBe("mp4");
    expect(inspectAudioHeader(new Uint8Array([1, 2, 3])).container).toBe("unknown");
  });
});

describe("D3 level, trim and the clip analysis", () => {
  it("duration, peak sample, overall RMS and loudest 20 ms frame", () => {
    const pcm = new Float32Array(16000);
    for (let i = 0; i < 3200; i++) pcm[i] = 0.5;
    expect(pcmStats(pcm, 16000)).toEqual({ durationMs: 1000, peak: 0.5, rms: 0.2236, peakFrameRms: 0.5 });
    const back = wavSamples(wavBytes(tone(320, 0.25)))!;
    expect(back.sampleRate).toBe(16000);
    expect(back.pcm.length).toBe(320);
    expect(Math.max(...back.pcm)).toBeCloseTo(0.25, 2);
  });

  it("trim: trimmed / not trimmed / original sent", () => {
    const processed = { applied: true, leadTrimmedMs: 600, tailTrimmedMs: 900, inputMs: 4500, outputMs: 1300, segmenter: "loudness", gain: 2.5 };
    expect(trimSummary(processed)).toMatchObject({ trimmed: true, processed: true });
    expect(describeTrim(trimSummary(processed))).toBe("TRIMMED: 4500 ms -> 1300 ms (lead 600 ms, tail 900 ms), segmenter loudness, gain x2.5");
    expect(describeTrim(trimSummary({ ...processed, leadTrimmedMs: 0, tailTrimmedMs: 0 }))).toMatch(/^not trimmed/);
    expect(describeTrim(trimSummary({ ...processed, applied: false }))).toBe("not processed: the original recording was sent");
    expect(describeTrim(trimSummary(null))).toBe("unknown");
  });

  it("analyses a WAV from its samples, a compressed clip by decoding it, and survives a decode failure", async () => {
    const wav = await analyseClip(new Blob([wavBytes(tone(6400, 0.3))]), "audio/wav", null);
    expect(wav).toMatchObject({ bytes: 12844, statsSource: "wav", header: { container: "wav", sampleRate: 16000 } });
    expect(wav.stats!.peak).toBeCloseTo(0.3, 2);
    const webm = new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0])]);
    const decoded = await analyseClip(webm, "audio/webm", null, async () => new Float32Array(8000).fill(0.1));
    expect(decoded.statsSource).toBe("decoded");
    expect(decoded.stats).toMatchObject({ durationMs: 500 });
    expect(decoded.stats!.peak).toBeCloseTo(0.1, 4);
    const failed = await analyseClip(webm, "audio/webm", null, async () => {
      throw new Error("no decoder");
    });
    expect(failed).toMatchObject({ statsSource: null, stats: null, header: { container: "webm" } });
    const rows = Object.fromEntries(clipAnalysisRows(wav, decoded));
    expect(rows["Sent clip: header check"]).toContain("16000 Hz 1 ch 16-bit PCM");
    expect(rows["Original recording: duration, peak, RMS"]).toContain("(decoded)");
  });

  it("file names follow the type", () => {
    expect(clipFileName("audio/wav", "sent 2026")).toBe("sent-2026.wav");
    expect(clipFileName("audio/webm;codecs=opus", "original")).toBe("original.webm");
    expect(clipFileName("audio/ogg;codecs=opus", "x")).toBe("x.ogg");
    expect(clipFileName("audio/mp4", "x")).toBe("x.m4a");
  });
});

describe("D3 the exact clip, in memory only", () => {
  it("the recorder returns the original recording only when diagnostics ask for it", async () => {
    const mic = await recorderHook();
    let plain: RecordedClip | null = null;
    let kept: RecordedClip | null = null;
    await act(async () => {
      plain = await mic().record();
    });
    await act(async () => {
      kept = await mic().record({ keepOriginal: true });
    });
    expect(plain!.originalBlob).toBeUndefined();
    expect(kept!.originalBlob).toBeInstanceOf(Blob);
    expect(kept!.originalBlob!.size).toBe(8);
    expect(fake.constraints.at(-1)).toEqual({ audio: true });
  });

  it("each sweep row keeps the exact WAV it sent (the same bytes as the request) and describes it; the CSV never holds audio", async () => {
    const pcm = new Float32Array(32000);
    for (let i = 0; i < 6400; i++) pcm[9600 + i] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / 16000);
    const sent: string[] = [];
    const original = new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3])], { type: "audio/webm" });
    const rows = await runSweepPrompt("letters", 0, [sttConfigByName("safe-default")!], {
      record: async () => ({
        pcm,
        sampleRate: 16000,
        capture: { constraintsRequested: "browser-default", trackSettings: null, recorderMimeType: "audio/webm", recordingMode: "single_blob", chunkCount: 1, originalBlob: original },
      }),
      transcribe: async (r) => {
        sent.push(r.audioBase64);
        return { transcript: "A", errorCategory: null };
      },
    });
    const r = rows[0];
    expect(r.sentClip).toBeInstanceOf(Blob);
    expect(Buffer.from(await r.sentClip!.arrayBuffer()).toString("base64")).toBe(sent[0]);
    expect(r.originalClip).toBe(original);
    expect(r.clipHeader).toMatch(/^wav 16000 Hz 1 ch 16-bit PCM data \d+\/\d+ bytes \(ok\)/);
    expect(r.clipStats).toMatch(/ms, peak 0\.\d+, RMS 0\.\d+, loudest 20 ms 0\.\d+/);
    expect(r.vadTrimmed).toMatch(/^trimmed 2000 -> \d+ ms \(speech_found\)/);
    const csv = rowsToCsv(rows, true, true);
    expect(csv).not.toContain("[object Blob]");
    expect(csv).toContain("clipHeader,clipStats,vadTrimmed");
  });
});

// ---------------------------------------------------------------- D4
import { runTranscription } from "../src/lib/readingSpeech.functions";
import { scorerVerdict } from "../src/modules/voiceTutor/voiceTelemetry";
import { providerRows } from "../src/modules/voiceTutor/CaptureDetails";
import { evaluateSpeech } from "../src/modules/reading/speechEvidence";
import { getReadingItemById } from "../src/modules/reading";

const DG_KEY = "0123456789abcdef0123456789abcdef01234567";
const GROQ_KEY = "gsk_TEST_GROQ_SECRET_DO_NOT_LOG";
const WAV_B64 = Buffer.from(wavBytes(tone(6400, 0.3))).toString("base64");

describe("D4 server: exactly what was asked, and the provider's own text", () => {
  let log: ReturnType<typeof vi.spyOn>;
  let err: ReturnType<typeof vi.spyOn>;
  const logged = () => [...log.mock.calls, ...err.mock.calls].flat().join("\n");
  beforeEach(() => {
    log = vi.spyOn(console, "log").mockImplementation(() => {});
    err = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    for (const k of ["DEEPGRAM_API_KEY", "GROQ_API_KEY", "STT_PROVIDER"]) delete process.env[k];
  });

  it("Deepgram: the query string exactly as sent (no key), the Content-Type, the untrimmed text; the text is never logged", async () => {
    process.env.DEEPGRAM_API_KEY = DG_KEY;
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ results: { channels: [{ alternatives: [{ transcript: " okay. ", confidence: 0.97 }] }] } }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const r = await runTranscription({ audioBase64: WAV_B64, mimeType: "audio/wav", itemKind: "letter" } as never);
    const sentUrl = String(fetchMock.mock.calls[0][0]);
    expect(r.diagnostics!.providerQuery).toBe(sentUrl.split("?")[1]);
    expect(r.diagnostics!.providerQuery).toMatch(/^model=nova-2&language=en-IN&smart_format=false&punctuate=false&numerals=false&mip_opt_out=true&keywords=/);
    expect(r.diagnostics!.providerQuery).not.toContain(DG_KEY);
    expect(r.diagnostics).toMatchObject({ contentTypeSent: "audio/wav", providerTranscript: " okay. " });
    expect(r.transcript).toBe("okay.");
    expect(logged()).not.toContain("okay");
    expect(logged()).not.toContain(DG_KEY);
    expect(JSON.parse(String(log.mock.calls[0][1]))).toMatchObject({ providerQuery: r.diagnostics!.providerQuery, contentTypeSent: "audio/wav" });
  });

  it("Deepgram: an empty reply is recorded as empty text (\"\"), not as missing", async () => {
    process.env.DEEPGRAM_API_KEY = DG_KEY;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ results: { channels: [{ alternatives: [{ transcript: "" }] }] } }), { status: 200 })));
    const r = await runTranscription({ audioBase64: WAV_B64, mimeType: "audio/wav" } as never);
    expect(r).toMatchObject({ errorCategory: "empty_transcript", diagnostics: { providerTranscript: "" } });
  });

  it("Groq: the form fields (the prompt only by its length), the Content-Type, and the text even when the guard drops it", async () => {
    process.env.GROQ_API_KEY = GROQ_KEY;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ text: " Thank you. ", segments: [{ no_speech_prob: 0.9, avg_logprob: -1.5 }] }), { status: 200 })),
    );
    const r = await runTranscription({ audioBase64: WAV_B64, mimeType: "audio/wav", hint: "A. B. C. The letter A." } as never);
    expect(r.errorCategory).toBe("no_speech_guard"); // our guard rejected it...
    expect(r.diagnostics).toMatchObject({
      providerQuery: "model=whisper-large-v3-turbo&response_format=verbose_json&language=en&temperature=0&prompt=<22 chars>",
      contentTypeSent: "audio/wav (multipart file attempt.wav)",
      providerTranscript: " Thank you. ", // ...but this is what Whisper heard
    });
    expect(logged()).not.toContain("The letter A");
    expect(logged()).not.toContain("Thank you");
  });
});

describe("D4 scorer decision and reason", () => {
  const STRONG = { noSpeechProb: null, avgLogprob: null, peakRms: 0.2, durationMs: 2000 };
  const letter = (l: string) => getReadingItemById(`letter-${l.toLowerCase()}`)!;
  it("accepted / wrong / not_heard / technical, with the reason", () => {
    expect(scorerVerdict(evaluateSpeech(letter("B"), "bee", STRONG), null)).toEqual({ decision: "accepted", reason: "match" });
    expect(scorerVerdict(evaluateSpeech(letter("K"), "Okay", STRONG), null)).toEqual({ decision: "wrong", reason: "mismatch" });
    expect(scorerVerdict(evaluateSpeech(letter("O"), "two", STRONG), null)).toEqual({ decision: "wrong", reason: 'mismatch (experimental alias "two" is off)' });
    expect(scorerVerdict(evaluateSpeech(letter("O"), "two", STRONG, { experimentalAliases: true }), null)).toEqual({ decision: "accepted", reason: "experimental_alias:two" });
    expect(scorerVerdict(evaluateSpeech(letter("K"), "okay K", STRONG), null)).toEqual({ decision: "not_heard", reason: "not_whole_answer" });
    expect(scorerVerdict(evaluateSpeech(letter("B"), "A B C", STRONG), null)).toEqual({ decision: "not_heard", reason: "hint_echo" });
    expect(scorerVerdict(evaluateSpeech(letter("A"), null, STRONG), "empty_transcript")).toEqual({ decision: "not_heard", reason: "empty_transcript" });
    expect(scorerVerdict(evaluateSpeech(letter("A"), null, STRONG), "no_speech_guard")).toEqual({ decision: "not_heard", reason: "no_speech_guard" });
    expect(scorerVerdict(evaluateSpeech(letter("A"), null, STRONG), "upstream_rejected")).toEqual({ decision: "technical", reason: "upstream_rejected" });
  });

  it("telemetry separates what the provider heard from what the scorer decided", () => {
    const t = buildVoiceAttemptTelemetry({
      itemId: "letter-k",
      expectedAnswer: "K",
      capture: null,
      transcription: {
        transcript: "okay K",
        errorCategory: null,
        diagnostics: { provider: "deepgram", providerQuery: "model=nova-2&language=en-IN", contentTypeSent: "audio/wav", providerTranscript: "okay K" } as never,
      },
      notHeard: { filler: null, weakSignals: [], reason: "not_whole_answer" },
      scorer: { decision: "not_heard", reason: "not_whole_answer" },
    });
    expect(t).toMatchObject({
      providerQuery: "model=nova-2&language=en-IN",
      contentTypeSent: "audio/wav",
      providerTranscript: "okay K",
      scorerDecision: "not_heard",
      scorerReason: "not_whole_answer",
    });
  });

  it("Reading and Math report the scorer's verdict with every attempt", async () => {
    const { readFileSync } = await import("node:fs");
    for (const file of ["src/routes/reading.tsx", "src/routes/math.tsx"]) {
      expect(readFileSync(file, "utf8"), file).toContain("scorer: scorerVerdict(evaluated, transcription.errorCategory),");
    }
  });

  it("/diagnostics/voice shows both side by side", () => {
    const rows = Object.fromEntries(
      providerRows(
        {
          transcript: null,
          errorCategory: "empty_transcript",
          diagnostics: { provider: "deepgram", model: "nova-2", providerStatus: 200, providerLatencyMs: 1500, providerQuery: "model=nova-2", contentTypeSent: "audio/wav", providerTranscript: "", confidence: null } as never,
        },
        { decision: "not_heard", reason: "empty_transcript" },
      ),
    );
    expect(rows).toMatchObject({
      "Provider / model": "deepgram nova-2",
      "Query sent (no key)": "model=nova-2",
      "Content-Type sent": "audio/wav",
      "Provider's own text (before scoring)": '""',
      "Server result": "empty_transcript",
      "Scorer decision": "not_heard",
      "Scorer reason": "empty_transcript",
    });
  });

  it("sweep rows and the debug CSV carry the query, content type and provider text", async () => {
    const pcm = new Float32Array(32000);
    for (let i = 0; i < 6400; i++) pcm[9600 + i] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / 16000);
    const rows = await runSweepPrompt("letters", 10, [sttConfigByName("safe-default")!], {
      record: async () => ({ pcm, sampleRate: 16000 }),
      transcribe: async () => ({
        transcript: "okay",
        errorCategory: null,
        diagnostics: { providerQuery: "model=nova-2&language=en-IN", contentTypeSent: "audio/wav", providerTranscript: "okay" } as never,
      }),
    });
    expect(rows[0]).toMatchObject({ expected: "K", verdict: "wrong", providerQuery: "model=nova-2&language=en-IN", contentTypeSent: "audio/wav", providerTranscript: "okay" });
    const [header, line] = rowsToCsv(rows, true, true).split("\n");
    expect(header.endsWith(",providerQuery,contentTypeSent,providerTranscript")).toBe(true);
    expect(line.endsWith(",model=nova-2&language=en-IN,audio/wav,okay")).toBe(true);
  });
});
