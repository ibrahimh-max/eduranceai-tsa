// Find the speech in one raw recording, per configuration. Offline, on the
// decoded 16 kHz mono PCM, so every configuration sees the same audio.
//
//   loudness  the production pipeline (clipProcessing.processPcm): speech
//             region by level, trimmed with pre/post-roll, safe gain.
//   silero    Silero VAD (S5), when available.
//
// Returns the audio to send, or null when there is nothing worth sending.

import { CLIP, processPcm } from "../clipProcessing";
import { MIN_AUDIBLE_RMS } from "../audioSignal";
import type { SttConfig } from "../sttConfig";
import type { RawRecording } from "./sweepRunner";

export interface Segmented {
  /** 16 kHz mono PCM to send, or null (not heard; nothing is sent). */
  pcm: Float32Array | null;
  /** "speech_found", "no_speech", "too_quiet", or a segmenter-specific reason. */
  stopReason: string;
  speechMs: number | null;
  /** When pcm is null: why, as a failure class. */
  failureClass?: string;
  gain?: number;
}

/** Exactly what production does with a decoded clip (useMicRecorder): the
 *  decoded silence gate, then trim + safe gain; a clip with sound but no clear
 *  speech region is sent whole and unamplified. */
export function segmentLoudness(raw: RawRecording): Segmented {
  const result = processPcm(raw.pcm, raw.sampleRate, CLIP);
  if (result.peakFrameRms < MIN_AUDIBLE_RMS) {
    return { pcm: null, stopReason: "silent", speechMs: null, failureClass: "silence" };
  }
  if (!result.region) {
    return { pcm: result.pcm, stopReason: "no_speech_region", speechMs: null, gain: result.gain };
  }
  const speechMs = Math.round(((result.region.end - result.region.start) * 1000) / raw.sampleRate);
  return { pcm: result.pcm, stopReason: "speech_found", speechMs, gain: result.gain };
}

export async function segmentForConfig(raw: RawRecording, config: SttConfig): Promise<Segmented> {
  switch (config.capture) {
    case "loudness":
    default:
      return segmentLoudness(raw);
  }
}
