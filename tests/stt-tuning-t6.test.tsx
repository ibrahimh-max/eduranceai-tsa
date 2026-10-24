// T6: device class from coarse hints only, and the audio/mp4 and webm
// recorder paths both reaching the same 16 kHz WAV conversion (mocked
// MediaRecorder and decoder; the real recorder hook and processing).
import { act, create } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deviceClass, inspectAudioHeader } from "../src/modules/voiceTutor/captureDebug";
import { useMicRecorder, type RecordedClip } from "../src/modules/voiceTutor/useMicRecorder";
import { buildVoiceAttemptTelemetry } from "../src/modules/voiceTutor/voiceTelemetry";

const win = (o: { coarse?: boolean | null; w?: number; h?: number }) => ({
  matchMedia: o.coarse === null || o.coarse === undefined ? undefined : () => ({ matches: o.coarse as boolean }),
  screen: { width: o.w ?? 1440, height: o.h ?? 900 },
});

describe("T6 device class", () => {
  it.each([
    ["a phone that says so (userAgentData.mobile)", { userAgentData: { mobile: true } }, win({ coarse: true, w: 390, h: 844 }), "mobile"],
    ["an iPhone (no userAgentData): touch-first, short side 390", { maxTouchPoints: 5 }, win({ coarse: true, w: 390, h: 844 }), "mobile"],
    ["an iPad (reports a desktop browser): touch-first, short side 820", { maxTouchPoints: 5 }, win({ coarse: true, w: 820, h: 1180 }), "tablet"],
    ["an Android tablet (mobile: false)", { userAgentData: { mobile: false }, maxTouchPoints: 10 }, win({ coarse: true, w: 800, h: 1280 }), "tablet"],
    ["a laptop", { userAgentData: { mobile: false }, maxTouchPoints: 0 }, win({ coarse: false }), "desktop"],
    ["a touch-screen laptop (fine pointer first)", { maxTouchPoints: 10 }, win({ coarse: false }), "desktop"],
    ["no matchMedia: touch points decide", { maxTouchPoints: 5 }, win({ w: 375, h: 667 }), "mobile"],
  ])("%s -> %s", (_name, nav, w, expected) => {
    expect(deviceClass({ navigator: nav, window: w })).toBe(expected);
  });
  it("no browser at all: unknown", () => {
    expect(deviceClass({ navigator: null, window: null })).toBe("unknown");
    expect(deviceClass({ navigator: { maxTouchPoints: 5 }, window: { matchMedia: () => ({ matches: true }) } })).toBe("unknown");
  });
  it("only the class reaches telemetry: no user-agent text, no device id in the new field", () => {
    const t = buildVoiceAttemptTelemetry({
      itemId: "letter-a",
      expectedAnswer: "A",
      capture: { deviceClass: "tablet", peakRms: 0.1 } as never,
      transcription: { transcript: "A", errorCategory: null },
      matched: true,
    });
    expect(t.deviceClass).toBe("tablet");
    expect(["mobile", "tablet", "desktop", "unknown"]).toContain(t.deviceClass);
  });
});

// ---------------------------------------------------------------- both recorder paths
const fake = { decodedBytes: [] as number[], startArgs: [] as unknown[][], supported: (t: string) => t.startsWith("audio/webm") };

class FakeRecorder {
  static isTypeSupported = (t: string) => fake.supported(t);
  state = "inactive";
  mimeType: string;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  constructor(_s: unknown, opts?: { mimeType?: string }) {
    this.mimeType = opts?.mimeType ?? "audio/webm";
  }
  start(...args: unknown[]) {
    fake.startArgs.push(args);
    this.state = "recording";
    setTimeout(() => this.stop(), 10);
  }
  stop() {
    if (this.state === "inactive") return;
    this.state = "inactive";
    const header = this.mimeType.startsWith("audio/mp4")
      ? [0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d] // ....ftypisom
      : [0x1a, 0x45, 0xdf, 0xa3]; // EBML
    this.ondataavailable?.({ data: new Blob([new Uint8Array([...header, 9, 9, 9, 9])], { type: this.mimeType }) });
    this.onstop?.();
  }
}

/** The browser decoder, faked: every container decodes to the same speech. */
class FakeOfflineAudioContext {
  constructor(public channels: number, public length: number, public sampleRate: number) {}
  async decodeAudioData(buf: ArrayBuffer) {
    fake.decodedBytes.push(buf.byteLength);
    const pcm = new Float32Array(32000);
    for (let i = 0; i < 6400; i++) pcm[12800 + i] = 0.3 * Math.sin((2 * Math.PI * 220 * i) / 16000);
    return { numberOfChannels: 1, sampleRate: 16000, getChannelData: () => pcm };
  }
}

beforeEach(() => {
  fake.decodedBytes = [];
  fake.startArgs = [];
  vi.spyOn(console, "debug").mockImplementation(() => {});
  const track = { enabled: true, muted: false, readyState: "live", stop: () => {}, getSettings: () => ({ sampleRate: 48000, channelCount: 1 }) };
  (globalThis as any).window = Object.assign(globalThis.window ?? {}, {
    isSecureContext: true,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  });
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  vi.stubGlobal("OfflineAudioContext", FakeOfflineAudioContext);
  Object.defineProperty(globalThis.navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: vi.fn(async () => ({ getAudioTracks: () => [track], getTracks: () => [track] })) },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (globalThis.navigator as any).mediaDevices;
});

async function recordWith(supported: (t: string) => boolean) {
  fake.supported = supported;
  let api!: ReturnType<typeof useMicRecorder>;
  function Probe() {
    api = useMicRecorder();
    return null;
  }
  await act(async () => {
    create(<Probe />);
  });
  let clip: RecordedClip | null = null;
  await act(async () => {
    clip = await api.record();
  });
  return { clip: clip!, capture: api.lastCapture()! };
}

describe("T6 the audio/mp4 and webm recorder paths reach the same WAV conversion", () => {
  it("both are decoded, trimmed, converted to the same 16 kHz mono 16-bit WAV", async () => {
    const mp4 = await recordWith((t) => t === "audio/mp4");
    const webm = await recordWith((t) => t.startsWith("audio/webm"));
    expect(mp4.capture.recorderMimeType).toBe("audio/mp4");
    expect(webm.capture.recorderMimeType).toBe("audio/webm;codecs=opus");
    expect(fake.decodedBytes).toHaveLength(2); // both went through the decoder
    for (const { clip } of [mp4, webm]) {
      expect(clip.mimeType).toBe("audio/wav");
      expect(clip.processing).toMatchObject({ applied: true, sampleRate: 16000, fallbackReason: null });
    }
    expect(mp4.clip.processing!.originalMimeType).toBe("audio/mp4");
    expect(webm.clip.processing!.originalMimeType).toBe("audio/webm;codecs=opus");
    const [a, b] = await Promise.all([mp4.clip.blob.arrayBuffer(), webm.clip.blob.arrayBuffer()]);
    expect(inspectAudioHeader(new Uint8Array(a))).toMatchObject({ container: "wav", sampleRate: 16000, channels: 1, bitDepth: 16, dataLengthMatches: true });
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true); // byte-identical WAV from identical audio
  });
});
