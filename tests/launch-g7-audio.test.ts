// G7 (launch fixes): Edu's voice clips. The measurements and the safe local
// fix on synthetic audio, the regeneration list, the regeneration script with a
// mocked voice service (dry run by default, never prints the key), and the
// committed check report (every clip not on the regeneration list passes).
import { existsSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RULES, clipProblems, measureClip } from "../scripts/audio/measure";
import { FIX, encodeMp3, ffmpegFixArgs, fixClip, gainClip, gainForTarget } from "../scripts/audio/process";
import { REGEN_VARIANTS, REGENERATE } from "../scripts/audio/regenerateList";
import { planRegeneration, promoteTake, readEnvKey, runRegeneration } from "../scripts/audio/regenerate";
import { AUDIO_MANIFEST, getAudioClip } from "../src/data/audio/manifest";

const RATE = 44100;
/** silence, a voiced tone of `amp`, silence; optional hiss under everything. */
function clip({ lead = 0.3, word = 0.4, trail = 0.5, amp = 0.2, hiss = 0 } = {}) {
  const n = Math.round((lead + word + trail) * RATE);
  const pcm = new Float32Array(n);
  let seed = 7;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const noise = hiss * (seed / 2147483648 - 0.5) * 2;
    const inWord = t >= lead && t < lead + word;
    pcm[i] = (inWord ? amp * Math.sin(2 * Math.PI * 220 * t) : 0) + noise;
  }
  return pcm;
}

describe("G7 measuring a clip", () => {
  it("length, silence at both ends, level and peak", () => {
    const m = measureClip(clip({ lead: 0.5, word: 0.4, trail: 0.5, amp: 0.2 }), RATE);
    expect(m.durationSec).toBeCloseTo(1.4, 2);
    expect(m.leadingSilenceSec).toBeCloseTo(0.5, 1);
    expect(m.trailingSilenceSec).toBeCloseTo(0.5, 1);
    expect(m.speechDb).toBeCloseTo(20 * Math.log10(0.2 / Math.SQRT2), 0);
    expect(m.peakDb).toBeCloseTo(20 * Math.log10(0.2), 0);
    expect(clipProblems(m, RULES.item)).toEqual(["leading silence 0.50 s"]);
  });

  it("silent, clipped and noisy clips fail; a missing one fails", () => {
    expect(clipProblems(measureClip(new Float32Array(RATE), RATE), RULES.item)).toContain("silent or nearly silent");
    const loud = clip({ lead: 0.05, trail: 0.1, amp: 1.4 }).map((x) => Math.max(-1, Math.min(1, x)));
    expect(clipProblems(measureClip(loud, RATE), RULES.item).join()).toMatch(/clipping/);
    // Hiss well under the word (so it is not mistaken for speech) but above -50 dBFS.
    const hissy = measureClip(clip({ lead: 0.2, trail: 0.3, amp: 0.5, hiss: 0.01 }), RATE);
    expect(hissy.noiseFloorDb).toBeGreaterThan(RULES.item.maxNoiseFloorDb);
    expect(clipProblems(hissy, RULES.item).join()).toMatch(/noise floor/);
    expect(clipProblems(null, RULES.item)).toEqual(["missing or cannot be decoded"]);
  });
});

describe("G7 the safe local fix", () => {
  it("trims the ends, levels the speech, keeps the peak under -1 dBFS, lowers background", () => {
    const before = clip({ lead: 0.6, word: 0.4, trail: 0.9, amp: 0.05, hiss: 0.004 });
    const after = measureClip(fixClip(before, RATE), RATE);
    expect(after.leadingSilenceSec).toBeLessThanOrEqual(FIX.keepLeadSec + 0.03);
    expect(after.trailingSilenceSec).toBeLessThanOrEqual(FIX.keepTrailSec + 0.03);
    expect(Math.abs(after.speechDb - FIX.targetSpeechDb)).toBeLessThan(1);
    expect(after.peakDb).toBeLessThanOrEqual(FIX.peakCeilingDb + 0.01);
    expect(clipProblems(after, RULES.item)).toEqual([]);
  });

  it("never pushes a loud clip past the ceiling", () => {
    const after = measureClip(fixClip(clip({ amp: 0.98 }), RATE), RATE);
    expect(after.peakDb).toBeLessThanOrEqual(FIX.peakCeilingDb + 0.01);
  });

  it("levelling is one gain change: same length, same shape, only quieter", () => {
    const before = clip({ lead: 0.1, word: 0.4, trail: 0.2, amp: 0.8 });
    const m = measureClip(before, RATE);
    const gainDb = gainForTarget(m.speechDb, -12.5, m.peakDb);
    const after = gainClip(before, gainDb);
    expect(after).toHaveLength(before.length);
    const measured = measureClip(after, RATE);
    expect(Math.abs(measured.speechDb - -12.5)).toBeLessThan(0.5);
    expect(measured.durationSec).toBe(m.durationSec);
    expect(measured.leadingSilenceSec).toBe(m.leadingSilenceSec);
    expect(measured.trailingSilenceSec).toBe(m.trailingSilenceSec);
    // Every sample is the same multiple of the original: nothing else moved.
    const ratios = [...after].map((x, i) => (before[i] === 0 ? null : x / before[i])).filter((r): r is number => r !== null);
    for (const r of ratios) expect(r).toBeCloseTo(ratios[0], 6);
  });

  it("never lifts a clip into clipping, however quiet the target asks for", () => {
    const loud = clip({ amp: 0.95 });
    const m = measureClip(loud, RATE);
    // A target 20 dB above where it is: the peak ceiling wins.
    const after = measureClip(gainClip(loud, gainForTarget(m.speechDb, m.speechDb + 20, m.peakDb)), RATE);
    expect(after.peakDb).toBeLessThanOrEqual(FIX.peakCeilingDb + 0.01);
    expect(after.clippedShare).toBe(0);
  });

  it("encodes MP3 (frame sync) and has an ffmpeg equivalent", () => {
    const mp3 = encodeMp3(clip(), RATE);
    expect(mp3.length).toBeGreaterThan(1000);
    const sync = mp3.findIndex((b, i) => b === 0xff && (mp3[i + 1] & 0xe0) === 0xe0);
    expect(sync).toBeGreaterThanOrEqual(0);
    const args = ffmpegFixArgs("in.mp3", "out.mp3").join(" ");
    expect(args).toMatch(/silenceremove/);
    expect(args).toMatch(/afftdn/);
    expect(args).toMatch(/loudnorm/);
  });
});

describe("G7 the regeneration list", () => {
  const say = (file: string) => REGENERATE.find((r) => r.file === file)?.say;
  it("every reported clip, with how it should be said", () => {
    expect(say("letter-h.mp3")).toBe("Aitch");
    expect(say("letter-k.mp3")).toBe("Kay");
    expect(say("letter-o.mp3")).toBe("Oh");
    expect(say("letter-p.mp3")).toBe("Pee");
    expect(say("letter-y.mp3")).toBe("Why");
    expect(say("letter-v.mp3")).toBe("Vee");
    expect(say("letter-w.mp3")).toBe("Double-you");
    expect(say("letter-x.mp3")).toBe("Ex");
    expect(say("number-4.mp3")).toBe("four");
    expect(say("math-number-4.mp3")).toBe("four");
    expect(say("number-5.mp3")).toBe("five");
    expect(say("math-number-10.mp3")).toBe("ten");
    expect(say("math-number-13.mp3")).toBe("thirteen");
    expect(REGEN_VARIANTS).toBe(3);
  });

  it("every file is in the manifest; none of the reported clips is marked unavailable", () => {
    const files = new Set(AUDIO_MANIFEST.map((c) => c.file));
    for (const r of REGENERATE) expect(files.has(r.file), r.file).toBe(true);
    const reported = REGENERATE.filter((r) => /\(reported/.test(r.why));
    expect(reported.length).toBe(14);
    for (const r of reported) {
      for (const c of AUDIO_MANIFEST.filter((x) => x.file === r.file)) expect(c.available, c.id).not.toBe(false);
    }
    // The new lines are text-only until they are made and promoted.
    expect(getAudioClip("phrase-welcome-back")?.available).toBe(false);
  });
});

describe("G7 regenerate-clips (mocked voice service)", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "regen-"));
    vi.spyOn(console, "log").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("plans 3 takes per clip with fixed, distinct seeds", () => {
    const plan = planRegeneration(dir);
    expect(plan).toHaveLength(REGENERATE.length * 3);
    const h = plan.filter((t) => t.file === "letter-h.mp3");
    expect(h.map((t) => t.variant)).toEqual([1, 2, 3]);
    expect(new Set(h.map((t) => t.seed)).size).toBe(3);
    expect(h[1].path).toBe(join(dir, "letter-h", "v2.mp3"));
    const extra = planRegeneration(dir, [{ file: "number-8.mp3", say: "eight", why: "fails" }]);
    expect(extra.filter((t) => t.file === "number-8.mp3")).toHaveLength(3);
  });

  it("a dry run (the default) sends nothing", async () => {
    const fetchImpl = vi.fn();
    const result = await runRegeneration({ plan: planRegeneration(dir), apply: false, apiKey: "k", fetchImpl });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(result.made).toEqual([]);
  });

  it("--apply without a key refuses", async () => {
    await expect(runRegeneration({ plan: planRegeneration(dir), apply: true, apiKey: null })).rejects.toThrow(/not set/);
  });

  it("--apply makes each take: the respelled text, the shipped voice settings, a seed; the key is never logged", async () => {
    const fetchImpl = vi.fn(async () => new Response(new Uint8Array(4000).fill(0xff), { status: 200 }));
    const plan = planRegeneration(dir, [], ["letter-h.mp3"]);
    const result = await runRegeneration({ plan, apply: true, apiKey: "secret-key-xyz", fetchImpl: fetchImpl as never });
    expect(result.made).toHaveLength(3);
    for (const p of result.made) expect(existsSync(p)).toBe(true);
    const bodies = fetchImpl.mock.calls.map((c) => JSON.parse(String((c as unknown as [string, RequestInit])[1].body)));
    expect(bodies.map((b) => b.text)).toEqual(["Aitch", "Aitch", "Aitch"]);
    expect(bodies[0]).toMatchObject({ model_id: "eleven_multilingual_v2", voice_settings: { stability: 0.5, similarity_boost: 0.75 } });
    expect(new Set(bodies.map((b) => b.seed)).size).toBe(3);
    expect(JSON.stringify((console.log as any).mock.calls)).not.toContain("secret-key-xyz");
    // Run again: existing takes are kept, nothing is sent.
    fetchImpl.mockClear();
    const again = await runRegeneration({ plan, apply: true, apiKey: "secret-key-xyz", fetchImpl: fetchImpl as never });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(again.skipped).toHaveLength(3);
  });

  it("a failing call is reported, not fatal", async () => {
    const fetchImpl = vi.fn(async () => new Response("no", { status: 401 }));
    const result = await runRegeneration({ plan: planRegeneration(dir, [], ["letter-k.mp3"]), apply: true, apiKey: "k", fetchImpl: fetchImpl as never });
    expect(result.failed).toHaveLength(3);
    expect(result.failed[0].reason).toBe("voice service 401");
  });

  it("reads the key from an untracked .env file, and ships a chosen take keeping the old file", () => {
    writeFileSync(join(dir, ".env"), 'OTHER=1\nELEVENLABS_API_KEY="abc123"\n');
    expect(readEnvKey(join(dir, ".env"), "ELEVENLABS_API_KEY")).toBe("abc123");
    expect(readEnvKey(join(dir, "missing.env"), "ELEVENLABS_API_KEY")).toBeNull();
    const out = join(dir, "candidates");
    const audio = join(dir, "audio");
    mkdirSync(join(out, "letter-h"), { recursive: true });
    mkdirSync(audio, { recursive: true });
    writeFileSync(join(out, "letter-h", "v2.mp3"), "new");
    writeFileSync(join(audio, "letter-h.mp3"), "old");
    promoteTake("letter-h.mp3=v2", out, audio, join(dir, "old"));
    expect(readFileSync(join(audio, "letter-h.mp3"), "utf8")).toBe("new");
    expect(readFileSync(join(dir, "old", "letter-h.mp3"), "utf8")).toBe("old");
    expect(() => promoteTake("letter-h.mp3", out, audio, join(dir, "old"))).toThrow(/expected/);
  });
});

describe("G7 the committed check report", () => {
  it("every clip not on the regeneration list passes (docs/audio/clip-report.json)", () => {
    const rows = JSON.parse(readFileSync("docs/audio/clip-report.json", "utf8")) as Array<{ file: string; problems: string[] }>;
    expect(rows.length).toBeGreaterThan(150);
    const listed = new Set(REGENERATE.map((r) => r.file));
    const failing = rows.filter((r) => !listed.has(r.file) && r.problems.length);
    expect(failing).toEqual([]);
  });
});
