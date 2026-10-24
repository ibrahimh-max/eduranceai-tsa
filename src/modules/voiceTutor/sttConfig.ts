// Speech-recognition configurations: the ONE place that says how a spoken
// answer is captured, cleaned up and sent. Production uses the active
// configuration; the /diagnostics/voice measurement sweep runs any of them on
// the same recording so they can be compared fairly.
//
// To switch the production default once the sweep names a winner, change
// DEFAULT_STT_CONFIG_NAME below, or set VITE_STT_CONFIG=<name> at build time.
// Do not pick a winner without real recordings (docs/STT_RELIABILITY.md).

import { ALPHABET_PROMPT } from "./sttHint";

export type SttModel = "whisper-large-v3-turbo" | "whisper-large-v3";
export const STT_MODELS: readonly SttModel[] = ["whisper-large-v3-turbo", "whisper-large-v3"];

/** How the speech segment is found in a recording. */
export type CaptureMode = "loudness" | "silero";

/** getUserMedia audio processing switches. null = browser defaults. */
export interface MicConstraintSet {
  autoGainControl: boolean;
  noiseSuppression: boolean;
  echoCancellation: boolean;
}

export interface SttConfig {
  name: string;
  description: string;
  model: SttModel;
  /** Send the per-item Whisper `prompt` hint. Experiments only: production
   *  telemetry showed Whisper repeating the hint back as the answer. */
  sendHint: boolean;
  /** A fixed Whisper prompt for letter items (never names the expected
   *  letter). Takes the place of the per-item hint for letters. */
  letterPrompt?: string;
  capture: CaptureMode;
  /** Silero only: end-of-speech delay (ms of silence before a segment ends). */
  sileroEndMs?: number;
  mic: MicConstraintSet | null;
  /** Accept "you" as the letter U (only ever on a strong recording). */
  acceptYouForU: boolean;
  /** T3: accept one form said 2-3 times ("Q! Q!", "T. T.") as that answer.
   *  Unset (off) in every configuration, so production keeps the S4 rule;
   *  the sweep scores repeats with its own switch. Set true on a
   *  configuration to adopt it. */
  acceptRepeats?: boolean;
  /** T4, sweep only: the prompt is "Say: B ... ball" and the letter, the word,
   *  or the letter then the word is accepted. Production never reads this. */
  wordMode?: boolean;
  /** G2, sweep only: ask the server for this provider / Deepgram model /
   *  boosting on each request. The server ignores it unless
   *  STT_ALLOW_OVERRIDE=true (rows then show overrideApplied: false). */
  providerOverride?: SttProviderOverride;
  /** T1, sweep only: re-trim this configuration's take with other padding
   *  (the speech window and the too-quiet gate are unchanged). */
  trim?: { preRollMs: number; postRollMs: number };
}

export interface SttProviderOverride {
  provider?: "deepgram" | "groq";
  model?: "nova-2" | "nova-3";
  boosting?: boolean;
}

const BASE: Omit<SttConfig, "name" | "description"> = {
  model: "whisper-large-v3-turbo",
  sendHint: false,
  capture: "loudness",
  mic: null,
  acceptYouForU: true,
};

/** Every configuration the sweep can run. The first is the safe default. */
export const STT_CONFIGS: readonly SttConfig[] = [
  {
    ...BASE,
    name: "safe-default",
    description: "No hint, temperature 0, loudness capture, turbo model",
  },
  {
    ...BASE,
    name: "hint-on",
    description: "As shipped in c3d6f72: sends the expected-answer hint (experiment only)",
    sendHint: true,
  },
  {
    ...BASE,
    name: "you-for-u-off",
    description: 'As safe-default, but "you" is never accepted as the letter U',
    acceptYouForU: false,
  },
  {
    ...BASE,
    name: "model-v3",
    description: "As safe-default, but the larger whisper-large-v3 model (slower)",
    model: "whisper-large-v3",
  },
  {
    ...BASE,
    name: "alphabet-prompt",
    description:
      'Turbo, temperature 0, prompt "A, B, C, ... Z." on letters (never the expected letter)',
    letterPrompt: ALPHABET_PROMPT,
  },
  {
    ...BASE,
    name: "alphabet-prompt-v3",
    description: "As alphabet-prompt, but the larger whisper-large-v3 model (slower)",
    model: "whisper-large-v3",
    letterPrompt: ALPHABET_PROMPT,
  },
  {
    ...BASE,
    name: "word-mode",
    description:
      'Sweep only: "Say: B ... ball"; accepts the letter, the word, or both (own recording)',
    wordMode: true,
  },
  {
    ...BASE,
    name: "deepgram-nova-2",
    description: "Sweep only: Deepgram nova-2 with keyword boosting (needs STT_ALLOW_OVERRIDE)",
    providerOverride: { provider: "deepgram", model: "nova-2", boosting: true },
  },
  {
    ...BASE,
    name: "deepgram-nova-2-plain",
    description: "Sweep only: Deepgram nova-2, no boosting (needs STT_ALLOW_OVERRIDE)",
    providerOverride: { provider: "deepgram", model: "nova-2", boosting: false },
  },
  {
    ...BASE,
    name: "deepgram-nova-3",
    description: "Sweep only: Deepgram nova-3 with keyterm boosting (needs STT_ALLOW_OVERRIDE)",
    providerOverride: { provider: "deepgram", model: "nova-3", boosting: true },
  },
  {
    ...BASE,
    name: "deepgram-nova-3-plain",
    description: "Sweep only: Deepgram nova-3, no boosting (needs STT_ALLOW_OVERRIDE)",
    providerOverride: { provider: "deepgram", model: "nova-3", boosting: false },
  },
  {
    ...BASE,
    name: "groq-whisper",
    description: "Sweep only: Groq Whisper turbo, whatever the server default (needs STT_ALLOW_OVERRIDE)",
    providerOverride: { provider: "groq" },
  },
  {
    ...BASE,
    name: "trim-current",
    description: "Sweep only: the trimming before T1 (250 ms before speech, 300 ms after), same take",
    trim: { preRollMs: 250, postRollMs: 300 },
  },
  {
    ...BASE,
    name: "trim-wide",
    description: "Sweep only: a wide window (500 ms before speech, 400 ms after), same take",
    trim: { preRollMs: 500, postRollMs: 400 },
  },
  {
    ...BASE,
    name: "silero-400",
    description: "Silero VAD finds the speech (end-of-speech delay 400 ms); falls back to loudness",
    capture: "silero",
    sileroEndMs: 400,
  },
  {
    ...BASE,
    name: "silero-700",
    description: "Silero VAD finds the speech (end-of-speech delay 700 ms); falls back to loudness",
    capture: "silero",
    sileroEndMs: 700,
  },
  {
    ...BASE,
    name: "mic-all-on",
    description: "Asks for auto gain, noise suppression and echo cancellation ON (own recording)",
    mic: { autoGainControl: true, noiseSuppression: true, echoCancellation: true },
  },
  {
    ...BASE,
    name: "mic-all-off",
    description: "Asks for auto gain, noise suppression and echo cancellation OFF (own recording)",
    mic: { autoGainControl: false, noiseSuppression: false, echoCancellation: false },
  },
  {
    ...BASE,
    name: "mic-agc-off",
    description: "Auto gain OFF; noise suppression and echo cancellation ON (own recording)",
    mic: { autoGainControl: false, noiseSuppression: true, echoCancellation: true },
  },
  {
    ...BASE,
    name: "mic-ns-agc-off",
    description: "Noise suppression OFF and auto gain OFF; echo cancellation ON (own recording)",
    mic: { autoGainControl: false, noiseSuppression: false, echoCancellation: true },
  },
  {
    ...BASE,
    name: "mic-ns-off",
    description: "Noise suppression OFF; auto gain and echo cancellation ON (own recording)",
    mic: { autoGainControl: true, noiseSuppression: false, echoCancellation: true },
  },
];

export const DEFAULT_STT_CONFIG_NAME = "safe-default";

/** How long the browser waits for one transcription before giving up: the
 *  server's whole retry budget (STT_RETRY.totalBudgetMs, 8 s) plus 3 s for the
 *  upload, the platform and the reply. Nothing can be slower than this. */
export const STT_CLIENT_TIMEOUT_MS = 11000;

export function sttConfigByName(name: string | null | undefined): SttConfig | null {
  return STT_CONFIGS.find((c) => c.name === name) ?? null;
}

/** The configuration production uses: VITE_STT_CONFIG if it names a known
 *  configuration, otherwise DEFAULT_STT_CONFIG_NAME. */
export function activeSttConfig(
  override: string | undefined = typeof import.meta !== "undefined"
    ? (import.meta.env?.VITE_STT_CONFIG as string | undefined)
    : undefined,
): SttConfig {
  return sttConfigByName(override) ?? sttConfigByName(DEFAULT_STT_CONFIG_NAME)!;
}

/** Facts sent with every transcription request: the item's kind (only a
 *  letter turns on the provider's letter-name boosting) and the recorder's
 *  raw loudest-frame level (so an empty transcript from a clearly audible
 *  clip can be counted). A level that is not a 0..1 number is left out. */
export function sttRequestFacts(
  itemKind: string,
  signalPeakRms: number | null | undefined,
): { itemKind: string; signalPeakRms?: number } {
  return typeof signalPeakRms === "number" && Number.isFinite(signalPeakRms) && signalPeakRms >= 0
    ? { itemKind, signalPeakRms: Math.min(1, signalPeakRms) }
    : { itemKind };
}

/** A stable key for "needs its own recording": configurations with different
 *  microphone settings cannot share one raw recording. */
export function micKey(config: SttConfig): string {
  if (!config.mic) return "browser-default";
  const m = config.mic;
  return `agc:${m.autoGainControl ? 1 : 0},ns:${m.noiseSuppression ? 1 : 0},ec:${m.echoCancellation ? 1 : 0}`;
}

/** Configurations that can share one recording: same microphone settings AND
 *  the same thing to say (word mode asks for "B ... ball", not "B"). */
export function recordingKey(config: SttConfig): string {
  return `${micKey(config)}|${config.wordMode ? "word" : "letter"}`;
}

/** getUserMedia audio constraints for a configuration. */
export function audioConstraints(config: SttConfig): MediaTrackConstraints | true {
  return config.mic ? { ...config.mic } : true;
}
