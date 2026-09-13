// This is deliberately a quiet-speech threshold, not a pronunciation
// classifier. A fixed 0.01 RMS gate rejected short letters spoken softly or
// from a child-sized distance from the microphone. STT remains the authority
// on what was said; this gate only rejects genuinely silent captures.
export const MIN_AUDIBLE_RMS = 0.002;

export function signalRms(samples: Float32Array): number {
  if (!samples.length) return 0;
  let power = 0;
  for (const value of samples) power += value * value;
  return Math.sqrt(power / samples.length);
}

/** Conservative silence gate, not a pronunciation classifier. */
export function hasAudibleSignal(samples: Float32Array): boolean {
  return signalRms(samples) >= MIN_AUDIBLE_RMS;
}

export interface RecordingSignalSummary {
  hasData: boolean;
  trackHealthy: boolean;
  analysisAvailable: boolean;
  audibleFrames: number;
}

export type RecordingSignalResult = "usable" | "empty" | "muted" | "silent";

/** Pure capture gate shared by the recorder and regression tests. */
export function classifyRecordingSignal({
  hasData,
  trackHealthy,
  analysisAvailable,
  audibleFrames,
}: RecordingSignalSummary): RecordingSignalResult {
  if (!hasData) return "empty";
  if (!trackHealthy) return "muted";
  if (analysisAvailable && audibleFrames < 1) return "silent";
  return "usable";
}
