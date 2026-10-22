// Records one raw clip for the measurement sweep: a fixed window with the
// configuration's microphone settings, decoded by the browser into 16 kHz mono
// PCM (no sampleRate constraint is relied on: browsers often ignore it, so the
// decode resamples explicitly). The PCM stays in memory; nothing is stored.

import { decodeToMono16k } from "../clipProcessing";
import { appliedTrackSettings, describeConstraints } from "../captureDebug";
import { audioConstraints, type SttConfig } from "../sttConfig";
import type { RawRecording } from "./sweepRunner";

export const SWEEP_RECORD_MS = 3500;

function pickMime(): string | undefined {
  if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) return undefined;
  return ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"].find((t) =>
    MediaRecorder.isTypeSupported(t),
  );
}

export async function recordRaw(
  config: SttConfig,
  ms: number = SWEEP_RECORD_MS,
): Promise<RawRecording> {
  const constraints = audioConstraints(config);
  const stream = await navigator.mediaDevices.getUserMedia({ audio: constraints });
  try {
    const trackSettings = appliedTrackSettings(stream);
    const mimeType = pickMime();
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    const stopped = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });
    recorder.start();
    await new Promise((r) => setTimeout(r, ms));
    if (recorder.state !== "inactive") recorder.stop();
    await stopped;
    const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" });
    const pcm = await decodeToMono16k(blob);
    return {
      pcm,
      sampleRate: 16000,
      capture: {
        constraintsRequested: describeConstraints(constraints),
        trackSettings,
        recorderMimeType: recorder.mimeType || mimeType || null,
        recordingMode: "single_blob",
        chunkCount: chunks.length,
        originalBlob: blob,
      },
    };
  } finally {
    stream.getTracks().forEach((t) => t.stop());
  }
}
