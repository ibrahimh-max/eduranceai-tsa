// "Did we actually hear the child?" — decided BEFORE anything is scored.
//
// Whisper makes up short stock phrases on silence, quiet speech and very short
// clips: "Thank you.", "Okay.", "Yes.", "you". Production showed exactly that
// for a child saying "A", saying a wrong letter on purpose, and staying silent,
// and every one was scored as a wrong answer. A wrong answer counts against the
// child; "I didn't hear you" does not. So a filler transcript that comes with
// any sign of a weak recording is classed `not_heard`, never `incorrect`.
//
// Pure and dependency-free. Tune the numbers in HEARD_THRESHOLDS; see
// docs/STT_RELIABILITY.md for why each one is where it is.

/** Every number this module decides on, in one place. */
export const HEARD_THRESHOLDS = {
  /** Whisper's own upstream silence rule (openai/whisper transcribe():
   *  no_speech_threshold 0.6 together with logprob_threshold -1.0). Kept as is. */
  whisperNoSpeechProb: 0.6,
  whisperAvgLogprob: -1.0,
  /** Extensions, each enough ON ITS OWN when the transcript is a filler. They
   *  are deliberately looser than Whisper's pair: they only ever turn a filler
   *  into "try again", which costs the child nothing. */
  noSpeechProbHigh: 0.4,
  avgLogprobLow: -0.8,
  /** Peak short-window RMS (0..1 full scale) below which the recording is too
   *  quiet to be confident speech. The recorder's silence gate (0.002) rejects
   *  near-total silence before upload; this is the "quiet but not silent" band
   *  above it, where hallucinated fillers come from. */
  weakPeakRms: 0.02,
  /** A clip shorter than this cannot contain a spoken filler phrase. */
  shortClipMs: 400,
  /** Less voiced time than this (audible frames x frame length) is a blip. */
  shortVoicedMs: 200,
} as const;

/** Length of one analyser frame in the recorder (useMicRecorder samples every 30 ms). */
export const ANALYSER_FRAME_MS = 30;

/** The phrases Whisper is known to invent. Matched as WHOLE transcripts (after
 *  normalising), possibly repeated ("thank you thank you"). Never a substring
 *  match, so "you" does not make "thank you very much for the cake" a filler.
 *  Letter names are intentionally absent ("oh" is the letter O, "you" is
 *  listed because Whisper invents it — the letter U is handled by the caller
 *  only scoring a filler when the signal was strong; see assessHeard). */
export const FILLER_PHRASES: readonly string[] = [
  "thank you",
  "thank you very much",
  "thank you so much",
  "thank you for watching",
  "thanks for watching",
  "thanks",
  "you",
  "okay",
  "ok",
  "yes",
  "yeah",
  "bye",
  "bye bye",
  "yay",
  "hello",
  "hmm",
  "hm",
  "mm",
  "mhm",
  "uh",
  "um",
];

export interface HeardSignals {
  /** Highest per-segment no_speech_prob from Whisper verbose_json. */
  noSpeechProb?: number | null;
  /** Lowest per-segment avg_logprob from Whisper verbose_json. */
  avgLogprob?: number | null;
  /** Peak short-window RMS the recorder measured, before any gain. */
  peakRms?: number | null;
  /** Recorded clip length. */
  durationMs?: number | null;
  /** Time the recorder judged audible (or, once available, speech). */
  voicedMs?: number | null;
}

export type WeakSignal =
  | "whisper_no_speech"
  | "no_speech_prob_high"
  | "avg_logprob_low"
  | "quiet_recording"
  | "short_clip"
  | "short_voiced";

export type HeardVerdict =
  | { heard: true; filler: string | null; weakSignals: WeakSignal[] }
  | {
      heard: false;
      reason: "no_words" | "filler_with_weak_signal";
      filler: string | null;
      weakSignals: WeakSignal[];
    };

const finite = (v: number | null | undefined): v is number =>
  typeof v === "number" && Number.isFinite(v);

/** Lower case, letters/digits/apostrophes only, single spaces. */
export function normalizeForFiller(transcript: string): string {
  return transcript
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/'/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const PHRASES_LONGEST_FIRST = [...FILLER_PHRASES]
  .map((p) => p.split(" "))
  .sort((a, b) => b.length - a.length);

/** The filler the transcript consists of, or null. A transcript is a filler
 *  only if it is made up ENTIRELY of filler phrases. */
export function fillerIn(transcript: string | null | undefined): string | null {
  if (typeof transcript !== "string") return null;
  const tokens = normalizeForFiller(transcript).split(" ").filter(Boolean);
  if (tokens.length === 0) return null;
  let i = 0;
  const found: string[] = [];
  while (i < tokens.length) {
    const phrase = PHRASES_LONGEST_FIRST.find((p) => p.every((word, k) => tokens[i + k] === word));
    if (!phrase) return null;
    found.push(phrase.join(" "));
    i += phrase.length;
  }
  return found.join(" ");
}

/** No letter or digit at all: "", "  ", "...", "?!". */
export function hasNoWords(transcript: string | null | undefined): boolean {
  return typeof transcript !== "string" || !/[\p{L}\p{N}]/u.test(transcript);
}

/** Every weak-recording condition that holds. Conditions whose input is
 *  unknown (null) are simply not counted. */
export function weakSignals(signals: HeardSignals): WeakSignal[] {
  const t = HEARD_THRESHOLDS;
  const out: WeakSignal[] = [];
  const { noSpeechProb, avgLogprob, peakRms, durationMs, voicedMs } = signals;
  if (
    finite(noSpeechProb) &&
    finite(avgLogprob) &&
    noSpeechProb > t.whisperNoSpeechProb &&
    avgLogprob < t.whisperAvgLogprob
  ) {
    out.push("whisper_no_speech");
  }
  if (finite(noSpeechProb) && noSpeechProb >= t.noSpeechProbHigh) out.push("no_speech_prob_high");
  if (finite(avgLogprob) && avgLogprob <= t.avgLogprobLow) out.push("avg_logprob_low");
  if (finite(peakRms) && peakRms < t.weakPeakRms) out.push("quiet_recording");
  if (finite(durationMs) && durationMs < t.shortClipMs) out.push("short_clip");
  if (finite(voicedMs) && voicedMs < t.shortVoicedMs) out.push("short_voiced");
  return out;
}

/**
 * The single decision. `not_heard` when:
 *   - the transcript has no letters or digits at all, or
 *   - it is entirely a known filler AND at least one weak-signal condition holds.
 * A filler with a strong, clean recording is left to the normal matcher (it is
 * then most likely a real answer — "you" for the letter U — or a real wrong one).
 */
/** Per-attempt context for the heard check (filled in by later milestones). */
export interface HeardOptions {
  /** The Whisper prompt hint sent with this attempt, if any. */
  hint?: string;
  /** Accept "you" as U on a strong recording. */
  acceptYouForU?: boolean;
  /** T3: accept one form said 2-3 times ("Q! Q!") as that answer. */
  acceptRepeats?: boolean;
  /** G3: accept the experimental error-aliases (spokenForms.EXPERIMENTAL_LETTER_ALIASES).
   *  Comes from the server's STT_EXPERIMENTAL_ALIASES via the diagnostics. */
  experimentalAliases?: boolean;
  /** T2: accept "b bee" (every word a form of the expected letter). From the
   *  server's STT_SAME_LETTER_REPEATS via the diagnostics. */
  sameLetterRepeats?: boolean;
  /** T4: a bare vowel for a family letter ("ee" for G) is "close", and the
   *  immediately next try that is the same bare vowel is accepted
   *  leniently. From the server's STT_LENIENT_VOWEL_RETRY. Letter lessons. */
  lenientVowelRetry?: boolean;
  /** T4: the family of the close try on THIS item just before, if any. */
  previousCloseFamily?: "ee" | "ay" | null;
  /** A1: accept the accent aliases ("hatch" for H, "raw" for R). From the
   *  server's STT_ACCENT_ALIASES via the diagnostics. */
  accentAliases?: boolean;
}

export function assessHeard(
  transcript: string | null | undefined,
  signals: HeardSignals = {},
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  options: HeardOptions = {},
): HeardVerdict {
  const weak = weakSignals(signals);
  if (hasNoWords(transcript)) {
    return { heard: false, reason: "no_words", filler: null, weakSignals: weak };
  }
  const filler = fillerIn(transcript);
  if (filler && weak.length > 0) {
    return { heard: false, reason: "filler_with_weak_signal", filler, weakSignals: weak };
  }
  return { heard: true, filler, weakSignals: weak };
}

/** Build the signals from what the recorder and the server already report. */
export function heardSignalsFrom(input: {
  clip?: { durationMs?: number | null; signalPeakRms?: number | null } | null;
  capture?: { audibleFrames?: number | null; signalAnalysis?: string | null } | null;
  diagnostics?: { noSpeechProb?: number | null; avgLogprob?: number | null } | null;
  /** Speech time measured by end-of-speech detection, when available. */
  speechMs?: number | null;
}): HeardSignals {
  const analysed = input.capture?.signalAnalysis === "detected";
  const frames = input.capture?.audibleFrames;
  return {
    noSpeechProb: input.diagnostics?.noSpeechProb ?? null,
    avgLogprob: input.diagnostics?.avgLogprob ?? null,
    // Only trust a level the analyser actually measured.
    peakRms: analysed ? (input.clip?.signalPeakRms ?? null) : null,
    durationMs: input.clip?.durationMs ?? null,
    voicedMs: finite(input.speechMs)
      ? input.speechMs
      : analysed && finite(frames)
        ? frames * ANALYSER_FRAME_MS
        : null,
  };
}

// ---------------------------------------------------------------------------
// Echoes. Preview telemetry showed Whisper repeating the prompt hint back as
// the answer ("A. B. C. The letter D." for D) and returning a fragment of it
// ("A." for E), with confident-looking numbers (no_speech 0.00, logprob
// -0.29..-0.61). Confidence cannot catch these, so they are recognised by
// SHAPE and by overlap with the hint that was actually sent.
// ---------------------------------------------------------------------------

export type EchoKind =
  /** "the letter X" / "the number X" / "the word X": the hint's own phrasing. */
  | "prompt_shape"
  /** Three or more consecutive letters or digits: "A B C", "1 2 3". */
  | "alphabet_run"
  /** Contains the hint, or is mostly made of the hint's words. */
  | "hint_copy"
  /** One or two words, all from the hint ("A." when the hint began "A. B. C."). */
  | "hint_fragment";

const tokensOf = (s: string) => normalizeForFiller(s).split(" ").filter(Boolean);

/** "abc", "defg": one token that is itself three or more consecutive letters. */
function isPackedRun(token: string): boolean {
  if (!/^[a-z]{3,}$/.test(token)) return false;
  for (let i = 1; i < token.length; i++) {
    if (token.charCodeAt(i) !== token.charCodeAt(i - 1) + 1) return false;
  }
  return true;
}

function hasRun(tokens: string[]): boolean {
  if (tokens.some(isPackedRun)) return true;
  let run = 1;
  for (let i = 1; i < tokens.length; i++) {
    const a = tokens[i - 1];
    const b = tokens[i];
    const letters =
      /^[a-z]$/.test(a) && /^[a-z]$/.test(b) && b.charCodeAt(0) === a.charCodeAt(0) + 1;
    const digits = /^\d+$/.test(a) && /^\d+$/.test(b) && Number(b) === Number(a) + 1;
    run = letters || digits ? run + 1 : 1;
    if (run >= 3) return true;
  }
  return false;
}

/** A prompt that is the letters of the alphabet (in order) and nothing else. */
export function isAlphabetHint(hint: string): boolean {
  return tokensOf(hint).join("") === "abcdefghijklmnopqrstuvwxyz";
}

/** How the transcript looks like an echo of a prompt, or null. Independent of
 *  Whisper's confidence. `hint` is the prompt actually sent with this attempt. */
export function detectEcho(transcript: string, hint?: string): EchoKind | null {
  const tokens = tokensOf(transcript);
  if (tokens.length === 0) return null;
  const text = tokens.join(" ");
  if (/\bthe (letter|number|word)\b/.test(text)) return "prompt_shape";
  if (hasRun(tokens)) return "alphabet_run";
  // The alphabet prompt names every letter, so "made of the hint's words"
  // would call every lone letter an echo. Only a copy of the prompt, or a run
  // (above), is one; a lone letter goes on to the normal heard check and its
  // weak-signal guard, like an attempt with no prompt.
  if (hint && isAlphabetHint(hint)) {
    return text.includes(tokensOf(hint).join(" ")) ? "hint_copy" : null;
  }
  if (hint) {
    const hintTokens = tokensOf(hint);
    if (hintTokens.length && text.includes(hintTokens.join(" "))) return "hint_copy";
    const inHint = tokens.filter((t) => hintTokens.includes(t)).length / tokens.length;
    if (tokens.length >= 2 && inHint >= 0.6) return "hint_copy";
    if (tokens.length <= 2 && inHint === 1) return "hint_fragment";
  }
  return null;
}

/** Should this echo be treated as "not heard"? A hint fragment that IS the
 *  expected answer ("A." for A, when the hint mentioned A) is let through: it
 *  cannot be told apart from the real answer, and blocking it would fail every
 *  correct child while the hint is on. Every other echo is "not heard". */
export function echoBlocks(echo: EchoKind | null, matchesExpected: boolean): boolean {
  if (!echo) return false;
  return !(echo === "hint_fragment" && matchesExpected);
}
