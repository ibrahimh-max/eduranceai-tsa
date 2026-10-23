// Find the speech in one raw recording, per configuration. Offline, on the
// decoded 16 kHz mono PCM, so every configuration sees the same audio.
//
//   loudness  the production pipeline (clipProcessing.processPcm): speech
//             region by level, trimmed with pre/post-roll, safe gain.
//   silero    Silero VAD (S5), when available.
//
// Returns the audio to send, or null when there is nothing worth sending.

import { CLIP, processPcm, withPadding, type SpeechRegion } from "../clipProcessing";
import { sileroRegionFinder } from "../sileroVad";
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
export function segmentLoudness(
  raw: RawRecording,
  regionOverride?: SpeechRegion | null,
  label = "speech_found",
  c: typeof CLIP = CLIP,
): Segmented {
  const result = processPcm(raw.pcm, raw.sampleRate, c, regionOverride);
  if (result.peakFrameRms < MIN_AUDIBLE_RMS) {
    return { pcm: null, stopReason: "silent", speechMs: null, failureClass: "silence" };
  }
  // The recorder's "too quiet" gate: no speech region, or speech not clearly
  // above the noise floor. Not sent.
  if (result.tooQuiet) {
    return {
      pcm: null,
      stopReason: result.region
        ? `too_quiet (snr ${result.speechToNoise ?? "n/a"})`
        : "too_quiet (no speech)",
      speechMs: null,
      failureClass: "too_quiet",
    };
  }
  const region = result.region!;
  const speechMs = Math.round(((region.end - region.start) * 1000) / raw.sampleRate);
  return { pcm: result.pcm, stopReason: label, speechMs, gain: result.gain };
}

/** Silero finds the speech; the same too-quiet, trim and gain rules apply.
 *  Falls back to loudness if Silero cannot load or run. */
export async function segmentSilero(raw: RawRecording, endMs: number): Promise<Segmented> {
  try {
    const region = await sileroRegionFinder(endMs)(raw.pcm, raw.sampleRate);
    return segmentLoudness(raw, region, `silero_speech (${endMs} ms)`);
  } catch (error) {
    const fallback = segmentLoudness(raw);
    return {
      ...fallback,
      stopReason: `${fallback.stopReason} [silero failed: ${
        error instanceof Error ? error.message.slice(0, 40) : "error"
      }]`,
    };
  }
}

export async function segmentForConfig(raw: RawRecording, config: SttConfig): Promise<Segmented> {
  switch (config.capture) {
    case "silero":
      return segmentSilero(raw, config.sileroEndMs ?? 700);
    case "loudness":
    default:
      // T1: trim-current / trim-wide re-trim the same take with other padding.
      return segmentLoudness(raw, undefined, "speech_found", withPadding(CLIP, config.trim));
  }
}
