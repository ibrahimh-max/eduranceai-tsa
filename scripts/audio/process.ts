// The "safe local fix" for a clip: trim long silence at the ends, bring the
// speech to a common level (never past -1 dBFS peak), and gently lower the
// background between and around words. It never touches the words
// themselves beyond one gain change, so pronunciation is unchanged. Pure.
//
// `gainClip` is the smaller tool below it: one constant gain and nothing
// else, for a clip that only sits at the wrong volume (scripts/level-clips.ts).

import { Mp3Encoder } from "@breezystack/lamejs";

export const FIX = {
  /** Silence kept before and after the words. */
  keepLeadSec: 0.1,
  keepTrailSec: 0.2,
  /** Target speech level (dBFS RMS of voiced frames) and peak ceiling. */
  targetSpeechDb: -17,
  peakCeilingDb: -1,
  /** How much quieter non-speech frames are made (dB). */
  gateDb: 12,
  fadeSec: 0.01,
};

const FRAME_SEC = 0.02;
const dbToGain = (db: number) => 10 ** (db / 20);
const db = (x: number) => (x > 0 ? 20 * Math.log10(x) : -120);

function frameLevels(pcm: Float32Array, frame: number): number[] {
  const out: number[] = [];
  for (let s = 0; s < pcm.length; s += frame) {
    let sum = 0;
    const e = Math.min(pcm.length, s + frame);
    for (let i = s; i < e; i++) sum += pcm[i] * pcm[i];
    out.push(db(Math.sqrt(sum / Math.max(1, e - s))));
  }
  return out;
}

export function fixClip(pcm: Float32Array, rate: number, f = FIX): Float32Array {
  const frame = Math.max(1, Math.round(rate * FRAME_SEC));
  const levels = frameLevels(pcm, frame);
  const loudest = Math.max(...levels);
  const threshold = Math.max(-50, loudest - 30);
  const voiced = levels.map((l) => l >= threshold);
  const first = voiced.indexOf(true);
  const last = voiced.lastIndexOf(true);
  if (first < 0) return pcm.slice();
  // 1. Trim.
  const start = Math.max(0, first * frame - Math.round(f.keepLeadSec * rate));
  const end = Math.min(pcm.length, (last + 1) * frame + Math.round(f.keepTrailSec * rate));
  const out = pcm.slice(start, end);
  // 2. Gentle gate: non-speech frames lowered by gateDb, with short ramps.
  const outFrames = Math.ceil(out.length / frame);
  const firstFrame = Math.floor(start / frame);
  const gain = new Float32Array(outFrames);
  for (let k = 0; k < outFrames; k++) {
    const v = voiced[firstFrame + k] ?? false;
    const near = voiced[firstFrame + k - 1] || voiced[firstFrame + k + 1];
    gain[k] = v || near ? 1 : dbToGain(-f.gateDb);
  }
  for (let i = 0; i < out.length; i++) {
    const k = Math.min(outFrames - 1, Math.floor(i / frame));
    const t = (i % frame) / frame;
    const next = gain[Math.min(outFrames - 1, k + 1)];
    out[i] *= gain[k] + (next - gain[k]) * t;
  }
  // 3. Level: voiced RMS to the target, but never past the peak ceiling.
  let sum = 0;
  let n = 0;
  let peak = 0;
  for (let k = first; k <= last; k++) {
    if (!voiced[k]) continue;
    for (let i = k * frame; i < Math.min(pcm.length, (k + 1) * frame); i++) {
      sum += pcm[i] * pcm[i];
      n++;
    }
  }
  for (const x of out) peak = Math.max(peak, Math.abs(x));
  const speechDb = db(Math.sqrt(sum / Math.max(1, n)));
  const g = Math.min(dbToGain(f.targetSpeechDb - speechDb), dbToGain(f.peakCeilingDb) / Math.max(peak, 1e-6));
  // 4. Short fades so the cut edges never click.
  const fade = Math.round(f.fadeSec * rate);
  for (let i = 0; i < out.length; i++) {
    const edge = Math.min(1, i / fade, (out.length - 1 - i) / fade);
    out[i] = Math.max(-1, Math.min(1, out[i] * g * edge));
  }
  return out;
}

/** How much gain brings `speechDb` to `targetDb`, held back so the loudest
 *  sample never passes `ceilingDb`. Positive dB makes a clip louder. */
export function gainForTarget(speechDb: number, targetDb: number, peakDb: number, ceilingDb = FIX.peakCeilingDb): number {
  return Math.min(targetDb - speechDb, ceilingDb - peakDb);
}

/** One constant gain over the whole clip and nothing else: no trimming, no
 *  gating, no fades, so only the volume changes and the words sound exactly
 *  as they were recorded. Samples are clamped, which `gainForTarget`'s
 *  ceiling already makes unnecessary. */
export function gainClip(pcm: Float32Array, gainDb: number): Float32Array {
  const g = dbToGain(gainDb);
  const out = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) out[i] = Math.max(-1, Math.min(1, pcm[i] * g));
  return out;
}

/** Mono MP3 (128 kbps) from PCM. */
export function encodeMp3(pcm: Float32Array, rate: number, kbps = 128): Uint8Array {
  const enc = new Mp3Encoder(1, rate, kbps);
  const i16 = new Int16Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) i16[i] = Math.max(-32768, Math.min(32767, Math.round(pcm[i] * 32767)));
  const parts: Uint8Array[] = [];
  for (let i = 0; i < i16.length; i += 1152) parts.push(new Uint8Array(enc.encodeBuffer(i16.subarray(i, i + 1152)).buffer));
  parts.push(new Uint8Array(enc.flush().buffer));
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) (out.set(p, at), (at += p.length));
  return out;
}

/** The same fix with ffmpeg, for machines that have it: trim, gentle noise
 *  reduction, loudness normalisation. */
export function ffmpegFixArgs(input: string, output: string): string[] {
  return [
    "-y",
    "-i",
    input,
    "-af",
    [
      "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.1",
      "areverse",
      "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.2",
      "areverse",
      "afftdn=nr=10:nf=-50",
      "loudnorm=I=-18:TP=-1.5:LRA=7",
    ].join(","),
    "-ac",
    "1",
    "-b:a",
    "128k",
    output,
  ];
}
