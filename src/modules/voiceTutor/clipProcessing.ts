// Fix the audio before it is sent: decode the recorded clip, make it 16 kHz
// mono, cut it to the speech plus a little margin, bring a quiet child up to a
// normal level (with a hard gain limit, and never on a clip with no speech in
// it), and encode it as 16-bit PCM WAV.
//
// If anything here is unavailable or fails (no OfflineAudioContext, a container
// the browser cannot decode, a timeout), the caller sends the ORIGINAL recorded
// clip in its original container, exactly as before. Processing can only help;
// it can never cost an attempt.
//
// Everything except `decodeToMono16k` is pure and tested with synthetic buffers.

/** T1: how much audio is kept around the detected speech. The pre-roll keeps
 *  a quiet consonant onset ("g" in "gee") that the level detector does not
 *  count as speech; the tail keeps the word's decay. Overridable at build time
 *  (public, not secret): VITE_CAPTURE_PREROLL_MS / VITE_CAPTURE_TAIL_MS.
 *  Setting them to 250 / 300 restores the trimming used before this change. */
export const DEFAULT_PREROLL_MS = 300;
export const DEFAULT_TAIL_MS = 250;
/** Never keep more than this on either side. */
export const MAX_CAPTURE_PAD_MS = 2000;

/** A padding value from the environment: a whole number of ms in
 *  0..MAX_CAPTURE_PAD_MS, else the default. */
export function captureMs(value: unknown, fallback: number): number {
  const raw = typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";
  if (!/^\d{1,5}$/.test(raw)) return fallback;
  return Math.min(MAX_CAPTURE_PAD_MS, Number(raw));
}

const viteEnv: Record<string, unknown> | undefined =
  typeof import.meta !== "undefined" ? (import.meta.env as Record<string, unknown> | undefined) : undefined;

export const CLIP = {
  /** What Whisper models consume natively. */
  sampleRate: 16000,
  /** Analysis frame for finding speech in the decoded clip. */
  frameMs: 20,
  /** Quietest possible speech (the silence gate's level). */
  minSpeechRms: 0.002,
  noiseMultiplier: 3,
  maxSpeechThreshold: 0.02,
  /** The noise floor is the median of the first noiseWindowMs, never above the
   *  quietest noisePercentile of the whole clip (so speech in the first moments
   *  cannot inflate it). */
  noiseWindowMs: 350,
  noisePercentile: 0.2,
  /** A frame also has to be within this of the loudest frame (-20 dB) to be
   *  part of the speech, so rising background noise after the word (auto
   *  gain) is not sent as a long tail. */
  peakRatio: 0.1,
  /** Kept before the first speech frame so the first syllable's onset (a soft
   *  consonant, "b" in "bee") is never clipped. Default DEFAULT_PREROLL_MS. */
  preRollMs: captureMs(viteEnv?.VITE_CAPTURE_PREROLL_MS, DEFAULT_PREROLL_MS),
  /** Kept after the last speech frame for the word's decay. Long silent tails
   *  are where Whisper invents "Thank you.", so this stays short. Default
   *  DEFAULT_TAIL_MS. */
  postRollMs: captureMs(viteEnv?.VITE_CAPTURE_TAIL_MS, DEFAULT_TAIL_MS),
  /** Normalise the loudest sample to this (-1 dBFS). */
  targetPeak: 0.89,
  /** Never amplify more than this (x8 = +18 dB). */
  maxGain: 8,
  /** Speech must stand at least this far above the noise floor to be sent at
   *  all. Below it the clip is "too quiet": not sent, the child is asked to
   *  speak up or come closer, and nothing is amplified. (Preview showed x8
   *  gain applied to near-noise.) */
  minSpeechToNoise: 2,
  /** Trimmed clips are never shorter than this (Whisper does poorly on tiny clips). */
  minOutputMs: 600,
  /** Give up and send the original after this long. */
  processTimeoutMs: 1500,
} as const;

/** CLIP with other padding (the sweep's trim-current / trim-wide). The speech
 *  window itself, and every silence / noise / too-quiet decision, does not
 *  depend on the padding. */
export function withPadding(
  c: typeof CLIP,
  pad: { preRollMs: number; postRollMs: number } | undefined,
): typeof CLIP {
  return pad ? { ...c, preRollMs: pad.preRollMs, postRollMs: pad.postRollMs } : c;
}

export interface SpeechRegion {
  /** Sample indices, end exclusive. */
  start: number;
  end: number;
  noiseFloor: number;
  threshold: number;
  /** RMS over the region. */
  speechRms: number;
}

export function frameRmsList(pcm: Float32Array, sampleRate: number, frameMs = CLIP.frameMs) {
  const size = Math.max(1, Math.round((sampleRate * frameMs) / 1000));
  const out: number[] = [];
  for (let i = 0; i < pcm.length; i += size) {
    const end = Math.min(pcm.length, i + size);
    let power = 0;
    for (let j = i; j < end; j++) power += pcm[j] * pcm[j];
    out.push(Math.sqrt(power / (end - i)));
  }
  return { rms: out, frameSize: size };
}

/** The room's noise floor from frame RMS values: the median of the first
 *  noiseWindowMs, capped by the clip's quietest noisePercentile. */
export function noiseFloorOf(rms: readonly number[], c: typeof CLIP = CLIP): number {
  if (!rms.length) return 0;
  const windowCount = Math.max(1, Math.round(c.noiseWindowMs / c.frameMs));
  const window = [...rms.slice(0, windowCount)].sort((a, b) => a - b);
  const windowMedian = window[Math.floor((window.length - 1) / 2)];
  const all = [...rms].sort((a, b) => a - b);
  const percentile = all[Math.floor((all.length - 1) * c.noisePercentile)];
  return Math.min(windowMedian, percentile);
}

/** First to last speech frame, or null when no frame is speech. */
export function detectSpeechRegion(
  pcm: Float32Array,
  sampleRate: number,
  c: typeof CLIP = CLIP,
): SpeechRegion | null {
  if (pcm.length === 0) return null;
  const { rms, frameSize } = frameRmsList(pcm, sampleRate, c.frameMs);
  const noiseFloor = noiseFloorOf(rms, c);
  const threshold = Math.max(
    c.minSpeechRms,
    Math.min(c.maxSpeechThreshold, noiseFloor * c.noiseMultiplier),
  );
  const peak = Math.max(0, ...rms);
  const level = Math.max(threshold, peak * c.peakRatio);
  const first = rms.findIndex((v) => v >= level);
  if (first < 0) return null;
  let last = first;
  for (let i = rms.length - 1; i >= first; i--) {
    if (rms[i] >= level) {
      last = i;
      break;
    }
  }
  const start = first * frameSize;
  const end = Math.min(pcm.length, (last + 1) * frameSize);
  let power = 0;
  for (let i = start; i < end; i++) power += pcm[i] * pcm[i];
  return { start, end, noiseFloor, threshold, speechRms: Math.sqrt(power / (end - start)) };
}

/** The region plus pre-/post-roll, widened to `minOutputMs` if needed. */
export function trimToSpeech(
  pcm: Float32Array,
  sampleRate: number,
  region: SpeechRegion,
  c: typeof CLIP = CLIP,
): { pcm: Float32Array; leadTrimmedMs: number; tailTrimmedMs: number } {
  const ms = (n: number) => Math.round((n * 1000) / sampleRate);
  const samples = (m: number) => Math.round((m * sampleRate) / 1000);
  let start = Math.max(0, region.start - samples(c.preRollMs));
  let end = Math.min(pcm.length, region.end + samples(c.postRollMs));
  const minLen = Math.min(pcm.length, samples(c.minOutputMs));
  if (end - start < minLen) {
    const missing = minLen - (end - start);
    start = Math.max(0, start - Math.ceil(missing / 2));
    end = Math.min(pcm.length, start + minLen);
    start = Math.max(0, end - minLen);
  }
  return {
    pcm: pcm.slice(start, end),
    leadTrimmedMs: ms(start),
    tailTrimmedMs: ms(pcm.length - end),
  };
}

/** The gain that brings the peak to `targetPeak`, limited to `maxGain`, and 1
 *  (no boost) when speech barely stands above the noise. Attenuates a clipping
 *  clip to the target too. */
export function safeGain(
  pcm: Float32Array,
  region: SpeechRegion | null,
  c: typeof CLIP = CLIP,
): number {
  let peak = 0;
  for (const v of pcm) peak = Math.max(peak, Math.abs(v));
  if (peak === 0) return 1;
  const toTarget = c.targetPeak / peak;
  if (toTarget <= 1) return toTarget; // already loud: only ever bring it down
  if (!region) return 1;
  const snr = region.noiseFloor > 0 ? region.speechRms / region.noiseFloor : Infinity;
  if (snr < c.minSpeechToNoise) return 1;
  return Math.min(c.maxGain, toTarget);
}

export function applyGain(pcm: Float32Array, gain: number): Float32Array {
  if (gain === 1) return pcm;
  const out = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) out[i] = Math.max(-1, Math.min(1, pcm[i] * gain));
  return out;
}

/** 16-bit little-endian PCM WAV, mono. */
export function encodeWav(pcm: Float32Array, sampleRate: number): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + pcm.length * 2);
  const view = new DataView(buffer);
  const text = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + pcm.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) {
    const v = Math.max(-1, Math.min(1, pcm[i]));
    view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  return buffer;
}

export function downmix(channels: Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0];
  const out = new Float32Array(channels[0]?.length ?? 0);
  for (const ch of channels) for (let i = 0; i < out.length; i++) out[i] += ch[i] / channels.length;
  return out;
}

export interface ProcessedPcm {
  pcm: Float32Array;
  sampleRate: number;
  region: SpeechRegion | null;
  gain: number;
  leadTrimmedMs: number;
  tailTrimmedMs: number;
  inputMs: number;
  outputMs: number;
  /** Loudest analysis frame of the WHOLE decoded clip (RMS), before gain. */
  peakFrameRms: number;
  /** Speech not clearly above the noise floor (or none found): do not send. */
  tooQuiet: boolean;
  /** speechRms / noiseFloor, when there is a region and a non-zero floor. */
  speechToNoise: number | null;
}

/** Is this region's speech clearly above the noise? A zero floor (digital
 *  silence around the speech) counts as clear. */
export function speechToNoise(region: SpeechRegion | null): number | null {
  if (!region || region.noiseFloor <= 0) return null;
  return Math.round((region.speechRms / region.noiseFloor) * 100) / 100;
}

/** The whole pure pipeline on decoded 16 kHz mono PCM. No speech found: the
 *  clip is sent whole and unamplified (a silent clip must stay silent). */
export function processPcm(
  pcm: Float32Array,
  sampleRate: number,
  c: typeof CLIP = CLIP,
  /** A speech region found by another segmenter (Silero); default: by level. */
  regionOverride?: SpeechRegion | null,
): ProcessedPcm {
  const inputMs = Math.round((pcm.length * 1000) / sampleRate);
  const peakFrameRms = Math.max(0, ...frameRmsList(pcm, sampleRate, c.frameMs).rms);
  const region =
    regionOverride === undefined ? detectSpeechRegion(pcm, sampleRate, c) : regionOverride;
  const snr = speechToNoise(region);
  const tooQuiet = !region || (snr !== null && snr < c.minSpeechToNoise);
  const trimmed = region
    ? trimToSpeech(pcm, sampleRate, region, c)
    : { pcm, leadTrimmedMs: 0, tailTrimmedMs: 0 };
  const gain = safeGain(trimmed.pcm, region, c);
  const out = applyGain(trimmed.pcm, gain);
  return {
    pcm: out,
    sampleRate,
    region,
    gain: Math.round(gain * 100) / 100,
    leadTrimmedMs: trimmed.leadTrimmedMs,
    tailTrimmedMs: trimmed.tailTrimmedMs,
    inputMs,
    outputMs: Math.round((out.length * 1000) / sampleRate),
    peakFrameRms: Math.round(peakFrameRms * 10000) / 10000,
    tooQuiet,
    speechToNoise: snr,
  };
}

/** Browser decode + resample to 16 kHz mono via OfflineAudioContext (the
 *  browser's own resampler). Throws when unavailable; the caller falls back. */
export async function decodeToMono16k(blob: Blob): Promise<Float32Array> {
  const Offline =
    typeof OfflineAudioContext !== "undefined"
      ? OfflineAudioContext
      : (globalThis as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
          .webkitOfflineAudioContext;
  if (!Offline) throw new Error("no_offline_audio_context");
  const context = new Offline(1, CLIP.sampleRate, CLIP.sampleRate);
  const decoded = await context.decodeAudioData(await blob.arrayBuffer());
  const channels: Float32Array[] = [];
  for (let i = 0; i < decoded.numberOfChannels; i++) channels.push(decoded.getChannelData(i));
  if (decoded.sampleRate !== CLIP.sampleRate) throw new Error("not_resampled");
  return downmix(channels);
}

export interface PreparedClip {
  blob: Blob;
  mimeType: string;
  processing: ClipProcessingReport;
}

export interface ClipProcessingReport {
  /** True when the WAV was sent; false when the original clip was. */
  applied: boolean;
  /** Why it was not applied, when it was not. */
  fallbackReason: string | null;
  sampleRate: number | null;
  gain: number | null;
  speechFound: boolean | null;
  leadTrimmedMs: number | null;
  tailTrimmedMs: number | null;
  inputMs: number | null;
  outputMs: number | null;
  /** Loudest 20 ms frame of the decoded clip; the recorder's second silence gate. */
  peakFrameRms: number | null;
  /** Speech too close to the noise floor (or none): the recorder does not send it. */
  tooQuiet: boolean | null;
  speechToNoise: number | null;
  /** Which segmenter found the speech: "loudness", "silero", or
   *  "loudness (silero failed: ...)" after a Silero fallback. */
  segmenter: string | null;
  originalMimeType: string;
  originalBytes: number;
}

/** Decode, process and encode; on any failure return the original. Never throws. */
/** Finds the speech region in decoded 16 kHz PCM another way (Silero VAD).
 *  Throwing means "fall back to loudness". */
export type RegionFinder = (pcm: Float32Array, sampleRate: number) => Promise<SpeechRegion | null>;

export async function prepareClipForStt(
  blob: Blob,
  mimeType: string,
  decode: (blob: Blob) => Promise<Float32Array> = decodeToMono16k,
  c: typeof CLIP = CLIP,
  findRegion?: RegionFinder,
): Promise<PreparedClip> {
  let segmenterLabel = "loudness";
  const original = (fallbackReason: string): PreparedClip => ({
    blob,
    mimeType,
    processing: {
      applied: false,
      fallbackReason,
      sampleRate: null,
      gain: null,
      speechFound: null,
      leadTrimmedMs: null,
      tailTrimmedMs: null,
      inputMs: null,
      outputMs: null,
      peakFrameRms: null,
      tooQuiet: null,
      speechToNoise: null,
      segmenter: null,
      originalMimeType: mimeType,
      originalBytes: blob.size,
    },
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const pcm = await Promise.race([
      decode(blob),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("process_timeout")), c.processTimeoutMs);
      }),
    ]);
    if (!pcm.length) return original("decoded_empty");
    let region: SpeechRegion | null | undefined;
    if (findRegion) {
      try {
        region = await findRegion(pcm, c.sampleRate);
        segmenterLabel = "silero";
      } catch (error) {
        // Silero failed to load or run: the loudness segmenter, as always.
        region = undefined;
        segmenterLabel = `loudness (silero failed: ${
          error instanceof Error ? error.message.slice(0, 40) : "error"
        })`;
      }
    }
    const result = processPcm(pcm, c.sampleRate, c, region);
    const wav = new Blob([encodeWav(result.pcm, c.sampleRate)], { type: "audio/wav" });
    return {
      blob: wav,
      mimeType: "audio/wav",
      processing: {
        applied: true,
        fallbackReason: null,
        sampleRate: c.sampleRate,
        gain: result.gain,
        speechFound: result.region !== null,
        leadTrimmedMs: result.leadTrimmedMs,
        tailTrimmedMs: result.tailTrimmedMs,
        inputMs: result.inputMs,
        outputMs: result.outputMs,
        peakFrameRms: result.peakFrameRms,
        tooQuiet: result.tooQuiet,
        speechToNoise: result.speechToNoise,
        segmenter: segmenterLabel,
        originalMimeType: mimeType,
        originalBytes: blob.size,
      },
    };
  } catch (error) {
    return original(error instanceof Error ? error.message.slice(0, 60) : "decode_failed");
  } finally {
    clearTimeout(timer);
  }
}

/** The recorder's second silence gate: the decoded clip has no frame at or
 *  above `minAudibleRms` (the same 0.002 the live gate uses). Only judged when
 *  the clip was actually decoded; an undecodable clip is never called silent. */
export function isSilentAfterDecode(report: ClipProcessingReport, minAudibleRms: number): boolean {
  return report.applied && report.peakFrameRms !== null && report.peakFrameRms < minAudibleRms;
}

/** The recorder's "too quiet" gate: speech was not clearly above the noise
 *  floor (or no speech was found) in a clip we could decode. Not sent; the
 *  child is asked to speak up or come closer. Never judged when undecodable. */
export function isTooQuiet(report: ClipProcessingReport): boolean {
  return report.applied && report.tooQuiet === true;
}
