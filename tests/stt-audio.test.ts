import { describe, expect, it, vi } from "vitest";
import { ENDPOINT, createEndpointer } from "../src/modules/voiceTutor/endpointing";
import {
  CLIP,
  detectSpeechRegion,
  encodeWav,
  prepareClipForStt,
  processPcm,
  safeGain,
} from "../src/modules/voiceTutor/clipProcessing";
import { signalRms } from "../src/modules/voiceTutor/audioSignal";

// ---- synthetic audio --------------------------------------------------------
type Segment = { ms: number; amp: number; hz?: number; noise?: number };
let seed = 7;
const rand = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647 - 0.5;
};
/** Concatenated segments of a sine (speech stand-in) plus optional noise. */
function synth(sampleRate: number, segments: Segment[]): Float32Array {
  const total = segments.reduce((n, s) => n + Math.round((s.ms * sampleRate) / 1000), 0);
  const out = new Float32Array(total);
  let i = 0;
  for (const s of segments) {
    const n = Math.round((s.ms * sampleRate) / 1000);
    for (let k = 0; k < n; k++, i++) {
      const tone = s.amp * Math.sin((2 * Math.PI * (s.hz ?? 220) * i) / sampleRate);
      out[i] = tone + (s.noise ?? 0) * rand() * 2;
    }
  }
  return out;
}
const SILENCE = (ms: number): Segment => ({ ms, amp: 0 });
const QUIET = (ms: number): Segment => ({ ms, amp: 0.01 }); // RMS ~0.007
const LOUD = (ms: number): Segment => ({ ms, amp: 0.3 }); // RMS ~0.21

/** Feed a live-capture buffer to the endpointer frame by frame, as the
 *  recorder's 30 ms sampler does; returns when and why it stopped. */
function runEndpointer(pcm: Float32Array, sampleRate = 48000) {
  const ep = createEndpointer();
  const frame = Math.round((sampleRate * ENDPOINT.frameMs) / 1000);
  let t = 0;
  for (let i = 0; i + frame <= pcm.length; i += frame) {
    t += ENDPOINT.frameMs;
    const reason = ep.push(signalRms(pcm.subarray(i, i + frame)), t);
    if (reason) return { reason, at: t, speechStartMs: ep.state.speechStartMs, speechMs: ep.speechMs() };
  }
  return { reason: null, at: t, speechStartMs: ep.state.speechStartMs, speechMs: ep.speechMs() };
}

describe("M3 end-of-speech detection (live, frame by frame)", () => {
  it("silence: never finds speech and stops at the 4 s hard maximum", () => {
    const r = runEndpointer(synth(48000, [SILENCE(5000)]));
    expect(r).toMatchObject({ reason: "max_duration", speechStartMs: null, speechMs: null });
    // Frames land on a 30 ms grid; the recorder's own 4000 ms timer is exact.
    expect(r.at).toBeGreaterThanOrEqual(ENDPOINT.maxMs);
    expect(r.at).toBeLessThan(ENDPOINT.maxMs + ENDPOINT.frameMs);
  });

  it("quiet tone (a soft child): detected, stops ~700 ms after it ends", () => {
    const r = runEndpointer(synth(48000, [SILENCE(500), QUIET(400), SILENCE(3000)]));
    expect(r.reason).toBe("speech_end");
    expect(r.speechStartMs).toBeGreaterThanOrEqual(480);
    expect(r.speechStartMs).toBeLessThanOrEqual(560);
    expect(r.at).toBeGreaterThanOrEqual(900 + ENDPOINT.endSilenceMs - 30);
    expect(r.at).toBeLessThanOrEqual(900 + ENDPOINT.endSilenceMs + 60);
  });

  it("loud tone then silence: stops after the silence, not at the maximum", () => {
    const r = runEndpointer(synth(48000, [SILENCE(300), LOUD(600), SILENCE(3500)]));
    expect(r.reason).toBe("speech_end");
    expect(r.at).toBeLessThan(2000);
    expect(r.speechMs).toBeGreaterThanOrEqual(570);
  });

  it("speech then silence from the very start still respects the minimum clip", () => {
    const r = runEndpointer(synth(48000, [LOUD(60), SILENCE(3000)]));
    expect(r.reason).toBe("speech_end");
    expect(r.at).toBeGreaterThanOrEqual(ENDPOINT.minClipMs);
  });

  it("a pause shorter than 700 ms inside a word does not end it (\"dou-ble u\")", () => {
    const r = runEndpointer(
      synth(48000, [SILENCE(300), LOUD(300), SILENCE(400), LOUD(300), SILENCE(2500)]),
    );
    expect(r.reason).toBe("speech_end");
    expect(r.at).toBeGreaterThan(1300 + ENDPOINT.endSilenceMs - 30);
  });

  it("continuous speech is cut at the hard maximum", () => {
    expect(runEndpointer(synth(48000, [LOUD(5000)])).reason).toBe("max_duration");
  });

  it("steady room hum alone is not speech; speech over the hum is", () => {
    const hum = { amp: 0, noise: 0.012 };
    expect(runEndpointer(synth(48000, [{ ms: 5000, ...hum }])).reason).toBe("max_duration");
    const r = runEndpointer(
      synth(48000, [
        { ms: 500, ...hum },
        { ms: 400, amp: 0.2, noise: 0.012 },
        { ms: 3000, ...hum },
      ]),
    );
    expect(r.reason).toBe("speech_end");
  });

  it("the onset includes the frame that crossed the threshold (no cut first syllable)", () => {
    const r = runEndpointer(synth(48000, [SILENCE(600), LOUD(300), SILENCE(2000)]));
    // First loud frame ends at 630 ms; onset is that frame, not the confirming one.
    expect(r.speechStartMs).toBe(630);
  });
});

describe("M3 clip processing (decoded 16 kHz mono)", () => {
  const SR = CLIP.sampleRate;

  it("silence: no speech found, sent whole and NOT amplified", () => {
    const pcm = synth(SR, [{ ms: 2000, amp: 0, noise: 0.0005 }]);
    const out = processPcm(pcm, SR);
    expect(out.region).toBeNull();
    expect(out.gain).toBe(1);
    expect(out.outputMs).toBe(2000);
  });

  it("quiet speech: trimmed to speech with pre-/post-roll and brought up, gain capped", () => {
    const pcm = synth(SR, [SILENCE(1000), { ms: 400, amp: 0.02 }, SILENCE(1600)]);
    const out = processPcm(pcm, SR);
    expect(out.region).not.toBeNull();
    expect(out.leadTrimmedMs).toBeGreaterThanOrEqual(1000 - CLIP.preRollMs - 20);
    expect(out.leadTrimmedMs).toBeLessThanOrEqual(1000 - CLIP.preRollMs + 20);
    expect(out.tailTrimmedMs).toBeGreaterThan(1200);
    expect(out.outputMs).toBeGreaterThanOrEqual(400 + CLIP.preRollMs + CLIP.postRollMs - 40);
    expect(out.gain).toBe(CLIP.maxGain); // 0.89 / 0.02 = 44x wanted, capped at 8x
    let peak = 0;
    for (const v of out.pcm) peak = Math.max(peak, Math.abs(v));
    expect(peak).toBeCloseTo(0.16, 1);
  });

  it("loud speech: never boosted; a clipping clip is brought down to the target", () => {
    const out = processPcm(synth(SR, [SILENCE(300), { ms: 500, amp: 0.98 }, SILENCE(300)]), SR);
    expect(out.gain).toBeLessThan(1);
    let peak = 0;
    for (const v of out.pcm) peak = Math.max(peak, Math.abs(v));
    expect(peak).toBeLessThanOrEqual(CLIP.targetPeak + 0.001);
  });

  it("speech barely above the noise is not amplified (noise must not become speech)", () => {
    const pcm = synth(SR, [
      { ms: 800, amp: 0, noise: 0.01 },
      { ms: 400, amp: 0.012, noise: 0.01 },
      { ms: 800, amp: 0, noise: 0.01 },
    ]);
    const region = detectSpeechRegion(pcm, SR);
    expect(safeGain(pcm, region)).toBe(1);
  });

  it("speech then silence: the long silent tail (where Whisper invents words) is cut", () => {
    const out = processPcm(synth(SR, [LOUD(400), SILENCE(3500)]), SR);
    expect(out.leadTrimmedMs).toBe(0);
    expect(out.tailTrimmedMs).toBeGreaterThan(3000);
    expect(out.outputMs).toBeLessThan(900);
  });

  it("a very short sound is padded to the minimum output length", () => {
    const out = processPcm(synth(SR, [SILENCE(1000), LOUD(40), SILENCE(1000)]), SR);
    expect(out.outputMs).toBeGreaterThanOrEqual(CLIP.minOutputMs - 1);
  });

  it("encodes a valid 16-bit mono 16 kHz WAV", () => {
    const wav = new DataView(encodeWav(new Float32Array([0, 0.5, -0.5, 1, -1]), SR));
    const tag = (o: number) =>
      String.fromCharCode(wav.getUint8(o), wav.getUint8(o + 1), wav.getUint8(o + 2), wav.getUint8(o + 3));
    expect(tag(0)).toBe("RIFF");
    expect(tag(8)).toBe("WAVE");
    expect(wav.getUint16(22, true)).toBe(1); // mono
    expect(wav.getUint32(24, true)).toBe(16000);
    expect(wav.getUint16(34, true)).toBe(16);
    expect(wav.getUint32(40, true)).toBe(10);
    expect(wav.getInt16(44 + 2 * 3, true)).toBe(32767);
    expect(wav.getInt16(44 + 2 * 4, true)).toBe(-32768);
  });
});

describe("M3 prepareClipForStt falls back to the original recording", () => {
  const original = new Blob(["original-bytes"], { type: "audio/mp4;codecs=opus" });

  it("sends a 16 kHz WAV when decoding works", async () => {
    const decode = async () => synth(16000, [SILENCE(500), LOUD(400), SILENCE(1500)]);
    const prepared = await prepareClipForStt(original, "audio/mp4;codecs=opus", decode);
    expect(prepared.mimeType).toBe("audio/wav");
    expect(prepared.blob.type).toBe("audio/wav");
    expect(prepared.processing).toMatchObject({
      applied: true,
      sampleRate: 16000,
      speechFound: true,
      originalMimeType: "audio/mp4;codecs=opus",
    });
  });

  it("keeps the original container and MIME type when decoding fails", async () => {
    const prepared = await prepareClipForStt(original, "audio/mp4;codecs=opus", async () => {
      throw new Error("EncodingError");
    });
    expect(prepared.blob).toBe(original);
    expect(prepared.mimeType).toBe("audio/mp4;codecs=opus");
    expect(prepared.processing).toMatchObject({ applied: false, fallbackReason: "EncodingError" });
  });

  it("keeps the original when decoding hangs", async () => {
    vi.useFakeTimers();
    try {
      const pending = prepareClipForStt(original, "audio/webm", () => new Promise(() => {}));
      await vi.advanceTimersByTimeAsync(CLIP.processTimeoutMs + 1);
      const prepared = await pending;
      expect(prepared.blob).toBe(original);
      expect(prepared.processing.fallbackReason).toBe("process_timeout");
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the original when the browser has no OfflineAudioContext (the default decoder)", async () => {
    const prepared = await prepareClipForStt(original, "audio/webm");
    expect(prepared.blob).toBe(original);
    expect(prepared.processing.fallbackReason).toBe("no_offline_audio_context");
  });
});

describe("M3 second silence gate on the decoded clip", () => {
  // Found on a real browser run: the live gate only applies when the Web Audio
  // analyser starts within 100 ms of recording; when it starts later, a fully
  // silent recording was uploaded (where Whisper invents "Yes."/"Thank you.").
  it("a silent decoded clip is caught regardless of when the analyser started", async () => {
    const { isSilentAfterDecode } = await import("../src/modules/voiceTutor/clipProcessing");
    const { MIN_AUDIBLE_RMS } = await import("../src/modules/voiceTutor/audioSignal");
    const silent = await prepareClipForStt(new Blob(["x"]), "audio/mp4", async () =>
      synth(16000, [SILENCE(4000)]),
    );
    expect(silent.processing.peakFrameRms).toBe(0);
    expect(isSilentAfterDecode(silent.processing, MIN_AUDIBLE_RMS)).toBe(true);

    const quiet = await prepareClipForStt(new Blob(["x"]), "audio/mp4", async () =>
      synth(16000, [SILENCE(900), QUIET(300), SILENCE(900)]),
    );
    expect(isSilentAfterDecode(quiet.processing, MIN_AUDIBLE_RMS)).toBe(false);

    // A clip we could not decode is never called silent: it is sent as before.
    const undecodable = await prepareClipForStt(new Blob(["x"]), "audio/mp4", async () => {
      throw new Error("EncodingError");
    });
    expect(isSilentAfterDecode(undecodable.processing, MIN_AUDIBLE_RMS)).toBe(false);
  });
});

describe("M3 fields on the diagnostics panel", () => {
  it("each recent attempt says why recording stopped and what was sent", async () => {
    const { describeAttemptEntry } = await import("../src/modules/voiceTutor/telemetryStatus");
    expect(
      describeAttemptEntry({
        at: "x",
        itemId: "letter-a",
        outcome: "success",
        failureClass: null,
        result: "inserted (HTTP 201)",
        expected: "A",
        heard: "A.",
        noSpeechProb: 0.02,
        avgLogprob: -0.2,
        peakRms: 0.0158,
        durationMs: 2268,
        endReason: "speech_end",
        mimeSent: "audio/wav",
        sentDurationMs: 790,
        gain: 8,
      }),
    ).toContain("| stopped: speech_end, sent audio/wav 790 ms, gain x8");
  });
});
