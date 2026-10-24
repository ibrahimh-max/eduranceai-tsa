// One structured record per spoken attempt: how far the speech path got, what
// the device and provider said, and the verdict. Built from facts the recorder
// and the server function already produce, so it adds visibility without
// changing any behaviour.
//
// Privacy: no audio is ever included, and nothing that identifies the learner
// (no id, no name). The transcript is the same text the existing unmatched-
// transcript log already stores. `userAgent` is device/browser information.
//
// Pure: no network, no storage. `recordVoiceAttempt` (reading/transcriptLog.ts)
// is what ships it.

import {
  classifyTranscribeThrow,
  classifyTranscriptionCategory,
  type VoiceFailureClass,
  type VoiceStage,
} from "./voiceErrors";
import type { VoiceCaptureDiagnostics } from "./useMicRecorder";
import { listenIssueForTranscription } from "./listenIssue";
import type { VoiceTranscription } from "./useVoiceTutor";

export type VoiceAttemptOutcome = "success" | "mismatch" | "failure";

export interface VoiceAttemptTelemetry {
  /** Bump if a field's meaning changes. */
  schema: 1;
  /** Set only by the /diagnostics/voice database check. Never on a real attempt. */
  test?: true;
  /** Set only by the /diagnostics/voice measurement sweep. Never on a real attempt. */
  sweep?: true;
  configName?: string;
  sweepRound?: string;
  itemId: string;
  expectedAnswer: string;
  attemptNumber: number | null;
  outcome: VoiceAttemptOutcome;
  /** The furthest stage reached, and (when not "success") why it stopped. */
  stage: VoiceStage;
  failureClass: VoiceFailureClass | null;
  failureDetail: string | null;
  matched: boolean | null;
  rawTranscript: string | null;
  normalizedTranscript: string | null;
  // Capture (client)
  secureContext: boolean | null;
  permissionState: string | null;
  mimeRequested: string | null;
  mimeCaptured: string | null;
  bytes: number | null;
  durationMs: number | null;
  peakRms: number | null;
  audibleFrames: number | null;
  signalAnalysis: string | null;
  /** M3: why recording stopped, measured speech, and what was uploaded. */
  endReason: string | null;
  speechMs: number | null;
  mimeSent: string | null;
  processingApplied: boolean | null;
  processingFallback: string | null;
  gain: number | null;
  sentDurationMs: number | null;
  analyserStartMs: number | null;
  decodedPeakRms: number | null;
  /** Which segmenter found the speech, and how far it stood above the noise. */
  segmenter: string | null;
  speechToNoise: number | null;
  userAgent: string | null;
  // Provider (server) + round trip (client)
  mimeReceivedByServer: string | null;
  extensionSent: string | null;
  providerStatus: number | null;
  providerLatencyMs: number | null;
  providerError: string | null;
  /** Provider calls beyond the first (server retry). */
  retryCount: number | null;
  /** Whisper's own doubt about the clip; see TranscriptionDiagnostics. */
  noSpeechProb: number | null;
  avgLogprob: number | null;
  segmentCount: number | null;
  roundTripMs: number | null;
  /** G3: an experimental error-alias ("two" for O) was / would have been the
   *  answer; experimentalAliasesOn says whether it was accepted. */
  experimentalAliasMatched: boolean;
  experimentalAlias: string | null;
  experimentalAliasesOn: boolean | null;
  /** G4: which provider answered, and how it was asked. */
  sttProvider: string | null;
  sttModel: string | null;
  sttLanguage: string | null;
  boosting: boolean | null;
  boostTermCount: number | null;
  /** Deepgram's own confidence: diagnostics only, never used to decide. */
  sttConfidence: number | null;
  fallbackUsed: boolean | null;
  fallbackFrom: string | null;
  /** No words from a clearly audible clip (the child saw "not heard"). */
  emptyOnStrongSignal: boolean | null;
  paddedRetry: string | null;
  overrideApplied: boolean | null;
  /** D1: microphone processing asked for and applied, recorder format. */
  constraintsRequested: string | null;
  constraintsSource: string | null;
  trackEchoCancellation: boolean | null;
  trackNoiseSuppression: boolean | null;
  trackAutoGainControl: boolean | null;
  trackSampleRate: number | null;
  trackChannelCount: number | null;
  recorderMimeType: string | null;
  recordingMode: string | null;
  chunkCount: number | null;
  /** D4: exactly what the provider was asked (never the key) and the
   *  Content-Type sent; the provider's own text before any guard or scoring;
   *  and what our scorer decided and why. "Heard it wrong" vs "we rejected
   *  it" is the difference between providerTranscript and scorerDecision. */
  providerQuery: string | null;
  contentTypeSent: string | null;
  providerTranscript: string | null;
  scorerDecision: string | null;
  scorerReason: string | null;
  /** T3: whether the padded retry ran (only on empty-on-strong-signal), and
   *  what it produced: transcript / empty / failed. */
  paddedRetryUsed: boolean | null;
  paddedRetryResult: string | null;
  /** T4: accepted on a lenient second try (a bare vowel twice), and why. */
  acceptedLenient: boolean | null;
  leniencyReason: string | null;
  /** T5: the targeted hint shown for a known confusion ("F_as_S"), if any. */
  hintShown: string | null;
  /** T6: mobile / tablet / desktop / unknown (coarse hints; no device id). */
  deviceClass: string | null;
  /** A1: the accent alias that was the reason for acceptance ("hatch"). */
  accentAliasMatched: string | null;
  at: string;
}

export interface BuildTelemetryInput {
  itemId: string;
  expectedAnswer: string;
  attemptNumber?: number | null;
  /** From `voice.lastCapture()` right after `record()`. */
  capture: VoiceCaptureDiagnostics | null;
  /** The server function's answer, if the call completed. */
  transcription?: VoiceTranscription | null;
  /** What `voice.transcribe` threw, if it threw. */
  thrown?: unknown;
  roundTripMs?: number | null;
  /** The matcher's verdict, once a transcript exists. */
  matched?: boolean | null;
  /** Set when the transcript was judged an invented filler on a weak recording. */
  notHeard?: {
    filler: string | null;
    weakSignals: readonly string[];
    /** e.g. "filler_with_weak_signal", "hint_echo", "too_quiet". */
    reason?: string | null;
  } | null;
  /** Marks for diagnostics rows (the measurement sweep). */
  marks?: { sweep: true; configName: string; sweepRound: string };
  /** The experimental alias the transcript matched (accepted or not). */
  experimentalAlias?: string | null;
  /** D4: the scorer's decision and reason (see scorerVerdict). */
  scorer?: ScorerVerdict | null;
  /** T4: set when the answer was accepted leniently. */
  leniency?: { acceptedLenient: boolean; leniencyReason: string | null } | null;
  /** T5: which confusion hint was shown. */
  hintShown?: string | null;
  /** A1: the accent alias accepted, if any. */
  accentAlias?: string | null;
  normalizedTranscript?: string | null;
  now?: Date;
}

/** Longest transcript we keep. Real answers are a letter or a word. */
const MAX_TRANSCRIPT_CHARS = 120;

function clip(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  return value.length > MAX_TRANSCRIPT_CHARS ? value.slice(0, MAX_TRANSCRIPT_CHARS) : value;
}

export function buildVoiceAttemptTelemetry(input: BuildTelemetryInput): VoiceAttemptTelemetry {
  const { capture, transcription } = input;
  const provider = transcription?.diagnostics ?? null;

  let outcome: VoiceAttemptOutcome;
  let stage: VoiceStage;
  let failureClass: VoiceFailureClass | null;
  let failureDetail: string | null = null;

  if (input.thrown !== undefined) {
    outcome = "failure";
    stage = "upload";
    failureClass = classifyTranscribeThrow(input.thrown);
    failureDetail = input.thrown instanceof Error ? input.thrown.message.slice(0, 80) : "thrown";
  } else if (!transcription) {
    // The capture itself failed — nothing was uploaded.
    outcome = "failure";
    stage = capture?.stage ?? "environment";
    failureClass = capture?.failure ?? "unknown";
    failureDetail = capture?.detail ?? null;
  } else if (transcription.errorCategory) {
    outcome = "failure";
    stage = "provider";
    failureClass = classifyTranscriptionCategory(transcription.errorCategory);
    failureDetail = provider?.providerError ?? transcription.errorCategory;
  } else if (input.notHeard) {
    outcome = "failure";
    stage = "match";
    failureClass = "not_heard";
    failureDetail = `${input.notHeard.reason ? `reason:${input.notHeard.reason};` : ""}filler:${
      input.notHeard.filler ?? "none"
    };weak:${input.notHeard.weakSignals.join(",") || "none"}`.slice(0, 120);
  } else if (input.matched) {
    outcome = "success";
    stage = "done";
    failureClass = null;
  } else {
    outcome = "mismatch";
    stage = "match";
    failureClass = "mismatch";
  }

  const marks = input.marks ?? {};
  return {
    schema: 1,
    ...marks,
    itemId: input.itemId,
    expectedAnswer: input.expectedAnswer,
    attemptNumber: input.attemptNumber ?? null,
    outcome,
    stage,
    failureClass,
    failureDetail,
    matched:
      transcription && !transcription.errorCategory && !input.notHeard
        ? Boolean(input.matched)
        : null,
    // When the server's guard fired, the words Whisper returned are kept here
    // (never scored) so the panel and the sweep can show what was "heard".
    rawTranscript: clip(transcription?.transcript ?? provider?.guardedTranscript ?? null),
    normalizedTranscript: clip(input.normalizedTranscript ?? null),
    secureContext: capture?.secureContext ?? null,
    permissionState: capture?.permissionState ?? null,
    mimeRequested: capture?.mimeRequested ?? null,
    mimeCaptured: capture?.mimeActual ?? null,
    bytes: capture?.bytes ?? null,
    durationMs: capture?.durationMs ?? null,
    peakRms: capture ? Math.round(capture.peakRms * 10000) / 10000 : null,
    audibleFrames: capture?.audibleFrames ?? null,
    signalAnalysis: capture?.signalAnalysis ?? null,
    endReason: capture?.endReason ?? null,
    speechMs: capture?.speechMs ?? null,
    mimeSent: capture?.mimeSent ?? null,
    processingApplied: capture?.processing ? capture.processing.applied : null,
    processingFallback: capture?.processing?.fallbackReason ?? null,
    gain: capture?.processing?.gain ?? null,
    sentDurationMs: capture?.processing?.outputMs ?? null,
    analyserStartMs: capture?.analyserStartMs ?? null,
    decodedPeakRms: capture?.processing?.peakFrameRms ?? null,
    segmenter: capture?.processing?.segmenter ?? null,
    speechToNoise: capture?.processing?.speechToNoise ?? null,
    userAgent: capture?.userAgent ? capture.userAgent.slice(0, 200) : null,
    mimeReceivedByServer: provider?.mimeReceived ?? null,
    extensionSent: provider?.extensionSent ?? null,
    providerStatus: provider?.providerStatus ?? null,
    providerLatencyMs: provider?.providerLatencyMs ?? null,
    providerError: provider?.providerError ?? null,
    retryCount: provider?.retryCount ?? null,
    noSpeechProb: provider?.noSpeechProb ?? null,
    avgLogprob: provider?.avgLogprob ?? null,
    segmentCount: provider?.segmentCount ?? null,
    roundTripMs: input.roundTripMs ?? null,
    experimentalAliasMatched: Boolean(input.experimentalAlias),
    experimentalAlias: input.experimentalAlias ?? null,
    experimentalAliasesOn: provider?.experimentalAliases ?? null,
    sttProvider: provider?.provider ?? null,
    sttModel: provider?.model ?? null,
    sttLanguage: provider?.language ?? null,
    boosting: provider?.boosting ?? null,
    boostTermCount: provider?.boostTermCount ?? null,
    sttConfidence: provider?.confidence ?? null,
    fallbackUsed: provider?.fallbackUsed ?? null,
    fallbackFrom: provider?.fallbackFrom ?? null,
    emptyOnStrongSignal: provider?.emptyOnStrongSignal ?? null,
    paddedRetry: provider?.paddedRetry ?? null,
    overrideApplied: provider?.overrideApplied ?? null,
    constraintsRequested:
      capture?.constraintsRequested == null ? null : JSON.stringify(capture.constraintsRequested).slice(0, 200),
    constraintsSource: capture?.constraintsSource ?? null,
    trackEchoCancellation: capture?.trackSettings?.echoCancellation ?? null,
    trackNoiseSuppression: capture?.trackSettings?.noiseSuppression ?? null,
    trackAutoGainControl: capture?.trackSettings?.autoGainControl ?? null,
    trackSampleRate: capture?.trackSettings?.sampleRate ?? null,
    trackChannelCount: capture?.trackSettings?.channelCount ?? null,
    recorderMimeType: capture?.recorderMimeType ?? null,
    recordingMode: capture?.recordingMode ?? null,
    chunkCount: capture?.chunkCount ?? null,
    providerQuery: provider?.providerQuery ? provider.providerQuery.slice(0, 2000) : null,
    contentTypeSent: provider?.contentTypeSent ?? null,
    providerTranscript: clip(provider?.providerTranscript ?? null),
    scorerDecision: input.scorer?.decision ?? null,
    scorerReason: input.scorer?.reason ?? null,
    paddedRetryUsed: provider
      ? provider.paddedRetry === "transcript" || provider.paddedRetry === "empty" || provider.paddedRetry === "failed"
      : null,
    paddedRetryResult: provider?.paddedRetry ?? null,
    acceptedLenient: input.leniency ? input.leniency.acceptedLenient : null,
    leniencyReason: input.leniency?.leniencyReason ?? null,
    hintShown: input.hintShown ?? null,
    deviceClass: capture?.deviceClass ?? null,
    accentAliasMatched: input.accentAlias ?? null,
    at: (input.now ?? new Date()).toISOString(),
  };
}

/** D4: the scorer's decision in plain terms. */
export interface ScorerVerdict {
  /** accepted | close (T4: a bare vowel, asked again) | wrong | not_heard | technical */
  decision: "accepted" | "close" | "wrong" | "not_heard" | "technical";
  reason: string | null;
}

/**
 * What evaluateSpeech / evaluateMathSpeech decided, and why. With no
 * transcript (technical_failure) the decision follows what the child is
 * shown: an empty transcript is "not heard", anything else is technical.
 */
export function scorerVerdict(
  evaluated: {
    kind: string;
    match?: string;
    reason?: string;
    experimentalAlias?: string | null;
    acceptedLenient?: boolean;
    accentAlias?: string | null;
    leniencyReason?: string;
    vowelFamily?: string;
  },
  errorCategory: string | null | undefined,
): ScorerVerdict {
  const alias = evaluated.experimentalAlias ?? null;
  switch (evaluated.kind) {
    case "success":
      if (evaluated.acceptedLenient) return { decision: "accepted", reason: `lenient:${evaluated.leniencyReason}` };
      if (evaluated.accentAlias) return { decision: "accepted", reason: `accent_alias:${evaluated.accentAlias}` };
      return { decision: "accepted", reason: alias ? `experimental_alias:${alias}` : evaluated.match === "close" ? "close_match" : "match" };
    case "close":
      return { decision: "close", reason: `vowel_only:${evaluated.vowelFamily}` };
    case "incorrect":
      return { decision: "wrong", reason: alias ? `mismatch (experimental alias "${alias}" is off)` : "mismatch" };
    case "not_heard":
      return { decision: "not_heard", reason: evaluated.reason ?? null };
    default:
      return listenIssueForTranscription(errorCategory) === "not_heard"
        ? { decision: "not_heard", reason: errorCategory ?? null }
        : { decision: "technical", reason: errorCategory ?? "no_transcript" };
  }
}
