// Voice Tutor — the reusable orchestration layer for "speak this
// text/clip," "listen for a response," and "what is voice I/O doing right
// now." Built by extracting what was already implemented inside
// routes/reading.tsx and its sibling modules; every primitive here is a
// straight move (or, for `speak`, a de-duplication of two byte-identical
// copies), not a new implementation. See docs/VOICE_TUTOR_SYSTEM.md for
// the full before/after map.
//
// Deliberately NOT included here: anything that judges a response
// (transcript matching, mastery, confusion) — that's reading-specific (or
// future-domain-specific) content logic, not voice I/O orchestration, and
// stays in the calling domain. `transcribe()` below takes the actual
// transcription call as a parameter for exactly this reason: this module
// has no opinion on Groq, ElevenLabs, or any other vendor — it only
// orchestrates recording, encoding, and timing out the call the caller
// supplies.

import { useCallback, useMemo, useState } from "react";
import { blobToBase64 } from "./audioEncoding";
import { cancelSpeech, speak, speakWithFallback } from "./speak";
import { withSpeechTimeout } from "./speechTimeout";
import { STT_CLIENT_TIMEOUT_MS } from "./sttConfig";
import { useMicRecorder, type RecordedClip, type VoiceCaptureDiagnostics, type RecordOptions } from "./useMicRecorder";
import { playClip } from "@/modules/audio/player";
import { playSfx } from "@/modules/audio/sfx";
import type { SfxId } from "@/data/audio/sfx";

export type VoiceTutorState = "idle" | "speaking" | "listening" | "processing";

export interface VoiceTranscription {
  transcript: string | null;
  errorCategory?: string | null;
  /** Server-side facts about the provider call; diagnostics only. */
  diagnostics?: {
    providerStatus: number | null;
    providerLatencyMs: number | null;
    audioBytes: number;
    mimeReceived: string;
    extensionSent: string;
    providerError: string | null;
    noSpeechProb?: number | null;
    avgLogprob?: number | null;
    segmentCount?: number | null;
    /** Provider calls made beyond the first (S3 retry). */
    retryCount?: number | null;
    /** What Whisper said when the server's guard judged it "not heard". */
    guardedTranscript?: string | null;
    model?: string;
    providerErrorMessage?: string | null;
    rateLimit?: Record<string, string> | null;
    attemptMs?: number[];
    serverTotalMs?: number | null;
    /** Which provider answered (deepgram | groq), and how it was asked. */
    provider?: string;
    language?: string | null;
    boosting?: boolean | null;
    boostTermCount?: number | null;
    /** Deepgram only; diagnostics, never used to decide. */
    confidence?: number | null;
    wordConfidences?: number[] | null;
    signalPeakRms?: number | null;
    /** No words although the clip was clearly audible (still "not heard"). */
    emptyOnStrongSignal?: boolean;
    fallbackUsed?: boolean;
    fallbackFrom?: string | null;
    overrideRequested?: boolean;
    overrideApplied?: boolean;
    paddedRetry?: "transcript" | "empty" | "failed" | "skipped" | null;
    /** The server's STT_EXPERIMENTAL_ALIASES switch. */
    experimentalAliases?: boolean;
    /** D4: what was asked of the provider, and its own text before scoring. */
    providerQuery?: string | null;
    contentTypeSent?: string | null;
    providerTranscript?: string | null;
    /** Scoring kill switches from the server (all on by default). */
    sameLetterRepeats?: boolean;
    lenientVowelRetry?: boolean;
    confusionHints?: boolean;
    accentAliases?: boolean;
  };
}

export interface UseVoiceTutorResult {
  /** "speaking"/"listening" reflect calls made through this hook only —
   *  see the header note on why there is no true "speaking" duration
   *  tracked (nothing in the app instruments playback completion today,
   *  and adding that would be new capability, not a move of existing
   *  behavior). */
  state: VoiceTutorState;
  recording: boolean;
  supported: boolean;
  /** Records one short clip — a direct passthrough to useMicRecorder's own
   *  `record()`, unchanged. Kept separate from `transcribe()` (rather than
   *  one combined "listen" call) so a caller can still check for a stale
   *  request between the two steps, exactly as routes/reading.tsx already
   *  does. */
  record: (options?: RecordOptions) => Promise<RecordedClip | null>;
  /** How the most recent `record()` ended — stage reached, mime, bytes,
   *  level and a named failure class. Diagnostics only. May be absent in test
   *  doubles that replace the recorder. */
  lastCapture: () => VoiceCaptureDiagnostics | null;
  /** Plays a manifest-registered clip (pre-generated audio, falling back
   *  to speechSynthesis) — routes/reading.tsx's "Listen" button. Resolves
   *  when playback finishes; never rejects. */
  speakClip: (id: string) => Promise<void>;
  /** Plays `src` if given, else speechSynthesis of `fallbackText` — the
   *  "let's say it together" fallback's playback. */
  speakWithFallback: (src: string | undefined, fallbackText: string) => void;
  cancelSpeech: () => void;
  /** Plays a short interaction effect (correct / gentle / milestone) at low
   *  volume, if effects are on and its file is supplied. Never blocks. */
  playEffect: (id: SfxId) => void;
  /** Encodes the clip and calls `transcribeFn`, racing it against the same
   *  15s default timeout routes/reading.tsx already used. `transcribeFn`
   *  is supplied by the caller (e.g. `useServerFn(transcribeReadingAttempt)`)
   *  — this module never knows which vendor or server function is behind it. */
  transcribe: (
    clip: RecordedClip,
    transcribeFn: (input: { audioBase64: string; mimeType: string }) => Promise<VoiceTranscription>,
    timeoutMs?: number,
  ) => Promise<VoiceTranscription>;
}

export function useVoiceTutor(): UseVoiceTutorResult {
  const mic = useMicRecorder();
  const [state, setState] = useState<VoiceTutorState>("idle");

  const record = useCallback(async (options?: RecordOptions) => {
    setState("listening");
    try {
      // Options are diagnostics-only; production calls record() as before.
      return await (options ? mic.record(options) : mic.record());
    } finally {
      setState("idle");
    }
  }, [mic]);

  // Promise.resolve() also absorbs a playClip that returns nothing (e.g. a
  // test double), so callers can always await this.
  const readLastCapture = mic.lastCapture;
  const lastCapture = useCallback(() => readLastCapture?.() ?? null, [readLastCapture]);

  const speakClip = useCallback((id: string) => Promise.resolve(playClip(id)), []);

  const transcribe = useCallback(
    async (
      clip: RecordedClip,
      transcribeFn: (input: {
        audioBase64: string;
        mimeType: string;
      }) => Promise<VoiceTranscription>,
      timeoutMs: number = STT_CLIENT_TIMEOUT_MS,
    ) => {
      setState("processing");
      try {
        const audioBase64 = await blobToBase64(clip.blob);
        return await withSpeechTimeout(
          transcribeFn({ audioBase64, mimeType: clip.mimeType }),
          timeoutMs,
        );
      } finally {
        setState("idle");
      }
    },
    [],
  );

  return useMemo(
    () => ({
      state,
      recording: mic.recording,
      supported: mic.supported,
      record,
      lastCapture,
      speakClip,
      speakWithFallback,
      playEffect: playSfx,
      cancelSpeech,
      transcribe,
    }),
    [state, mic.recording, mic.supported, record, lastCapture, speakClip, transcribe],
  );
}

export { speak, cancelSpeech, speakWithFallback };
