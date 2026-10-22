// The guided mic self-test, as a pure report builder. The page gathers facts
// from the real device (environment, recorder diagnostics, /api/health/voice,
// the server function's answer); this turns them into one pass/fail row per
// stage of the speech path, each with the reason.

import { normalizeTranscript } from "@/modules/reading/matching";
import {
  VOICE_FAILURE_EXPLANATION,
  classifyTranscribeThrow,
  classifyTranscriptionCategory,
  type VoiceFailureClass,
} from "./voiceErrors";
import type { VoiceCaptureDiagnostics } from "./useMicRecorder";
import type { VoiceTranscription } from "./useVoiceTutor";
import type { VoiceHealthReport as VoiceHealth } from "@/lib/voiceHealth";
import { assessHeard, heardSignalsFrom } from "./heardCheck";
import { CLIP } from "./clipProcessing";

export type SelfTestStatus = "pass" | "fail" | "skip";

export interface SelfTestRow {
  id: string;
  label: string;
  status: SelfTestStatus;
  /** Why — the failure class when failing, the measured fact when passing. */
  reason: string;
  failureClass?: VoiceFailureClass;
}

export interface SelfTestFacts {
  secureContext: boolean;
  hasMediaRecorder: boolean;
  hasGetUserMedia: boolean;
  /** null = could not be enumerated. */
  audioInputCount: number | null;
  /** null = the test has not recorded yet. */
  capture: VoiceCaptureDiagnostics | null;
  /** null = health endpoint not asked yet. */
  health: VoiceHealth | null;
  healthFetchFailed?: boolean;
  transcription?: VoiceTranscription | null;
  transcribeThrown?: unknown;
  /** The letter the child was asked to say. */
  expected: string;
}

const row = (
  id: string,
  label: string,
  status: SelfTestStatus,
  reason: string,
  failureClass?: VoiceFailureClass,
): SelfTestRow => ({ id, label, status, reason, failureClass });

const failRow = (id: string, label: string, failureClass: VoiceFailureClass, detail?: string) =>
  row(
    id,
    label,
    "fail",
    `${failureClass}: ${VOICE_FAILURE_EXPLANATION[failureClass]}${detail ? ` (${detail})` : ""}`,
    failureClass,
  );

/** End-of-speech and pre-upload processing, as one row. A fallback to the
 *  original recording is not a failure (it is what was always sent), so it is
 *  shown as "—" with the reason rather than FAIL. */
function preparedRow(cap: VoiceCaptureDiagnostics): SelfTestRow {
  const label = "Prepared for speech-to-text";
  if (cap.detail === "silent_after_decode") {
    return row(
      "prepared",
      label,
      "skip",
      `decoded clip had no audible sound (peak RMS ${cap.processing?.peakFrameRms ?? "n/a"}); not sent`,
    );
  }
  if (cap.failure === "too_quiet") {
    return row(
      "prepared",
      label,
      "skip",
      `speech not clearly above the background noise (speech/noise ${
        cap.processing?.speechToNoise ?? "n/a"
      }, need ${CLIP.minSpeechToNoise}); not sent - "say it a bit louder, or come closer"`,
    );
  }
  if (cap.failure !== null || cap.bytes === 0) return row("prepared", label, "skip", "no clip");
  const stop =
    cap.endReason === "speech_end"
      ? `stopped ${cap.durationMs} ms after start, ~700 ms after speech (${cap.speechMs ?? "?"} ms of speech)`
      : `stopped at the ${cap.durationMs} ms limit${cap.speechMs === null ? ", no speech onset found" : ""}`;
  const p = cap.processing;
  if (!p) return row("prepared", label, "skip", `${stop}; not processed`);
  if (!p.applied) {
    return row(
      "prepared",
      label,
      "skip",
      `${stop}; original ${p.originalMimeType} sent (${p.fallbackReason ?? "not processed"})`,
    );
  }
  return row(
    "prepared",
    label,
    "pass",
    `${stop}; ${p.segmenter ?? "loudness"} segmenter; sent ${p.sampleRate} Hz mono WAV, ${p.outputMs} ms (from ${p.inputMs} ms, ` +
      `trimmed ${p.leadTrimmedMs} ms lead / ${p.tailTrimmedMs} ms tail), gain x${p.gain}` +
      `${p.speechFound ? "" : ", no speech found so not amplified"}`,
  );
}

export function buildSelfTestReport(f: SelfTestFacts): SelfTestRow[] {
  const rows: SelfTestRow[] = [];

  rows.push(
    f.secureContext
      ? row("secure", "Secure context (HTTPS / localhost)", "pass", "yes")
      : failRow("secure", "Secure context (HTTPS / localhost)", "insecure_context"),
  );

  rows.push(
    f.hasMediaRecorder && f.hasGetUserMedia
      ? row("apis", "Browser recording APIs", "pass", "MediaRecorder + getUserMedia present")
      : failRow(
          "apis",
          "Browser recording APIs",
          "recorder_unsupported",
          !f.hasMediaRecorder ? "no MediaRecorder" : "no getUserMedia",
        ),
  );

  rows.push(
    f.audioInputCount === null
      ? row("device", "Microphone present", "skip", "could not enumerate devices")
      : f.audioInputCount > 0
        ? row("device", "Microphone present", "pass", `${f.audioInputCount} audio input(s)`)
        : failRow("device", "Microphone present", "no_device"),
  );

  const cap = f.capture;
  const failedBeforeCapture =
    cap !== null &&
    cap.failure !== null &&
    (cap.stage === "environment" || cap.stage === "permission" || cap.stage === "recorder");

  if (!cap) {
    rows.push(row("permission", "Permission granted", "skip", "not recorded yet"));
    rows.push(row("capture", "Recording captured", "skip", "not recorded yet"));
    rows.push(row("signal", "Audible signal", "skip", "not recorded yet"));
  } else {
    rows.push(
      failedBeforeCapture && cap.failure
        ? failRow("permission", "Permission granted", cap.failure, cap.detail ?? undefined)
        : row("permission", "Permission granted", "pass", `state: ${cap.permissionState ?? "n/a"}`),
    );

    const captured = cap.bytes > 0;
    if (failedBeforeCapture) {
      rows.push(row("capture", "Recording captured", "skip", "blocked earlier"));
    } else if (captured) {
      const asked =
        cap.mimeRequested && cap.mimeRequested !== cap.mimeActual
          ? ` (asked for ${cap.mimeRequested})`
          : "";
      rows.push(
        row(
          "capture",
          "Recording captured",
          "pass",
          `${cap.bytes} bytes, ${cap.durationMs} ms, ${cap.mimeActual ?? "unknown mime"}${asked}`,
        ),
      );
    } else {
      rows.push(
        failRow(
          "capture",
          "Recording captured",
          cap.failure ?? "too_short",
          cap.detail ?? undefined,
        ),
      );
    }

    const silent = cap.failure === "silence" || cap.failure === "too_short";
    if (failedBeforeCapture || !captured) {
      rows.push(row("signal", "Audible signal", "skip", "no recording to analyse"));
    } else if (silent) {
      rows.push(
        failRow(
          "signal",
          "Audible signal",
          cap.failure ?? "silence",
          `peak RMS ${cap.peakRms.toFixed(4)}`,
        ),
      );
    } else if (cap.signalAnalysis === "unavailable") {
      rows.push(
        row(
          "signal",
          "Audible signal",
          "skip",
          `live analyser did not cover the recording (started ${cap.analyserStartMs ?? "never"} ms in); ` +
            `decoded clip peak RMS ${cap.processing?.peakFrameRms ?? "n/a"}`,
        ),
      );
    } else {
      rows.push(
        row(
          "signal",
          "Audible signal",
          "pass",
          `peak RMS ${cap.peakRms.toFixed(4)}, ${cap.audibleFrames} audible frames`,
        ),
      );
    }
    rows.push(preparedRow(cap));
  }

  // Server readiness is independent of the mic and worth showing on its own.
  if (f.healthFetchFailed) {
    rows.push(
      failRow("server", "Server speech configuration", "network", "/api/health/voice unreachable"),
    );
  } else if (!f.health) {
    rows.push(row("server", "Server speech configuration", "skip", "not checked yet"));
  } else if (!f.health.sttKeyPresent) {
    const missing = f.health.sttProvider === "deepgram" ? "DEEPGRAM_API_KEY" : "GROQ_API_KEY";
    rows.push(failRow("server", "Server speech configuration", "server_config", `no ${missing}`));
  } else if (!f.health.providerReachable) {
    rows.push(
      failRow(
        "server",
        "Server speech configuration",
        "provider_rejected",
        "key set but the provider did not accept it or was unreachable",
      ),
    );
  } else {
    rows.push(
      row(
        "server",
        "Server speech configuration",
        "pass",
        `${f.health.sttProvider ? `${f.health.sttProvider} ${f.health.model ?? ""} `.replace("  ", " ") : ""}key present, provider reachable, build ${f.health.commitSha?.slice(0, 7) ?? "unknown"}`,
      ),
    );
  }

  const usable = cap !== null && cap.failure === null && cap.bytes > 0;
  const noTranscript = row("match", "Heard the expected letter", "skip", "no transcript");
  if (f.transcribeThrown !== undefined) {
    rows.push(
      failRow("stt", "Speech-to-text round trip", classifyTranscribeThrow(f.transcribeThrown)),
    );
    rows.push(noTranscript);
  } else if (!f.transcription) {
    rows.push(
      row(
        "stt",
        "Speech-to-text round trip",
        "skip",
        usable ? "not run yet" : "no usable recording",
      ),
    );
    rows.push(noTranscript);
  } else if (f.transcription.errorCategory) {
    const cls = classifyTranscriptionCategory(f.transcription.errorCategory) ?? "unknown";
    const d = f.transcription.diagnostics;
    rows.push(
      failRow(
        "stt",
        "Speech-to-text round trip",
        cls,
        d
          ? `provider ${d.providerStatus ?? "no response"}, ${d.providerError ?? "no detail"}`
          : undefined,
      ),
    );
    rows.push(noTranscript);
  } else {
    const d = f.transcription.diagnostics;
    rows.push(
      row(
        "stt",
        "Speech-to-text round trip",
        "pass",
        `${d?.provider ? `${d.provider} ${d.model ?? ""}${d.fallbackUsed ? " (fallback)" : ""}, ` : ""}provider ${d?.providerStatus ?? "?"} in ${d?.providerLatencyMs ?? "?"} ms`,
      ),
    );
    const heard = f.transcription.transcript ?? "";
    const verdict = assessHeard(
      heard,
      heardSignalsFrom({
        clip: cap ? { durationMs: cap.durationMs, signalPeakRms: cap.peakRms } : null,
        capture: cap,
        diagnostics: d,
        speechMs: cap?.speechMs,
      }),
    );
    const doubt = `no_speech ${d?.noSpeechProb ?? "n/a"}, logprob ${d?.avgLogprob ?? "n/a"}`;
    rows.push(
      !verdict.heard
        ? failRow(
            "match",
            "Heard the expected letter",
            "not_heard",
            `heard "${heard}" (${verdict.weakSignals.join(", ") || "no words"}; ${doubt})`,
          )
        : normalizeTranscript(heard) === normalizeTranscript(f.expected)
          ? row("match", "Heard the expected letter", "pass", `heard "${heard}"`)
          : failRow(
              "match",
              "Heard the expected letter",
              "mismatch",
              `heard "${heard}", wanted "${f.expected}"`,
            ),
    );
  }

  return rows;
}
