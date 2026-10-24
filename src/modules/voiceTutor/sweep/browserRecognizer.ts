// T5: the browser's own speech recognizer (Web Speech API) as a free second
// opinion in the measurement sweep. Sweep only; production never uses it.
//
// It records its OWN audio (the API offers no way to hand it a recording), so
// it cannot hear the exact clip Whisper heard. It runs in its own pass over
// the same prompts; the combined view pairs the two by prompt, not by clip.
// In Chrome the audio goes to Google's recognition service; nothing is stored
// by the app, and rows carry only the words recognised.

export interface BrowserRecognizerConfig {
  name: string;
  description: string;
  lang: "en-IN" | "en-US";
}

export const BROWSER_RECOGNIZER_CONFIGS: readonly BrowserRecognizerConfig[] = [
  {
    name: "browser-en-IN",
    description: "Browser speech recognizer, Indian English, up to 5 alternatives",
    lang: "en-IN",
  },
  {
    // Flagged option: only to compare with en-IN, not a recommendation.
    name: "browser-en-US",
    description: "Browser speech recognizer, US English (flagged comparison option)",
    lang: "en-US",
  },
];

export const BROWSER_MAX_ALTERNATIVES = 5;
/** Give up on one recognition after this long (the API can wait forever). */
export const BROWSER_RECOGNITION_TIMEOUT_MS = 8000;

export interface BrowserAlternative {
  transcript: string;
  confidence: number | null;
}

export interface BrowserRecognition {
  alternatives: BrowserAlternative[];
  /** null on success; otherwise a short reason. "no_speech" means nothing was
   *  heard (not heard); the others are technical. */
  error:
    | null
    | "no_speech"
    | "permission_denied"
    | "audio_capture"
    | "network"
    | "timeout"
    | "unsupported"
    | "aborted"
    | "other";
  latencyMs: number;
}

/** The minimal part of the Web Speech API this adapter uses. */
export interface SpeechRecognitionLike {
  lang: string;
  maxAlternatives: number;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: {
    results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }> & { isFinal?: boolean }>;
  }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
export type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

/** The recognizer constructor, standard or webkit-prefixed, or null. */
export function speechRecognitionCtor(
  win: unknown = typeof window !== "undefined" ? window : undefined,
): SpeechRecognitionCtor | null {
  const w = win as
    | { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor }
    | undefined;
  return w?.SpeechRecognition ?? w?.webkitSpeechRecognition ?? null;
}

export function isBrowserRecognitionSupported(win?: unknown): boolean {
  return speechRecognitionCtor(win) !== null;
}

/** The API's error codes, as the sweep reports them. */
export function classifyRecognitionError(code: string): NonNullable<BrowserRecognition["error"]> {
  switch (code) {
    case "no-speech":
      return "no_speech";
    case "not-allowed":
    case "service-not-allowed":
      return "permission_denied";
    case "audio-capture":
      return "audio_capture";
    case "network":
      return "network";
    case "aborted":
      return "aborted";
    default:
      return "other";
  }
}

/**
 * Listen once and return every alternative of the final result. Never throws:
 * an unsupported browser, a refused microphone, silence or a hang all come
 * back as `error`. The browser asks for microphone permission itself on the
 * first start(); a refusal is "permission_denied".
 */
export function recognizeOnce(options: {
  lang: string;
  maxAlternatives?: number;
  timeoutMs?: number;
  ctor?: SpeechRecognitionCtor | null;
  now?: () => number;
}): Promise<BrowserRecognition> {
  const now = options.now ?? (() => Date.now());
  const started = now();
  const Ctor = options.ctor === undefined ? speechRecognitionCtor() : options.ctor;
  if (!Ctor) return Promise.resolve({ alternatives: [], error: "unsupported", latencyMs: 0 });

  return new Promise((resolve) => {
    let done = false;
    let alternatives: BrowserAlternative[] = [];
    let error: BrowserRecognition["error"] = null;
    const finish = (finalError: BrowserRecognition["error"]) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ alternatives, error: finalError, latencyMs: now() - started });
    };
    let recognition: SpeechRecognitionLike;
    try {
      recognition = new Ctor();
    } catch {
      resolve({ alternatives: [], error: "unsupported", latencyMs: now() - started });
      return;
    }
    recognition.lang = options.lang;
    recognition.maxAlternatives = options.maxAlternatives ?? BROWSER_MAX_ALTERNATIVES;
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      const result = event.results[event.results.length - 1];
      if (!result) return;
      const list: BrowserAlternative[] = [];
      for (let i = 0; i < result.length; i++) {
        const alt = result[i];
        if (alt && typeof alt.transcript === "string" && alt.transcript.trim()) {
          list.push({
            transcript: alt.transcript.trim(),
            confidence: Number.isFinite(alt.confidence) ? Math.round(alt.confidence * 100) / 100 : null,
          });
        }
      }
      alternatives = list;
    };
    recognition.onerror = (event) => {
      error = classifyRecognitionError(event?.error ?? "");
    };
    recognition.onend = () => {
      finish(alternatives.length ? null : (error ?? "no_speech"));
    };
    const timer = setTimeout(() => {
      try {
        recognition.abort();
      } catch {
        /* already stopped */
      }
      finish(alternatives.length ? null : "timeout");
    }, options.timeoutMs ?? BROWSER_RECOGNITION_TIMEOUT_MS);
    try {
      recognition.start();
    } catch {
      finish("other");
    }
  });
}

/** "a | b (0.82) | c": every alternative, for the table and the CSV. */
export function formatAlternatives(alternatives: readonly BrowserAlternative[]): string | null {
  if (!alternatives.length) return null;
  return alternatives
    .map((a) => (a.confidence === null ? a.transcript : `${a.transcript} (${a.confidence})`))
    .join(" | ");
}
