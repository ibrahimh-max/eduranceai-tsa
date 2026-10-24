// A distinct, named reason for every way a spoken answer can fail to reach the
// answer matcher. Before this module the recorder resolved `null` for every
// capture failure and the UI showed "I couldn't hear you" for all of them, so
// "the microphone was blocked", "the server has no API key" and "Whisper
// returned nothing" were indistinguishable in production.
//
// Pure and dependency-free: used by the recorder, the telemetry builder, the
// self-test page and the tests. It classifies and labels; it never decides
// learning outcomes.

/** The twelve classes the audit asked for, plus a few that the code can
 *  genuinely tell apart and that would otherwise be lumped into a wrong one. */
export const VOICE_FAILURE_CLASSES = [
  "permission_denied",
  "no_device",
  "insecure_context",
  "recorder_unsupported",
  "silence",
  "too_short",
  "network",
  "server_config",
  "provider_rejected",
  "provider_timeout",
  "no_speech",
  "mismatch",
  // Whisper returned an invented filler ("Thank you.") on a weak recording:
  // we did not hear the child. Never a wrong answer.
  "not_heard",
  // Speech was found but not clearly above the room's noise: not sent.
  "too_quiet",
  // Distinguishable in code, so they get their own name rather than a wrong one:
  "permission_timeout", // the permission prompt was never answered
  "device_busy", // another app holds the microphone (NotReadableError)
  "recorder_error", // MediaRecorder raised an error mid-capture
  "cancelled", // capture abandoned (unmount / new attempt)
  "unknown",
] as const;

export type VoiceFailureClass = (typeof VOICE_FAILURE_CLASSES)[number];

/** Where in the speech path a failure happened, in path order. */
export const VOICE_STAGES = [
  "environment", // secure context, API presence
  "permission", // getUserMedia prompt
  "recorder", // MediaRecorder construct / start
  "capture", // chunks + stop
  "signal", // silence gate
  "upload", // base64 + server function round trip
  "provider", // speech-to-text provider
  "match", // normalisation + matching
  "done",
] as const;

export type VoiceStage = (typeof VOICE_STAGES)[number];

/** `DOMException.name` from `getUserMedia` → a class. */
export function classifyGetUserMediaError(
  error: unknown,
  { secureContext }: { secureContext: boolean },
): VoiceFailureClass {
  const name =
    error instanceof Error || (error && typeof error === "object" && "name" in error)
      ? String((error as { name: unknown }).name)
      : "";
  const message = error instanceof Error ? error.message : "";
  if (message === "Speech timeout") return "permission_timeout";
  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return secureContext ? "permission_denied" : "insecure_context";
    case "SecurityError":
      return secureContext ? "permission_denied" : "insecure_context";
    case "NotFoundError":
    case "DevicesNotFoundError":
    case "OverconstrainedError":
      return "no_device";
    case "NotReadableError":
    case "TrackStartError":
    case "AbortError":
      return "device_busy";
    case "TypeError":
      // Thrown when constraints are invalid or mediaDevices is missing.
      return secureContext ? "recorder_unsupported" : "insecure_context";
    default:
      return "unknown";
  }
}

/** The recorder's own silence-gate verdict → a class. */
export function classifyRecordingSignalResult(
  result: "usable" | "empty" | "muted" | "silent",
): VoiceFailureClass | null {
  switch (result) {
    case "usable":
      return null;
    case "empty":
      return "too_short";
    case "muted":
    case "silent":
      return "silence";
  }
}

/** The server function's `errorCategory` → a class. */
export function classifyTranscriptionCategory(
  category: string | null | undefined,
): VoiceFailureClass | null {
  switch (category) {
    case null:
    case undefined:
      return null;
    case "missing_configuration":
      return "server_config";
    case "empty_audio":
      return "too_short";
    case "upstream_rejected":
      return "provider_rejected";
    case "empty_transcript":
      return "no_speech";
    case "timeout":
      return "provider_timeout";
    case "request_failed":
      return "network";
    case "no_speech_guard":
      // The server's hallucination guard: Whisper doubted there was speech.
      return "not_heard";
    default:
      return "unknown";
  }
}

/** A thrown error around the server call (client side). The 15 s client race
 *  rejects with "Speech timeout"; anything else is the request itself failing. */
export function classifyTranscribeThrow(error: unknown): VoiceFailureClass {
  if (error instanceof Error && error.message === "Speech timeout") return "provider_timeout";
  return "network";
}

/** One line a developer or a support person can act on. Not learner-facing. */
export const VOICE_FAILURE_EXPLANATION: Record<VoiceFailureClass, string> = {
  permission_denied: "The browser blocked microphone access (the user or a policy said no).",
  no_device: "No usable microphone was found.",
  insecure_context:
    "Microphone access needs HTTPS (or localhost); this page is not a secure context.",
  recorder_unsupported: "This browser cannot record audio (no MediaRecorder / getUserMedia).",
  silence: "A recording was made but it contained no audible signal (muted or too quiet).",
  too_short: "The recording was empty or too short to contain speech.",
  network: "The request to the app's server failed before a provider answered.",
  server_config: "The server has no speech-to-text API key configured.",
  provider_rejected: "The speech provider refused the request (bad key, rate limit, or bad audio).",
  provider_timeout: "The speech provider did not answer in time.",
  no_speech: "The provider answered but heard no words.",
  mismatch: "Speech was recognised but did not match the expected answer.",
  too_quiet:
    "Speech was not clearly above the background noise, so it was not sent; the child is asked to speak up or come closer.",
  not_heard:
    'The provider returned a stock filler (e.g. "Thank you.") on a weak recording; treated as not heard.',
  permission_timeout: "The microphone permission prompt was never answered.",
  device_busy: "The microphone is in use by another application.",
  recorder_error: "The recorder failed while capturing.",
  cancelled: "The capture was cancelled before it finished.",
  unknown: "An unclassified failure.",
};

/** Failures that mean "the speech pipeline is broken here", as opposed to "the
 *  child said something we didn't recognise". Used to decide what to surface
 *  and what to count. */
export function isPipelineFailure(failure: VoiceFailureClass | null): boolean {
  return failure !== null && failure !== "mismatch" && failure !== "cancelled";
}
