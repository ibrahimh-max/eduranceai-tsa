// Voice Tutor — barrel. Consumers import from here, same convention as
// modules/reading/index.ts and modules/writing/index.ts.

export { useVoiceTutor } from "./useVoiceTutor";
export type { UseVoiceTutorResult, VoiceTutorState, VoiceTranscription } from "./useVoiceTutor";
export { speak, cancelSpeech, speakWithFallback } from "./speak";
export { useMicRecorder } from "./useMicRecorder";
export type { RecordedClip, VoiceCaptureDiagnostics } from "./useMicRecorder";
export * from "./voiceErrors";
export { blobToBase64 } from "./audioEncoding";
export { withSpeechTimeout } from "./speechTimeout";
export {
  classifyRecordingSignal,
  hasAudibleSignal,
  signalRms,
  MIN_AUDIBLE_RMS,
  type RecordingSignalResult,
  type RecordingSignalSummary,
} from "./audioSignal";
