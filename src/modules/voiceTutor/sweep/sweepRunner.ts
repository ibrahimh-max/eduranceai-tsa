// Runs one sweep prompt: record ONCE per microphone setting, then put that
// same raw audio through every selected configuration (segmenter + model +
// hint on/off) so the comparison is fair. Recording and transcription are
// injected, so the whole flow is testable without a microphone or a provider.
//
// Nothing here stores audio: the raw PCM lives in memory for the duration of
// one prompt and goes only to the app's own transcription server function
// (which sends it to Groq). Rows carry no learner data.

import { encodeWav, frameRmsList } from "../clipProcessing";
import { heardSignalsFrom } from "../heardCheck";
import { sttHintFor } from "../sttHint";
import { micKey, type SttConfig } from "../sttConfig";
import type { VoiceTranscription } from "../useVoiceTutor";
import { judge, targetFor, type SweepRound, type SweepRow } from "./sweepModel";
import { segmentForConfig, type Segmented } from "./segmenters";

export const SWEEP_SAMPLE_RATE = 16000;

/** One raw recording: 16 kHz mono PCM, decoded in the browser. */
export interface RawRecording {
  pcm: Float32Array;
  sampleRate: number;
}

export interface TranscribeRequest {
  audioBase64: string;
  mimeType: string;
  hint?: string;
  model: SttConfig["model"];
}

export interface SweepDeps {
  /** Record one raw clip with these microphone settings. */
  record: (config: SttConfig) => Promise<RawRecording>;
  transcribe: (request: TranscribeRequest) => Promise<VoiceTranscription>;
  /** For latency; injectable for tests. */
  now?: () => number;
  /** Optional hook, e.g. to write a sweep-marked telemetry row. */
  onRow?: (row: SweepRow, config: SttConfig, transcription: VoiceTranscription | null) => void;
}

function toBase64(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  let binary = "";
  for (let i = 0; i < view.length; i += 0x8000) {
    binary += String.fromCharCode(...view.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** Loudest 20 ms frame and the 20th-percentile frame of the raw recording. */
export function levelsOf(raw: RawRecording): { peakRms: number; noiseFloor: number } {
  const { rms } = frameRmsList(raw.pcm, raw.sampleRate);
  if (!rms.length) return { peakRms: 0, noiseFloor: 0 };
  const sorted = [...rms].sort((a, b) => a - b);
  const round = (v: number) => Math.round(v * 10000) / 10000;
  return {
    peakRms: round(sorted[sorted.length - 1]),
    noiseFloor: round(sorted[Math.floor((sorted.length - 1) * 0.2)]),
  };
}

/** One configuration on one already-recorded clip. */
export async function runConfigOnRecording(
  raw: RawRecording,
  config: SttConfig,
  round: SweepRound,
  index: number,
  deps: SweepDeps,
): Promise<SweepRow> {
  const { row, transcription } = await judgeRecording(raw, config, round, index, deps);
  deps.onRow?.(row, config, transcription);
  return row;
}

async function judgeRecording(
  raw: RawRecording,
  config: SttConfig,
  round: SweepRound,
  index: number,
  deps: SweepDeps,
): Promise<{ row: SweepRow; transcription: VoiceTranscription | null }> {
  const now = deps.now ?? (() => Date.now());
  const expected = targetFor(round, index);
  const levels = levelsOf(raw);
  const clipMs = Math.round((raw.pcm.length * 1000) / raw.sampleRate);
  const segmented: Segmented = await segmentForConfig(raw, config);
  const base: Omit<SweepRow, "heard" | "verdict" | "failureClass" | "latencyMs" | "retries"> = {
    round,
    index,
    config: config.name,
    expected,
    noSpeechProb: null,
    avgLogprob: null,
    peakRms: levels.peakRms,
    noiseFloor: levels.noiseFloor,
    stopReason: segmented.stopReason,
    clipMs,
  };
  // Nothing worth sending: judged exactly like production's "not heard".
  if (!segmented.pcm) {
    return {
      transcription: null,
      row: {
        ...base,
        heard: null,
        verdict: "not_heard",
        failureClass: segmented.failureClass ?? "silence",
        latencyMs: null,
        retries: null,
      },
    };
  }
  const hint = config.sendHint ? sttHintFor("letter", expected) : undefined;
  const wav = encodeWav(segmented.pcm, raw.sampleRate);
  const started = now();
  let transcription: VoiceTranscription | null = null;
  try {
    transcription = await deps.transcribe({
      audioBase64: toBase64(wav),
      mimeType: "audio/wav",
      hint,
      model: config.model,
    });
  } catch {
    transcription = null;
  }
  const latencyMs = now() - started;
  const d = transcription?.diagnostics;
  const signals = heardSignalsFrom({
    clip: { durationMs: clipMs, signalPeakRms: levels.peakRms },
    capture: { audibleFrames: null, signalAnalysis: "detected" },
    diagnostics: d,
    speechMs: segmented.speechMs,
  });
  const verdict = judge(expected, transcription, signals, {
    hint,
    acceptYouForU: config.acceptYouForU,
  });
  return {
    transcription,
    row: {
      ...base,
      heard: transcription?.transcript ?? d?.guardedTranscript ?? null,
      verdict: verdict.verdict,
      failureClass: verdict.failureClass,
      noSpeechProb: d?.noSpeechProb ?? null,
      avgLogprob: d?.avgLogprob ?? null,
      latencyMs,
      retries: d?.retryCount ?? null,
    },
  };
}

/** One prompt across all selected configurations: one recording per distinct
 *  microphone setting, every configuration run on its group's recording. */
export async function runSweepPrompt(
  round: SweepRound,
  index: number,
  configs: readonly SttConfig[],
  deps: SweepDeps,
): Promise<SweepRow[]> {
  const groups = new Map<string, SttConfig[]>();
  for (const c of configs) groups.set(micKey(c), [...(groups.get(micKey(c)) ?? []), c]);
  const rows: SweepRow[] = [];
  for (const group of groups.values()) {
    const raw = await deps.record(group[0]);
    for (const config of group) {
      rows.push(await runConfigOnRecording(raw, config, round, index, deps));
    }
  }
  return rows;
}
