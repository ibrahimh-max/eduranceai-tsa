import { describe, expect, it, vi } from "vitest";

// Silero is mocked: these tests check OUR use of it (options, region, fallback),
// not the model. The real model is exercised in a browser (docs/STT_RELIABILITY.md).
const vadMock = vi.hoisted(() => ({
  mode: "ok" as "ok" | "throw",
  segments: [] as Array<{ start: number; end: number }>,
  lastOptions: null as Record<string, unknown> | null,
}));
vi.mock("@ricky0123/vad-web", () => ({
  NonRealTimeVAD: {
    new: async (options: Record<string, unknown>) => {
      vadMock.lastOptions = options;
      if (vadMock.mode === "throw") throw new Error("wasm failed");
      return {
        async *run() {
          for (const s of vadMock.segments) yield { audio: new Float32Array(1), ...s };
        },
      };
    },
  },
}));

import { createEndpointer, ENDPOINT } from "../src/modules/voiceTutor/endpointing";
import {
  CLIP,
  isTooQuiet,
  noiseFloorOf,
  prepareClipForStt,
  processPcm,
  frameRmsList,
} from "../src/modules/voiceTutor/clipProcessing";
import { signalRms } from "../src/modules/voiceTutor/audioSignal";
import { regionFromSegments, SILERO } from "../src/modules/voiceTutor/sileroVad";
import { segmentForConfig } from "../src/modules/voiceTutor/sweep/segmenters";
import {
  STT_CONFIGS,
  audioConstraints,
  micKey,
  sttConfigByName,
} from "../src/modules/voiceTutor/sttConfig";
import { listenIssueFor, LISTEN_ISSUE_COPY } from "../src/modules/voiceTutor/listenIssue";

let seed = 11;
const rand = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647 - 0.5;
};
type Seg = { ms: number; amp: number; noise?: number };
function synth(sampleRate: number, segs: Seg[]): Float32Array {
  const total = segs.reduce((n, s) => n + Math.round((s.ms * sampleRate) / 1000), 0);
  const out = new Float32Array(total);
  let i = 0;
  for (const s of segs) {
    const n = Math.round((s.ms * sampleRate) / 1000);
    for (let k = 0; k < n; k++, i++) {
      out[i] = s.amp * Math.sin((2 * Math.PI * 220 * i) / sampleRate) + (s.noise ?? 0) * rand() * 2;
    }
  }
  return out;
}
function runEndpointer(pcm: Float32Array, sampleRate = 48000) {
  const ep = createEndpointer();
  const frame = Math.round((sampleRate * ENDPOINT.frameMs) / 1000);
  let t = 0;
  for (let i = 0; i + frame <= pcm.length; i += frame) {
    t += ENDPOINT.frameMs;
    const reason = ep.push(signalRms(pcm.subarray(i, i + frame)), t);
    if (reason) return { reason, at: t, start: ep.state.speechStartMs };
  }
  return { reason: null, at: t, start: ep.state.speechStartMs };
}
/** A faithful copy of the endpointer as shipped in c3d6f72 (fixed 0.005
 *  minimum, floor = quietest frame so far, the onset level also ends speech),
 *  so the tests show each preview failure reproduces before the fix. */
function oldEndpointer(pcm: Float32Array, sampleRate = 48000) {
  const frame = Math.round((sampleRate * 30) / 1000);
  let floor: number | null = null;
  let threshold = 0.005;
  let run = 0;
  let start: number | null = null;
  let lastVoiced: number | null = null;
  let t = 0;
  for (let i = 0; i + frame <= pcm.length; i += frame) {
    t += 30;
    const level = signalRms(pcm.subarray(i, i + frame));
    if (start === null) {
      floor = floor === null ? level : Math.min(floor, level);
      threshold = Math.max(0.005, Math.min(0.02, floor * 3));
      if (level >= threshold) {
        run++;
        if (run >= 2) {
          start = t - 30;
          lastVoiced = t;
        }
      } else run = 0;
    } else if (level >= threshold) lastVoiced = t;
    if (t >= 4000) return { reason: "max_duration", start };
    if (lastVoiced !== null && t - lastVoiced >= 700 && t >= 800)
      return { reason: "speech_end", start };
  }
  return { reason: null, start };
}

describe("S5 loudness capture: the preview failures", () => {
  // Preview: a very quiet mic, peak RMS 0.0047-0.0080, low room noise.
  const quietMic = (sr: number) =>
    synth(sr, [
      { ms: 600, amp: 0, noise: 0.0012 },
      { ms: 400, amp: 0.0068, noise: 0.0012 }, // RMS ~0.0049
      { ms: 3500, amp: 0, noise: 0.0012 },
    ]);
  it("speech start was never detected on a very quiet mic; now it is", () => {
    expect(oldEndpointer(quietMic(48000))).toMatchObject({ reason: "max_duration", start: null });
    const now = runEndpointer(quietMic(48000));
    expect(now.reason).toBe("speech_end");
    expect(now.start).toBeGreaterThanOrEqual(570);
  });

  // Preview: speech end never detected. Reproduced as a quiet room whose noise
  // rises after the word (auto gain pumping it up) above the old fixed level.
  const noisyRoom = (sr: number) =>
    synth(sr, [
      { ms: 500, amp: 0, noise: 0.0015 },
      { ms: 400, amp: 0.15, noise: 0.0015 },
      { ms: 3600, amp: 0, noise: 0.011 }, // RMS ~0.0064, above the old 0.005
    ]);
  it("speech end was never detected in a noisy room; now it is", () => {
    expect(oldEndpointer(noisyRoom(48000)).reason).toBe("max_duration");
    const now = runEndpointer(noisyRoom(48000));
    expect(now.reason).toBe("speech_end");
  });

  it("the long noisy tail is not sent as speech either (offline region)", () => {
    const out = processPcm(noisyRoom(16000), 16000);
    expect(out.tooQuiet).toBe(false);
    expect(out.outputMs).toBeLessThan(1200); // the word plus pre/post-roll, not 3.6 s of noise
  });

  it("noise floor is measured from the first ~350 ms (median), not the whole clip", () => {
    const steady = synth(16000, [{ ms: 2500, amp: 0, noise: 0.011 }]);
    const floor = noiseFloorOf(frameRmsList(steady, 16000).rms);
    expect(floor).toBeGreaterThan(0.004);
    expect(floor).toBeLessThan(0.009);
    // Speech in the very first moments cannot inflate it.
    const early = frameRmsList(
      synth(16000, [
        { ms: 300, amp: 0.2 },
        { ms: 2000, amp: 0, noise: 0.002 },
      ]),
      16000,
    ).rms;
    expect(noiseFloorOf(early)).toBeLessThan(0.002);
  });

  // Preview: gain x8 applied to near-noise.
  it("speech too close to the noise floor is not sent (too quiet), never amplified", () => {
    const nearNoise = synth(16000, [
      { ms: 600, amp: 0, noise: 0.007 },
      { ms: 400, amp: 0.004, noise: 0.007 },
      { ms: 1500, amp: 0, noise: 0.007 },
    ]);
    const out = processPcm(nearNoise, 16000);
    expect(out.tooQuiet).toBe(true);
    // A quiet but clear voice is still sent, and brought up (gain capped).
    const clear = processPcm(quietMic(16000), 16000);
    expect(clear.tooQuiet).toBe(false);
    expect(clear.gain).toBeLessThanOrEqual(CLIP.maxGain);
    expect(clear.gain).toBeGreaterThan(1);
  });

  it("the recorder's gate: too quiet is not sent; undecodable clips are never judged", async () => {
    const nearNoise = synth(16000, [
      { ms: 600, amp: 0, noise: 0.007 },
      { ms: 400, amp: 0.004, noise: 0.007 },
      { ms: 1500, amp: 0, noise: 0.007 },
    ]);
    const prepared = await prepareClipForStt(new Blob(["x"]), "audio/webm", async () => nearNoise);
    expect(isTooQuiet(prepared.processing)).toBe(true);
    const undecodable = await prepareClipForStt(new Blob(["x"]), "audio/webm", async () => {
      throw new Error("EncodingError");
    });
    expect(isTooQuiet(undecodable.processing)).toBe(false);
  });

  it("too quiet has its own friendly line and is never a wrong answer", () => {
    expect(listenIssueFor("too_quiet")).toBe("too_quiet");
    expect(LISTEN_ISSUE_COPY.too_quiet.bubble).toBe("Say it a bit louder, or come closer!");
  });
});

describe("S5 Silero VAD (mocked model)", () => {
  const raw = {
    pcm: synth(16000, [
      { ms: 800, amp: 0, noise: 0.001 },
      { ms: 400, amp: 0.15 },
      { ms: 1800, amp: 0, noise: 0.001 },
    ]),
    sampleRate: 16000,
  };

  it("uses the installed version's option names and the starting values", async () => {
    vadMock.mode = "ok";
    vadMock.segments = [{ start: 768, end: 1248 }];
    const out = await segmentForConfig(raw, sttConfigByName("silero-400")!);
    expect(vadMock.lastOptions).toMatchObject({
      positiveSpeechThreshold: 0.35,
      negativeSpeechThreshold: 0.25,
      minSpeechMs: 96, // one legacy-model frame (1536 samples at 16 kHz)
      redemptionMs: 400,
      modelURL: "/vad/silero_vad_legacy.onnx",
    });
    expect(out.stopReason).toBe("silero_speech (400 ms)");
    expect(out.pcm).not.toBeNull();
    await segmentForConfig(raw, sttConfigByName("silero-700")!);
    expect(vadMock.lastOptions?.redemptionMs).toBe(700);
  });

  it("falls back to the loudness segmenter when Silero fails to load or throws", async () => {
    vadMock.mode = "throw";
    const out = await segmentForConfig(raw, sttConfigByName("silero-700")!);
    expect(out.stopReason).toContain("[silero failed: wasm failed]");
    expect(out.pcm).not.toBeNull(); // loudness still found the speech
    const prepared = await prepareClipForStt(
      new Blob(["x"]),
      "audio/webm",
      async () => raw.pcm,
      CLIP,
      async () => {
        throw new Error("vad_load_timeout");
      },
    );
    expect(prepared.mimeType).toBe("audio/wav");
    expect(prepared.processing.segmenter).toBe("loudness (silero failed: vad_load_timeout)");
  });

  it("no segment from Silero means no speech: too quiet, not sent", async () => {
    vadMock.mode = "ok";
    vadMock.segments = [];
    const out = await segmentForConfig(raw, sttConfigByName("silero-700")!);
    expect(out).toMatchObject({ pcm: null, failureClass: "too_quiet" });
  });

  it("segments become one region from the first start to the last end", () => {
    const r = regionFromSegments(
      [
        { start: 800, end: 960 },
        { start: 1056, end: 1200 },
      ],
      raw.pcm,
      16000,
    )!;
    expect(r.start).toBe(12800);
    expect(r.end).toBe(19200);
    expect(regionFromSegments([], raw.pcm, 16000)).toBeNull();
    expect(SILERO.assetBase).toBe("/vad/");
  });
});

describe("S5 configurations", () => {
  it("microphone settings are explicit getUserMedia constraints and need their own recording", () => {
    const off = sttConfigByName("mic-all-off")!;
    expect(audioConstraints(off)).toEqual({
      autoGainControl: false,
      noiseSuppression: false,
      echoCancellation: false,
    });
    expect(audioConstraints(sttConfigByName("safe-default")!)).toBe(true);
    expect(micKey(off)).not.toBe(micKey(sttConfigByName("safe-default")!));
    // No configuration relies on a sampleRate constraint.
    for (const c of STT_CONFIGS)
      expect(JSON.stringify(audioConstraints(c))).not.toContain("sampleRate");
  });
  it("the model comparison and Silero experiments exist but are not the default", () => {
    expect(sttConfigByName("model-v3")?.model).toBe("whisper-large-v3");
    expect(sttConfigByName("silero-400")?.capture).toBe("silero");
    expect(STT_CONFIGS[0]).toMatchObject({
      name: "safe-default",
      capture: "loudness",
      sendHint: false,
      mic: null,
    });
  });
});

describe("S5 Silero segment end excludes the end-of-speech delay", () => {
  it("a segment closed by silence has the delay taken off; one open at the clip end is kept", async () => {
    const { trimRedemption } = await import("../src/modules/voiceTutor/sileroVad");
    // Measured in a browser: a 250-750 ms tone, 700 ms delay -> 288-1440 ms.
    expect(trimRedemption([{ start: 288, end: 1440 }], 2000, 700)).toEqual([
      { start: 288, end: 740 },
    ]);
    expect(trimRedemption([{ start: 1800, end: 2000 }], 2000, 700)).toEqual([
      { start: 1800, end: 2000 },
    ]);
    // Never shorter than one frame.
    expect(trimRedemption([{ start: 500, end: 900 }], 3000, 700)).toEqual([
      { start: 500, end: 596 },
    ]);
  });
});
