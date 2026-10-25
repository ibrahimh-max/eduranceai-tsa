// Voice Tutor — short-clip mic recorder. Feature-detected and SSR-safe.
// Recording starts as soon as getUserMedia resolves; optional Web Audio
// analysis must never delay or prevent capture.
//
// Moved verbatim from modules/reading/useMicRecorder.ts as part of the
// Voice Tutor consolidation (Feature: Voice Tutor System) — nothing here
// was ever reading-specific; it's plain Web Audio/MediaRecorder capture,
// reusable by any domain that needs a short recorded clip.

import { useCallback, useEffect, useRef, useState } from "react";
import {
  MIN_AUDIBLE_RMS,
  classifyRecordingSignal,
  hasAudibleSignal,
  signalRms,
} from "./audioSignal";
import { withSpeechTimeout } from "./speechTimeout";
import { ENDPOINT, createEndpointer, type EndpointReason } from "./endpointing";
import {
  isSilentAfterDecode,
  isTooQuiet,
  prepareClipForStt,
  type ClipProcessingReport,
} from "./clipProcessing";
import { activeSttConfig, audioConstraints } from "./sttConfig";
import { sileroRegionFinder } from "./sileroVad";
import {
  appliedTrackSettings,
  describeConstraints,
  deviceClass,
  type AppliedTrackSettings,
  type DeviceClass,
} from "./captureDebug";
import {
  classifyGetUserMediaError,
  classifyRecordingSignalResult,
  type VoiceFailureClass,
  type VoiceStage,
} from "./voiceErrors";

// Hard maximum. End-of-speech detection (./endpointing) usually stops much
// sooner; when it cannot (no analyser, no speech found) this is the window,
// as every recording was before it existed (it was a fixed 4.5 s).
const MAX_RECORD_MS = ENDPOINT.maxMs;
const ANALYSER_START_TIMEOUT_MS = 750;
// After stop() is asked for, how long to wait for the recorder's `stop` event.
// Some mobile browsers occasionally never fire it; without this the attempt
// (and the "Try again" button) would wait forever.
export const STOP_WATCHDOG_MS = 2000;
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
  /** Why the recorder stopped: speech ended, or the hard maximum. */
  endReason: EndpointReason | null;
  /** Voiced span found by end-of-speech detection, or null if none. */
  speechMs: number | null;
  /** What was done to the clip before upload (trim, gain, 16 kHz WAV). */
  processing: ClipProcessingReport | null;
  /** The MIME type actually uploaded (audio/wav when processing applied). */
  mimeSent: string | null;
  /** ms after recording start when the live analyser began, or null if it never did. */
  analyserStartMs: number | null;
  userAgent: string;
  startedAt: string;
  /** D1 (diagnostics only): the audio constraints asked for, where they came
   *  from, and what the browser actually applied (track.getSettings()). */
  constraintsRequested: Record<string, unknown> | "browser-default" | null;
  constraintsSource: "config" | "diagnostics" | null;
  trackSettings: AppliedTrackSettings | null;
  /** MediaRecorder.mimeType once recording started (the browser's choice). */
  recorderMimeType: string | null;
  /** start() with no timeslice gives one blob; with a timeslice, chunks. */
  recordingMode: "single_blob" | "timesliced" | null;
  chunkCount: number | null;
  /** T6: mobile / tablet / desktop / unknown, from coarse hints only. */
  deviceClass: DeviceClass;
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
    endReason: null,
    speechMs: null,
    processing: null,
    mimeSent: null,
    analyserStartMs: null,
    userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
    startedAt: new Date().toISOString(),
    constraintsRequested: null,
    constraintsSource: null,
    trackSettings: null,
    recorderMimeType: null,
    recordingMode: null,
    chunkCount: null,
    deviceClass: deviceClass(),
  };
}

export interface RecordedClip {
  /** What to upload: the processed 16 kHz WAV, or the original recording. */
  blob: Blob;
  mimeType: string;
  /** Length of the recording as captured (before trimming). */
  durationMs: number;
  /** Peak level measured live, BEFORE any gain. */
  signalPeakRms: number;
  signalAnalysis: "detected" | "unavailable";
  /** Optional so test doubles and older callers keep working. */
  speechMs?: number | null;
  endReason?: EndpointReason;
  processing?: ClipProcessingReport;
  /** Diagnostics only (RecordOptions.keepOriginal): the recording as the
   *  browser produced it, before any processing. Never uploaded. */
  originalBlob?: Blob;
}

/** Diagnostics only (/diagnostics/voice). Production never passes these. */
export interface RecordOptions {
  /** D2: try other microphone processing for this one recording. */
  constraints?: MediaTrackConstraints | null;
  /** D3: also return the original recording (before trim/gain/WAV), in
   *  memory only, for the "download" button. */
  keepOriginal?: boolean;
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
  const record = useCallback(async (options?: RecordOptions): Promise<RecordedClip | null> => {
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
    let stopWatchdog: number | undefined;
    let expired = false;

    void microphonePermissionState().then((state) => {
      diag.permissionState = state;
      debugMicrophone("permission", { state });
    });

    try {
      diag.stage = "permission";
      // Microphone processing (auto gain, noise suppression, echo
      // cancellation) as the active configuration says; browser defaults
      // unless a configuration sets them.
      // A diagnostics override (D2) replaces them for this one recording.
      const sttConfig = activeSttConfig();
      const override = options?.constraints ?? null;
      const constraints = override ?? audioConstraints(sttConfig);
      diag.constraintsRequested = describeConstraints(constraints);
      diag.constraintsSource = override ? "diagnostics" : "config";
      const pendingStream = navigator.mediaDevices.getUserMedia({ audio: constraints });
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
      diag.trackSettings = appliedTrackSettings(stream);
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
      const endpointer = createEndpointer();
      let endReason: EndpointReason = "max_duration";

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

        // Asks the recorder to stop, and makes sure the attempt ends even if
        // its `stop` event never arrives.
        const requestStop = () => {
          if (recorder.state !== "inactive") recorder.stop();
          if (stopWatchdog === undefined) {
            stopWatchdog = window.setTimeout(() => {
              debugMicrophone("stop-watchdog");
              diag.failure ??= "recorder_error";
              diag.detail = "stop_event_missing";
              clearInterval(sampler);
              stopStream();
              finish(null);
            }, STOP_WATCHDOG_MS);
          }
        };

        recorder.onstop = () => {
          window.clearTimeout(stopTimer);
          window.clearTimeout(stopWatchdog);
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
          diag.recorderMimeType = recorder.mimeType || null;
          diag.chunkCount = chunks.length;
          diag.bytes = blob.size;
          diag.durationMs = durationMs;
          diag.peakRms = signalPeakRms;
          diag.audibleFrames = audibleFrames;
          diag.signalAnalysis = analysisCoversCapture ? "detected" : "unavailable";
          diag.analyserStartMs = analysisStartedAfterMs;
          diag.detail = signalResult;

          stopStream();
          if (expired || signalResult !== "usable" || blob.size === 0) {
            diag.failure = expired
              ? "cancelled"
              : (classifyRecordingSignalResult(signalResult) ?? "too_short");
            finish(null);
            return;
          }
          diag.endReason = endReason;
          diag.speechMs = endpointer.speechMs();
          // Decode -> 16 kHz mono -> trim to speech -> safe gain -> WAV. Any
          // failure sends the original recording unchanged (never throws).
          void prepareClipForStt(
            blob,
            effectiveMimeType,
            undefined,
            undefined,
            // Silero only when the active configuration asks for it; any
            // failure to load or run falls back to the loudness segmenter.
            sttConfig.capture === "silero"
              ? sileroRegionFinder(sttConfig.sileroEndMs ?? 700)
              : undefined,
          ).then((prepared) => {
            diag.processing = prepared.processing;
            diag.mimeSent = prepared.mimeType;
            debugMicrophone("prepared", { ...prepared.processing, endReason });
            if (expired) {
              diag.failure = "cancelled";
              finish(null);
              return;
            }
            // Second silence gate, on the decoded clip itself. The live gate
            // above only applies when the analyser started within 100 ms of
            // recording; on slower devices it switches itself off, and a silent
            // recording was uploaded -- where Whisper invents "Yes." or
            // "Thank you.". This one covers the whole clip, whenever it started.
            if (isSilentAfterDecode(prepared.processing, MIN_AUDIBLE_RMS)) {
              diag.failure = "silence";
              diag.detail = "silent_after_decode";
              finish(null);
              return;
            }
            // Speech not clearly above the room's noise (or no speech found):
            // not sent, never amplified into "speech". The child is asked to
            // speak up or come closer; it never counts against them.
            if (isTooQuiet(prepared.processing)) {
              diag.failure = "too_quiet";
              diag.detail = `too_quiet:snr=${prepared.processing.speechToNoise ?? "n/a"}`;
              finish(null);
              return;
            }
            diag.stage = "upload";
            finish({
              blob: prepared.blob,
              mimeType: prepared.mimeType,
              durationMs,
              signalPeakRms,
              signalAnalysis: analysisCoversCapture ? "detected" : "unavailable",
              speechMs: endpointer.speechMs(),
              endReason,
              processing: prepared.processing,
              ...(options?.keepOriginal ? { originalBlob: blob } : {}),
            });
          });
        };
        recorder.onerror = (event) => {
          window.clearTimeout(stopTimer);
          window.clearTimeout(stopWatchdog);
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
          window.clearTimeout(stopWatchdog);
          if (recorder.state !== "inactive") recorder.stop();
          stopStream();
          finish(null);
        };

        // Start capture before initializing AudioContext. AudioContext.resume()
        // can be delayed by browser policy; it is only an advisory silence gate.
        // No timeslice: the whole recording arrives as one blob at stop().
        recorder.start();
        diag.recordingMode = "single_blob";
        diag.recorderMimeType = recorder.mimeType || null;
        diag.stage = "capture";
        setRecording(true);
        debugMicrophone("started", {
          mimeType: recorder.mimeType || requestedMimeType || "browser-default",
          maxDurationMs: MAX_RECORD_MS,
        });
        stopTimer = window.setTimeout(requestStop, MAX_RECORD_MS);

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
              // Stop once the child has finished speaking (~700 ms quiet).
              if (
                endpointer.push(rms, Date.now() - recordingStartedAt) === "speech_end" &&
                recorder.state !== "inactive"
              ) {
                endReason = "speech_end";
                requestStop();
              }
            }, ENDPOINT.frameMs);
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
      window.clearTimeout(stopWatchdog);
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
