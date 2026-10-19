// Silero VAD (via @ricky0123/vad-web 0.0.31) as an alternative way to find the
// speech in a recording. Experiment only: selected by an STT configuration
// (capture: "silero"), never the default. Runs offline on the decoded 16 kHz
// clip, so the sweep can compare it with the loudness segmenter on the SAME
// audio. Loaded lazily (the ONNX runtime is ~14 MB): only this path pays for it.
//
// Option names are the installed version's (0.0.31 uses milliseconds:
// redemptionMs / minSpeechMs / preSpeechPadMs; older versions used frames).
// NonRealTimeVAD in 0.0.31 always runs the legacy model, 1536-sample frames =
// 96 ms at 16 kHz, so "minimum speech of 1 frame" is minSpeechMs = 96.
//
// Assets (model + WASM) are served from /vad/ (scripts/copy-vad-assets.mjs).
// Any failure to load or run throws, and the caller falls back to loudness.

import {
  CLIP,
  frameRmsList,
  noiseFloorOf,
  type RegionFinder,
  type SpeechRegion,
} from "./clipProcessing";

export const SILERO = {
  positiveSpeechThreshold: 0.35,
  negativeSpeechThreshold: 0.25,
  /** One legacy-model frame (96 ms). */
  minSpeechMs: 96,
  /** Our own pre-roll is added when trimming (CLIP.preRollMs), not here. */
  preSpeechPadMs: 0,
  assetBase: "/vad/",
  modelFile: "silero_vad_legacy.onnx",
  /** Give up (and fall back to loudness) if loading takes longer. */
  loadTimeoutMs: 8000,
} as const;

export interface VadSegment {
  /** ms from the start of the clip */
  start: number;
  end: number;
}

/** The region from the first segment's start to the last segment's end (a
 *  letter can come out as two short segments), with the clip's noise floor
 *  and speech level so the same "too quiet" and gain rules apply. */
export function regionFromSegments(
  segments: readonly VadSegment[],
  pcm: Float32Array,
  sampleRate: number,
): SpeechRegion | null {
  if (!segments.length || !pcm.length) return null;
  const toSample = (ms: number) =>
    Math.max(0, Math.min(pcm.length, Math.round((ms * sampleRate) / 1000)));
  const start = toSample(Math.min(...segments.map((s) => s.start)));
  const end = toSample(Math.max(...segments.map((s) => s.end)));
  if (end <= start) return null;
  let power = 0;
  for (let i = start; i < end; i++) power += pcm[i] * pcm[i];
  const { rms } = frameRmsList(pcm, sampleRate, CLIP.frameMs);
  return {
    start,
    end,
    noiseFloor: noiseFloorOf(rms, CLIP),
    threshold: 0,
    speechRms: Math.sqrt(power / (end - start)),
  };
}

let modelBytes: Promise<ArrayBuffer> | null = null;

function withTimeout<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${what}_timeout`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

/** All Silero speech segments in a 16 kHz clip. Throws if the VAD cannot load. */
export async function sileroSegments(
  pcm: Float32Array,
  sampleRate: number,
  endMs: number,
): Promise<VadSegment[]> {
  const { NonRealTimeVAD } = await withTimeout(
    import("@ricky0123/vad-web"),
    SILERO.loadTimeoutMs,
    "vad_import",
  );
  // The model is fetched once per page; a fresh VAD per clip keeps no state
  // from the previous recording.
  modelBytes ??= fetch(`${SILERO.assetBase}${SILERO.modelFile}`).then((r) => {
    if (!r.ok) throw new Error(`vad_model_http_${r.status}`);
    return r.arrayBuffer();
  });
  modelBytes.catch(() => {
    modelBytes = null;
  });
  const vad = await withTimeout(
    NonRealTimeVAD.new({
      positiveSpeechThreshold: SILERO.positiveSpeechThreshold,
      negativeSpeechThreshold: SILERO.negativeSpeechThreshold,
      minSpeechMs: SILERO.minSpeechMs,
      preSpeechPadMs: SILERO.preSpeechPadMs,
      redemptionMs: endMs,
      submitUserSpeechOnPause: false,
      modelURL: `${SILERO.assetBase}${SILERO.modelFile}`,
      modelFetcher: () => modelBytes!,
      ortConfig: (ort) => {
        // An absolute URL: the dev server rewrites root-relative dynamic
        // imports to "/vad/...mjs?import" and refuses public files imported as
        // modules; a full URL is left alone (and is the same in production).
        ort.env.wasm.wasmPaths = new URL(SILERO.assetBase, location.origin).href;
        // One thread: no SharedArrayBuffer / cross-origin isolation needed.
        ort.env.wasm.numThreads = 1;
      },
    }),
    SILERO.loadTimeoutMs,
    "vad_load",
  );
  return trimRedemption(
    await collect(vad.run(pcm, sampleRate)),
    (pcm.length * 1000) / sampleRate,
    endMs,
  );
}

async function collect(run: AsyncIterable<VadSegment>): Promise<VadSegment[]> {
  const segments: VadSegment[] = [];
  for await (const s of run) segments.push({ start: s.start, end: s.end });
  return segments;
}

/** A segment closed by silence ends only after the end-of-speech delay
 *  (redemptionMs) has passed, and its `end` includes that delay (measured in
 *  a browser: a 250-750 ms tone came back as 288-1440 ms with a 700 ms delay).
 *  Take the delay back off, so the clip sent does not carry it as a silent
 *  tail. A segment still open at the end of the clip is left as is. */
export function trimRedemption(
  segments: readonly VadSegment[],
  clipMs: number,
  endMs: number,
): VadSegment[] {
  return segments.map((s) =>
    s.end >= clipMs - 1
      ? s
      : { start: s.start, end: Math.max(s.start + SILERO.minSpeechMs, s.end - endMs) },
  );
}

/** A RegionFinder for prepareClipForStt / the sweep, with a given end-of-speech delay. */
export function sileroRegionFinder(endMs = 700): RegionFinder {
  return async (pcm, sampleRate) =>
    regionFromSegments(await sileroSegments(pcm, sampleRate, endMs), pcm, sampleRate);
}
