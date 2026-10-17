// Voice Tutor — short-clip mic recorder. Feature-detected and SSR-safe.
// Recording starts as soon as getUserMedia resolves; optional Web Audio
// analysis must never delay or prevent capture.
//
// Moved verbatim from modules/reading/useMicRecorder.ts as part of the
// Voice Tutor consolidation (Feature: Voice Tutor System) — nothing here
// was ever reading-specific; it's plain Web Audio/MediaRecorder capture,
// reusable by any domain that needs a short recorded clip.

import { useCallback, useEffect, useRef, useState } from "react";
import { classifyRecordingSignal, hasAudibleSignal, signalRms } from "./audioSignal";
import { withSpeechTimeout } from "./speechTimeout";
import {
  classifyGetUserMediaError,
  classifyRecordingSignalResult,
  type VoiceFailureClass,
  type VoiceStage,
} from "./voiceErrors";

const MAX_RECORD_MS = 4500;
const ANALYSER_START_TIMEOUT_MS = 750;
const MAX_UNOBSERVED_AUDIO_MS = 100;

// No Chromium browser can record audio/wav, so it never won this list and is
// left out. All of these are accepted by Groq's transcription endpoint,
// which identifies format from the upload's filename extension rather
// than this Content-Type string — see lib/readingSpeech.functions.ts.
const MIME_PREFERENCE = [
  "audio/ogg;codecs=opus",
  "audio/mp4",
  "audio/webm;codecs=opus",
  "audio/webm",
];

function debugMicrophone(event: string, details: Record<string, unknown> = {}) {
  // Log tag kept exactly as it was in modules/reading/useMicRecorder.ts —
  // this move is a consolidation, not a behavior change, and that includes
  // dev-console output a developer might be watching during verification.
  if (import.meta.env.DEV) console.debug(`[reading-microphone:${event}]`, details);
}

async function microphonePermissionState(): Promise<PermissionState | "unsupported" | "unknown"> {
  if (!navigator.permissions?.query) return "unsupported";
  try {
    const status = await navigator.permissions.query({ name: "microphone" as PermissionName });
    return status.state;
  } catch {
    return "unknown";
  }
}

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) return undefined;
  return MIME_PREFERENCE.find((type) => MediaRecorder.isTypeSupported(type));
}

/** Everything the recorder learned about one capture attempt, win or lose.
 *  Diagnostics only: no audio, nothing that identifies the child. `failure` is
 *  null for a usable clip. Mutated in place as the capture progresses, so the
 *  value left behind always says how far it got and why it stopped. */
export interface VoiceCaptureDiagnostics {
  /** The furthest stage the capture reached. */
  stage: VoiceStage;
  failure: VoiceFailureClass | null;
  /** Raw reason where one exists: a DOMException name, a gate verdict. */
  detail: string | null;
  secureContext: boolean;
  permissionState: PermissionState | "unsupported" | "unknown" | null;
  mimeRequested: string | null;
  mimeActual: string | null;
  bytes: number;
  durationMs: number;
  peakRms: number;
  audibleFrames: number;
  signalAnalysis: "detected" | "unavailable" | null;
  userAgent: string;
  startedAt: string;
}

function newDiagnostics(): VoiceCaptureDiagnostics {
  return {
    stage: "environment",
    failure: null,
    detail: null,
    secureContext: typeof window !== "undefined" && window.isSecureContext === true,
    permissionState: null,
    mimeRequested: null,
    mimeActual: null,
    bytes: 0,
    durationMs: 0,
    peakRms: 0,
    audibleFrames: 0,
    signalAnalysis: null,
    userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
    startedAt: new Date().toISOString(),
  };
}

export interface RecordedClip {
  blob: Blob;
  mimeType: string;
  durationMs: number;
  signalPeakRms: number;
  signalAnalysis: "detected" | "unavailable";
}

export function useMicRecorder() {
  const [recording, setRecording] = useState(false);
  const supported =
    typeof window !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== "undefined";
  const streamRef = useRef<MediaStream | null>(null);
  const cancelRef = useRef<(() => void) | null>(null);
  const lastCaptureRef = useRef<VoiceCaptureDiagnostics | null>(null);

  useEffect(
    () => () => {
      cancelRef.current?.();
    },
    [],
  );

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  /** Records one short clip. Permission denial, mute, silence, cancellation,
   *  and recorder failures resolve to null and remain neutral to learning. */
  const record = useCallback(async (): Promise<RecordedClip | null> => {
    const diag = newDiagnostics();
    lastCaptureRef.current = diag;
    if (!supported) {
      debugMicrophone("unsupported");
      diag.failure = diag.secureContext ? "recorder_unsupported" : "insecure_context";
      diag.detail = diag.secureContext
        ? typeof MediaRecorder === "undefined"
          ? "no_MediaRecorder"
          : "no_getUserMedia"
        : "not_a_secure_context";
      return null;
    }

    const contextRef: { current: AudioContext | null } = { current: null };
    let sampler: ReturnType<typeof setInterval> | undefined;
    let stopTimer: number | undefined;
    let expired = false;

    void microphonePermissionState().then((state) => {
      diag.permissionState = state;
      debugMicrophone("permission", { state });
    });

    try {
      diag.stage = "permission";
      const pendingStream = navigator.mediaDevices.getUserMedia({ audio: true });
      cancelRef.current = () => {
        expired = true;
        stopStream();
      };
      void pendingStream.then(
        (stream) => {
          if (expired) stream.getTracks().forEach((track) => track.stop());
        },
        () => {},
      );

      const stream = await withSpeechTimeout(pendingStream);
      if (expired) {
        stream.getTracks().forEach((track) => track.stop());
        diag.failure = "cancelled";
        return null;
      }
      diag.stage = "recorder";

      streamRef.current = stream;
      const tracks = stream.getAudioTracks();
      if (!tracks.length || tracks.some((track) => !track.enabled || track.readyState !== "live")) {
        debugMicrophone("unusable-track", {
          trackCount: tracks.length,
          states: tracks.map((track) => ({
            enabled: track.enabled,
            muted: track.muted,
            readyState: track.readyState,
          })),
        });
        diag.failure = "no_device";
        diag.detail = tracks.length ? "track_not_live_or_disabled" : "no_audio_tracks";
        return null;
      }

      const requestedMimeType = pickMimeType();
      diag.mimeRequested = requestedMimeType ?? null;
      const recorder = new MediaRecorder(
        stream,
        requestedMimeType ? { mimeType: requestedMimeType } : undefined,
      );
      const chunks: BlobPart[] = [];
      const recordingStartedAt = Date.now();
      let analysisAvailable = false;
      let analysisStartedAfterMs: number | null = null;
      let audibleFrames = 0;
      let signalPeakRms = 0;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };

      const result = await new Promise<RecordedClip | null>((resolve) => {
        let settled = false;
        const finish = (value: RecordedClip | null) => {
          if (settled) return;
          settled = true;
          resolve(value);
        };

        recorder.onstop = () => {
          window.clearTimeout(stopTimer);
          clearInterval(sampler);
          diag.stage = "signal";
          const durationMs = Date.now() - recordingStartedAt;
          const analysisCoversCapture =
            analysisAvailable &&
            analysisStartedAfterMs !== null &&
            analysisStartedAfterMs <= MAX_UNOBSERVED_AUDIO_MS;
          const trackHealthy = tracks.every(
            (track) => track.enabled && !track.muted && track.readyState === "live",
          );
          const signalResult = classifyRecordingSignal({
            hasData: chunks.length > 0,
            trackHealthy,
            analysisAvailable: analysisCoversCapture,
            audibleFrames,
          });
          const effectiveMimeType = recorder.mimeType || requestedMimeType || "audio/webm";
          const blob = new Blob(chunks, { type: effectiveMimeType });

          debugMicrophone("stopped", {
            durationMs,
            blobSize: blob.size,
            mimeType: effectiveMimeType,
            signalResult,
            signalPeakRms,
            audibleFrames,
            analysisAvailable,
            analysisStartedAfterMs,
            analysisCoversCapture,
          });

          diag.mimeActual = effectiveMimeType;
          diag.bytes = blob.size;
          diag.durationMs = durationMs;
          diag.peakRms = signalPeakRms;
          diag.audibleFrames = audibleFrames;
          diag.signalAnalysis = analysisCoversCapture ? "detected" : "unavailable";
          diag.detail = signalResult;

          stopStream();
          if (expired || signalResult !== "usable" || blob.size === 0) {
            diag.failure = expired
              ? "cancelled"
              : (classifyRecordingSignalResult(signalResult) ?? "too_short");
            finish(null);
            return;
          }
          diag.stage = "upload";
          finish({
            blob,
            mimeType: effectiveMimeType,
            durationMs,
            signalPeakRms,
            signalAnalysis: analysisCoversCapture ? "detected" : "unavailable",
          });
        };
        recorder.onerror = (event) => {
          window.clearTimeout(stopTimer);
          debugMicrophone("recorder-error", { eventType: event.type });
          diag.failure = "recorder_error";
          diag.detail = event.type;
          stopStream();
          finish(null);
        };
        cancelRef.current = () => {
          expired = true;
          diag.failure ??= "cancelled";
          window.clearTimeout(stopTimer);
          if (recorder.state !== "inactive") recorder.stop();
          stopStream();
          finish(null);
        };

        // Start capture before initializing AudioContext. AudioContext.resume()
        // can be delayed by browser policy; it is only an advisory silence gate.
        recorder.start();
        diag.stage = "capture";
        setRecording(true);
        debugMicrophone("started", {
          mimeType: recorder.mimeType || requestedMimeType || "browser-default",
          maxDurationMs: MAX_RECORD_MS,
        });
        stopTimer = window.setTimeout(() => {
          if (recorder.state !== "inactive") recorder.stop();
        }, MAX_RECORD_MS);

        void (async () => {
          try {
            const context = new AudioContext();
            contextRef.current = context;
            if (context.state === "suspended") {
              await withSpeechTimeout(context.resume(), ANALYSER_START_TIMEOUT_MS);
            }
            if (expired || recorder.state === "inactive") return;
            const analyser = context.createAnalyser();
            analyser.fftSize = 1024;
            context.createMediaStreamSource(stream).connect(analyser);
            const samples = new Float32Array(analyser.fftSize);
            analysisAvailable = true;
            analysisStartedAfterMs = Date.now() - recordingStartedAt;
            sampler = setInterval(() => {
              analyser.getFloatTimeDomainData(samples);
              const rms = signalRms(samples);
              signalPeakRms = Math.max(signalPeakRms, rms);
              if (hasAudibleSignal(samples)) audibleFrames++;
            }, 30);
          } catch (error) {
            // Some browsers can record while Web Audio is unavailable or
            // suspended. Preserve the clip and let STT decide whether it has
            // measurable speech rather than rejecting valid audio locally.
            debugMicrophone("analysis-unavailable", {
              category: error instanceof Error ? error.name : "unknown",
            });
          }
        })();
      });

      return result;
    } catch (error) {
      debugMicrophone("capture-failed", {
        category: error instanceof Error ? error.name : "unknown",
      });
      diag.failure =
        diag.stage === "permission"
          ? classifyGetUserMediaError(error, { secureContext: diag.secureContext })
          : "recorder_error";
      diag.detail = error instanceof Error ? error.name : "unknown";
      return null;
    } finally {
      expired = true;
      window.clearTimeout(stopTimer);
      clearInterval(sampler);
      stopStream();
      setRecording(false);
      void contextRef.current?.close().catch(() => {});
      cancelRef.current = null;
    }
  }, [supported, stopStream]);

  /** How the most recent `record()` ended. A function (not state) so reading
   *  it never re-renders and it always reflects the latest attempt. */
  const lastCapture = useCallback(() => lastCaptureRef.current, []);

  return { supported, recording, record, lastCapture };
}
