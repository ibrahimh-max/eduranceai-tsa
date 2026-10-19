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

export const CLIP = {
  /** What Whisper models consume natively. */
  sampleRate: 16000,
  /** Analysis frame for finding speech in the decoded clip. */
  frameMs: 20,
  minSpeechRms: 0.005,
  noiseMultiplier: 3,
  maxSpeechThreshold: 0.02,
  /** Fraction of frames treated as the room's noise floor (quietest 20 %). */
  noisePercentile: 0.2,
  /** Kept before the first speech frame so the first syllable's onset (a soft
   *  consonant, "b" in "bee") is never clipped. */
  preRollMs: 250,
  /** Kept after the last speech frame for the word's decay. Long silent tails
   *  are where Whisper invents "Thank you.", so this stays short. */
  postRollMs: 300,
  /** Normalise the loudest sample to this (-1 dBFS). */
  targetPeak: 0.89,
  /** Never amplify more than this (x8 = +18 dB). */
  maxGain: 8,
  /** Only amplify when speech stands at least this far above the noise floor;
   *  otherwise we would be turning room noise into "speech". */
  minSpeechToNoise: 2,
  /** Trimmed clips are never shorter than this (Whisper does poorly on tiny clips). */
  minOutputMs: 600,
  /** Give up and send the original after this long. */
  processTimeoutMs: 1500,
} as const;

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

/** First to last speech frame, or null when no frame is speech. */
export function detectSpeechRegion(
  pcm: Float32Array,
  sampleRate: number,
  c: typeof CLIP = CLIP,
): SpeechRegion | null {
  if (pcm.length === 0) return null;
  const { rms, frameSize } = frameRmsList(pcm, sampleRate, c.frameMs);
  const sorted = [...rms].sort((a, b) => a - b);
  const noiseFloor = sorted[Math.floor((sorted.length - 1) * c.noisePercentile)] ?? 0;
  const threshold = Math.max(
    c.minSpeechRms,
    Math.min(c.maxSpeechThreshold, noiseFloor * c.noiseMultiplier),
  );
  const first = rms.findIndex((v) => v >= threshold);
  if (first < 0) return null;
  let last = first;
  for (let i = rms.length - 1; i >= first; i--) {
    if (rms[i] >= threshold) {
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
}

/** The whole pure pipeline on decoded 16 kHz mono PCM. No speech found: the
 *  clip is sent whole and unamplified (a silent clip must stay silent). */
export function processPcm(
  pcm: Float32Array,
  sampleRate: number,
  c: typeof CLIP = CLIP,
): ProcessedPcm {
  const inputMs = Math.round((pcm.length * 1000) / sampleRate);
  const peakFrameRms = Math.max(0, ...frameRmsList(pcm, sampleRate, c.frameMs).rms);
  const region = detectSpeechRegion(pcm, sampleRate, c);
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
  originalMimeType: string;
  originalBytes: number;
}

/** Decode, process and encode; on any failure return the original. Never throws. */
export async function prepareClipForStt(
  blob: Blob,
  mimeType: string,
  decode: (blob: Blob) => Promise<Float32Array> = decodeToMono16k,
  c: typeof CLIP = CLIP,
): Promise<PreparedClip> {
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
    const result = processPcm(pcm, c.sampleRate, c);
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
