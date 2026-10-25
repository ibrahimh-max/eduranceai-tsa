// Measurements of one decoded clip (mono PCM, -1..1) and the pass rules for
// Edu's voice clips. Pure: used by scripts/audio/check-clips.ts and tested in
// tests/launch-g7-audio.test.ts.

export interface ClipMeasure {
  durationSec: number;
  /** Loudest sample, dBFS. */
  peakDb: number;
  /** Share of samples at or past full scale (clipping). */
  clippedShare: number;
  /** Average level of the voiced frames, dBFS RMS (a speech-loudness proxy). */
  speechDb: number;
  /** Background level between words: the median of the frames that are not
   *  speech and not digital silence, dBFS RMS. -120 when the clip has none
   *  (a continuous sound such as "mmm", or a tightly trimmed clip). */
  noiseFloorDb: number;
  leadingSilenceSec: number;
  trailingSilenceSec: number;
  /** Voiced time, seconds. */
  voicedSec: number;
}

export interface ClipRules {
  maxDurationSec: number;
  minVoicedSec: number;
  maxLeadingSilenceSec: number;
  maxTrailingSilenceSec: number;
  maxClippedShare: number;
  maxNoiseFloorDb: number;
  minSpeechDb: number;
  maxSpeechDb: number;
}

/** Short items (a letter, a number, a sound) and longer lines (Edu's dialogue). */
export const RULES: Record<"item" | "line", ClipRules> = {
  item: {
    maxDurationSec: 2.5,
    minVoicedSec: 0.12,
    maxLeadingSilenceSec: 0.35,
    maxTrailingSilenceSec: 0.6,
    maxClippedShare: 0.0005,
    maxNoiseFloorDb: -50,
    minSpeechDb: -30,
    maxSpeechDb: -10,
  },
  line: {
    maxDurationSec: 8,
    // "Good." is a line too: one short word is enough.
    minVoicedSec: 0.12,
    maxLeadingSilenceSec: 0.5,
    maxTrailingSilenceSec: 0.8,
    maxClippedShare: 0.0005,
    maxNoiseFloorDb: -50,
    minSpeechDb: -30,
    maxSpeechDb: -10,
  },
};

const FRAME_SEC = 0.02;
const db = (x: number) => (x > 0 ? 20 * Math.log10(x) : -120);

export function measureClip(samples: Float32Array, sampleRate: number): ClipMeasure {
  const frame = Math.max(1, Math.round(sampleRate * FRAME_SEC));
  const frames: number[] = [];
  let peak = 0;
  let clipped = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
    if (a >= 0.999) clipped++;
  }
  for (let start = 0; start < samples.length; start += frame) {
    let sum = 0;
    const end = Math.min(samples.length, start + frame);
    for (let i = start; i < end; i++) sum += samples[i] * samples[i];
    frames.push(db(Math.sqrt(sum / Math.max(1, end - start))));
  }
  const peakDb = db(peak);
  // Voiced: within 30 dB of the loudest frame, and above -50 dBFS.
  const loudest = Math.max(-120, ...frames);
  const voiceThreshold = Math.max(-50, loudest - 30);
  const voiced = frames.map((f) => f >= voiceThreshold);
  const first = voiced.indexOf(true);
  const last = voiced.lastIndexOf(true);
  const voicedFrames = frames.filter((_, i) => voiced[i]);
  const speechDb =
    voicedFrames.length > 0
      ? db(Math.sqrt(voicedFrames.reduce((s, f) => s + 10 ** (f / 10), 0) / voicedFrames.length))
      : -120;
  const between = frames.filter((f, i) => !voiced[i] && f > -90).sort((a, b) => a - b);
  const noiseFloorDb = between.length >= 3 ? between[Math.floor(between.length / 2)] : -120;
  return {
    durationSec: samples.length / sampleRate,
    peakDb,
    clippedShare: samples.length ? clipped / samples.length : 0,
    speechDb,
    noiseFloorDb,
    leadingSilenceSec: first < 0 ? samples.length / sampleRate : first * FRAME_SEC,
    trailingSilenceSec: last < 0 ? samples.length / sampleRate : (frames.length - 1 - last) * FRAME_SEC,
    voicedSec: voicedFrames.length * FRAME_SEC,
  };
}

/** Every rule the clip breaks, in plain words (empty = passes). */
export function clipProblems(m: ClipMeasure | null, rules: ClipRules): string[] {
  if (!m) return ["missing or cannot be decoded"];
  const out: string[] = [];
  if (m.voicedSec < rules.minVoicedSec || m.speechDb < -45) out.push("silent or nearly silent");
  if (m.durationSec > rules.maxDurationSec) out.push(`too long (${m.durationSec.toFixed(2)} s)`);
  if (m.leadingSilenceSec > rules.maxLeadingSilenceSec)
    out.push(`leading silence ${m.leadingSilenceSec.toFixed(2)} s`);
  if (m.trailingSilenceSec > rules.maxTrailingSilenceSec)
    out.push(`trailing silence ${m.trailingSilenceSec.toFixed(2)} s`);
  if (m.clippedShare > rules.maxClippedShare) out.push(`clipping (${(m.clippedShare * 100).toFixed(2)}% of samples)`);
  if (m.noiseFloorDb > rules.maxNoiseFloorDb) out.push(`noise floor ${m.noiseFloorDb.toFixed(1)} dBFS`);
  if (m.speechDb >= -45 && m.speechDb < rules.minSpeechDb) out.push(`too quiet (${m.speechDb.toFixed(1)} dBFS)`);
  if (m.speechDb > rules.maxSpeechDb) out.push(`too loud (${m.speechDb.toFixed(1)} dBFS)`);
  return out;
}
