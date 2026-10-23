// T1: keep the consonant onset. The speech window is found by level; a quiet
// consonant before the vowel is below that level, so it survives only through
// the pre-roll. Silence / noise / too-quiet decisions never see the padding.
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CLIP,
  DEFAULT_PREROLL_MS,
  DEFAULT_TAIL_MS,
  captureMs,
  detectSpeechRegion,
  processPcm,
  withPadding,
} from "../src/modules/voiceTutor/clipProcessing";
import { recordingKey, sttConfigByName } from "../src/modules/voiceTutor/sttConfig";
import { runSweepPrompt } from "../src/modules/voiceTutor/sweep/sweepRunner";

const SR = 16000;
const at = (ms: number) => Math.round((ms * SR) / 1000);

/** Low room noise, a quiet 60 ms consonant burst ending `gapMs` before a
 *  loud 300 ms vowel that starts at 900 ms, then silence to 2 s. */
function consonantVowel(gapMs: number, burstAmp = 0.012) {
  const pcm = new Float32Array(at(2000));
  let seed = 7;
  for (let i = 0; i < pcm.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    pcm[i] = ((seed / 0x7fffffff) * 2 - 1) * 0.0006;
  }
  const vowelStart = at(900);
  const burstStart = vowelStart - at(gapMs) - at(60);
  for (let i = 0; i < at(60); i++) pcm[burstStart + i] += burstAmp * Math.sin((2 * Math.PI * 3000 * i) / SR);
  for (let i = 0; i < at(300); i++) pcm[vowelStart + i] += 0.3 * Math.sin((2 * Math.PI * 220 * i) / SR);
  return { pcm, burstStart, vowelStart };
}

/** Does the trimmed clip still hold every sample of the burst? */
function keepsBurst(pcm: Float32Array, burstStart: number, c: typeof CLIP) {
  const out = processPcm(pcm, SR, c);
  const keptFrom = at(out.leadTrimmedMs);
  return { whole: keptFrom <= burstStart, out };
}

describe("T1 defaults and overrides", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("300 ms before the speech, 250 ms after", () => {
    expect([DEFAULT_PREROLL_MS, DEFAULT_TAIL_MS]).toEqual([300, 250]);
    expect([CLIP.preRollMs, CLIP.postRollMs]).toEqual([300, 250]);
  });

  it("VITE_CAPTURE_PREROLL_MS / VITE_CAPTURE_TAIL_MS override them (250 / 300 restores the old trim)", async () => {
    vi.stubEnv("VITE_CAPTURE_PREROLL_MS", "250");
    vi.stubEnv("VITE_CAPTURE_TAIL_MS", "300");
    vi.resetModules();
    const { CLIP: fresh } = await import("../src/modules/voiceTutor/clipProcessing");
    expect([fresh.preRollMs, fresh.postRollMs]).toEqual([250, 300]);
  });

  it("only a whole number of ms, at most 2 s, is taken from the environment", () => {
    expect(captureMs("300", 1)).toBe(300);
    expect(captureMs(" 120 ", 1)).toBe(120);
    expect(captureMs(0, 9)).toBe(0);
    expect(captureMs("99999", 1)).toBe(2000);
    for (const bad of ["", "abc", "-5", "1.5", "300ms", undefined, null]) expect(captureMs(bad, 42), String(bad)).toBe(42);
  });
});

describe("T1 the consonant onset stays in the clip", () => {
  it("a quiet 60 ms burst 120 ms before a louder vowel stays inside the clip", () => {
    const { pcm, burstStart, vowelStart } = consonantVowel(120);
    const region = detectSpeechRegion(pcm, SR)!;
    // The level detector does not count the burst as speech...
    expect(region.start).toBeGreaterThan(burstStart + at(60));
    expect(Math.abs(region.start - vowelStart)).toBeLessThanOrEqual(at(20));
    // ...the pre-roll keeps it.
    expect(keepsBurst(pcm, burstStart, CLIP).whole).toBe(true);
  });

  it("a burst 230-290 ms before the vowel: the new 300 ms pre-roll keeps it whole, the old 250 ms cut into it", () => {
    const { pcm, burstStart } = consonantVowel(230);
    expect(keepsBurst(pcm, burstStart, withPadding(CLIP, { preRollMs: 300, postRollMs: 250 })).whole).toBe(true);
    expect(keepsBurst(pcm, burstStart, withPadding(CLIP, { preRollMs: 250, postRollMs: 300 })).whole).toBe(false);
  });

  it("padding is clamped to the recording", () => {
    const { pcm } = consonantVowel(120);
    const out = processPcm(pcm, SR, withPadding(CLIP, { preRollMs: 2000, postRollMs: 2000 }));
    expect([out.leadTrimmedMs, out.tailTrimmedMs, out.outputMs]).toEqual([0, 0, 2000]);
  });

  it("silence, noise and too-quiet use the unpadded speech window", () => {
    const { pcm } = consonantVowel(120);
    const tight = processPcm(pcm, SR, withPadding(CLIP, { preRollMs: 0, postRollMs: 0 }));
    const wide = processPcm(pcm, SR, withPadding(CLIP, { preRollMs: 2000, postRollMs: 2000 }));
    expect(wide.region).toEqual(tight.region);
    expect(wide.speechToNoise).toBe(tight.speechToNoise);
    expect(wide.tooQuiet).toBe(tight.tooQuiet);
    expect(wide.peakFrameRms).toBe(tight.peakFrameRms);
    // A clip that is too quiet stays too quiet however much is kept around it.
    const quiet = new Float32Array(at(2000)).map((_, i) => 0.003 * Math.sin(i / 3));
    for (const pad of [0, 300, 2000]) {
      expect(processPcm(quiet, SR, withPadding(CLIP, { preRollMs: pad, postRollMs: pad })).tooQuiet).toBe(true);
    }
  });
});

describe("T1 the sweep re-trims the same take", () => {
  it("trim-current and trim-wide share safe-default's recording and differ only in padding", async () => {
    const current = sttConfigByName("trim-current")!;
    const wide = sttConfigByName("trim-wide")!;
    expect(current.trim).toEqual({ preRollMs: 250, postRollMs: 300 });
    expect(wide.trim).toEqual({ preRollMs: 500, postRollMs: 400 });
    expect(recordingKey(current)).toBe(recordingKey(sttConfigByName("safe-default")!));
    expect(recordingKey(wide)).toBe(recordingKey(sttConfigByName("safe-default")!));

    const { pcm } = consonantVowel(120);
    const record = vi.fn(async () => ({ pcm, sampleRate: SR }));
    const sent: number[] = [];
    const rows = await runSweepPrompt("letters", 6, [sttConfigByName("safe-default")!, current, wide], {
      record,
      transcribe: async (r) => {
        sent.push(Buffer.from(r.audioBase64, "base64").length);
        return { transcript: "gee", errorCategory: null };
      },
    });
    expect(record).toHaveBeenCalledTimes(1); // one take
    const ms = (bytes: number) => Math.round(((bytes - 44) / 2 / SR) * 1000);
    expect(sent.map(ms)).toEqual([300 + 300 + 250, 300 + 250 + 300, 300 + 500 + 400]);
    expect(rows.map((r) => r.verdict)).toEqual(["accepted", "accepted", "accepted"]);
  });
});
