// The measurement sweep's pure core: how one transcription is judged, and how
// rows are summarised per configuration against the pass bar. No audio, no
// network, no learner data. The same evaluator production uses
// (reading/speechEvidence.evaluateSpeech) decides accepted / wrong / not heard,
// so a sweep number is a production number.

import { evaluateSpeech } from "@/modules/reading/speechEvidence";
import { getReadingItemById } from "@/modules/reading";
import type { HeardSignals } from "../heardCheck";
import { classifyTranscriptionCategory } from "../voiceErrors";
import type { VoiceTranscription } from "../useVoiceTutor";
import { matchesWordModeAnswer } from "./exampleWords";

export type SweepRound = "letters" | "silence" | "noise";
export type SweepVerdict = "accepted" | "wrong" | "not_heard" | "technical";

export interface SweepRow {
  round: SweepRound;
  /** Position within its round (0-based). */
  index: number;
  config: string;
  /** The letter asked for (letters) or used as the target (silence / noise). */
  expected: string;
  heard: string | null;
  verdict: SweepVerdict;
  failureClass: string | null;
  noSpeechProb: number | null;
  avgLogprob: number | null;
  peakRms: number | null;
  noiseFloor: number | null;
  /** How the speech segment was found ("speech_found", "no_speech", ...). */
  stopReason: string | null;
  clipMs: number | null;
  latencyMs: number | null;
  retries: number | null;
  /** Which take of this prompt (1-based; "3 takes per letter" gives 1-3). */
  take: number;
  /** The Whisper model the configuration asked for. */
  model: string;
  /** Groq's HTTP status (null when no response, e.g. a timeout). */
  httpStatus: number | null;
  /** Groq's error code/type, or the server's own reason (e.g. TimeoutError). */
  providerError: string | null;
  /** Groq's error message, key-shaped text redacted by the server. */
  providerMessage: string | null;
  /** Groq's x-ratelimit-remaining-requests / x-ratelimit-reset-requests. */
  rateLimitRemaining: string | null;
  rateLimitReset: string | null;
  /** Time inside the server function; latencyMs minus this is network and
   *  platform (upload, cold start, queueing). */
  serverMs: number | null;
  /** Each provider attempt's duration, "4980+2950" when the server retried. */
  attemptMs: string | null;
  /** How long the sweep waited for Groq's rate limit before this row. */
  rateLimitWaitMs: number | null;
  /** Whether "Q! Q!" (one form 2-3 times) was scored as an answer (T3). */
  acceptRepeats: boolean;
  /** "letter" ("Say: B") or "word" (T4, "Say: B ... ball"). */
  mode: "letter" | "word";
  /** Which recognizer produced the row (T5). */
  engine: "whisper" | "browser";
  /** Browser recognizer only: every alternative, "a | b (0.82) | c". */
  alternatives: string | null;
}

export const LETTERS = Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ");
export const SILENCE_ROUND_SIZE = 10;
export const NOISE_ROUND_SIZE = 10;
/** Fewer silence + noise attempts than this cannot show a 2% false-accept
 *  rate (one false accept in 10 is already 10%). */
export const MIN_TRUSTED_CONTROLS = 20;

/** The letter a silence / noise attempt is checked against, cycling A, B, ... */
export function targetFor(round: SweepRound, index: number): string {
  return round === "letters" ? LETTERS[index % 26] : LETTERS[(index * 7) % 26];
}

/** Server categories that mean "nothing usable was heard" rather than "our
 *  side failed". */
const NOT_HEARD_CATEGORIES = new Set(["empty_transcript", "empty_audio", "no_speech_guard"]);

/** Not-heard reasons word mode never overrides. */
const WORD_MODE_KEEPS_NOT_HEARD = new Set([
  "no_words",
  "filler_with_weak_signal",
  "hint_echo",
  "you_for_u_off",
]);

export interface Judgement {
  verdict: SweepVerdict;
  failureClass: string | null;
}

/** Judge one transcription of `expected` exactly as production would. */
export function judge(
  expected: string,
  transcription: VoiceTranscription | null,
  signals: HeardSignals,
  options: {
    hint?: string;
    acceptYouForU?: boolean;
    acceptRepeats?: boolean;
    /** T4: also accept the example word, or the letter then the word. */
    wordMode?: boolean;
  } = {},
): Judgement {
  if (!transcription) return { verdict: "technical", failureClass: "network" };
  if (transcription.errorCategory) {
    const cls = classifyTranscriptionCategory(transcription.errorCategory);
    return NOT_HEARD_CATEGORIES.has(transcription.errorCategory)
      ? { verdict: "not_heard", failureClass: cls ?? "no_speech" }
      : { verdict: "technical", failureClass: cls ?? "unknown" };
  }
  const item = getReadingItemById(`letter-${expected.toLowerCase()}`);
  if (!item) return { verdict: "technical", failureClass: "unknown" };
  const evaluated = evaluateSpeech(item, transcription.transcript, signals, options);
  // Word mode: "ball" or "B ball" for B is a whole answer too, unless the
  // heard check already said we did not hear the child (filler on a weak
  // clip, an echo, no words).
  if (options.wordMode && evaluated.kind !== "success") {
    const unheard =
      evaluated.kind === "not_heard" &&
      WORD_MODE_KEEPS_NOT_HEARD.has(String(evaluated.reason));
    if (!unheard && matchesWordModeAnswer(expected, transcription.transcript)) {
      return { verdict: "accepted", failureClass: null };
    }
  }
  switch (evaluated.kind) {
    case "success":
      return { verdict: "accepted", failureClass: null };
    case "incorrect":
      return { verdict: "wrong", failureClass: "mismatch" };
    case "not_heard":
      return { verdict: "not_heard", failureClass: evaluated.reason ?? "not_heard" };
    default:
      return { verdict: "not_heard", failureClass: "no_speech" };
  }
}

/**
 * T5: judge the browser recognizer. Accepted when ANY alternative is a whole
 * answer for `expected` (each judged exactly like a Whisper transcript, with
 * no confidence numbers, which the API does not give). Otherwise the top
 * alternative's verdict. Silence is not heard; a refused microphone, a
 * network failure or a hang is technical.
 */
export function judgeBrowser(
  expected: string,
  alternatives: readonly string[],
  error: string | null,
  options: { acceptRepeats?: boolean; wordMode?: boolean } = {},
): Judgement & { acceptedAlternative: number | null } {
  if (!alternatives.length) {
    return error && error !== "no_speech"
      ? { verdict: "technical", failureClass: `browser_${error}`, acceptedAlternative: null }
      : { verdict: "not_heard", failureClass: "no_speech", acceptedAlternative: null };
  }
  const verdicts = alternatives.map((t) =>
    judge(expected, { transcript: t, errorCategory: null }, {}, options),
  );
  const hit = verdicts.findIndex((v) => v.verdict === "accepted");
  if (hit >= 0) return { verdict: "accepted", failureClass: null, acceptedAlternative: hit };
  return { ...verdicts[0], acceptedAlternative: null };
}

export interface PassBar {
  /** Minimum % of A-Z attempts accepted. */
  minAcceptedPct: number;
  /** Maximum % of silence + noise attempts accepted as a correct answer. */
  maxFalseAcceptPct: number;
}
export const DEFAULT_PASS_BAR: PassBar = { minAcceptedPct: 90, maxFalseAcceptPct: 2 };

export interface ConfigSummary {
  config: string;
  letters: number;
  acceptedPct: number | null;
  wrongPct: number | null;
  notHeardPct: number | null;
  technicalPct: number | null;
  /** Silence + noise attempts. */
  controls: number;
  falseAcceptPct: number | null;
  avgLatencyMs: number | null;
  /** null until both A-Z and the silence/noise rounds have data. */
  meetsBar: boolean | null;
}

const pct = (n: number, d: number) => (d === 0 ? null : Math.round((n * 1000) / d) / 10);

export function summarize(
  rows: readonly SweepRow[],
  bar: PassBar = DEFAULT_PASS_BAR,
): ConfigSummary[] {
  const configs = [...new Set(rows.map((r) => r.config))];
  return configs.map((config) => {
    const mine = rows.filter((r) => r.config === config);
    const letters = mine.filter((r) => r.round === "letters");
    const controls = mine.filter((r) => r.round !== "letters");
    const count = (v: SweepVerdict) => letters.filter((r) => r.verdict === v).length;
    const latencies = mine
      .map((r) => r.latencyMs)
      .filter((v): v is number => typeof v === "number");
    const acceptedPct = pct(count("accepted"), letters.length);
    const falseAcceptPct = pct(
      controls.filter((r) => r.verdict === "accepted").length,
      controls.length,
    );
    return {
      config,
      letters: letters.length,
      acceptedPct,
      wrongPct: pct(count("wrong"), letters.length),
      notHeardPct: pct(count("not_heard"), letters.length),
      technicalPct: pct(count("technical"), letters.length),
      controls: controls.length,
      falseAcceptPct,
      avgLatencyMs: latencies.length
        ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
        : null,
      meetsBar:
        acceptedPct === null || falseAcceptPct === null
          ? null
          : acceptedPct >= bar.minAcceptedPct && falseAcceptPct <= bar.maxFalseAcceptPct,
    };
  });
}

/**
 * T5 combined view over the prompts both engines answered (same round, index
 * and take): Whisper alone, the browser alone, and "either accepts". Each is
 * summarised like a configuration, false accepts included. The browser heard
 * its own recording of the same prompt, not the same clip.
 */
export function combineEngines(
  rows: readonly SweepRow[],
  whisperConfig: string,
  browserConfig: string,
  bar: PassBar = DEFAULT_PASS_BAR,
): ConfigSummary[] {
  const key = (r: SweepRow) => `${r.round}|${r.index}|${r.take}`;
  const browser = new Map(rows.filter((r) => r.config === browserConfig).map((r) => [key(r), r]));
  const pairs = rows
    .filter((r) => r.config === whisperConfig && browser.has(key(r)))
    .map((w) => [w, browser.get(key(w))!] as const);
  const whisperName = `whisper-only: ${whisperConfig}`;
  const browserName = `browser-only: ${browserConfig}`;
  const eitherName = `either accepts: ${whisperConfig} + ${browserConfig}`;
  const combined: SweepRow[] = pairs.flatMap(([w, b]) => {
    const eitherAccepted = w.verdict === "accepted" || b.verdict === "accepted";
    return [
      { ...w, config: whisperName },
      { ...b, config: browserName },
      {
        ...w,
        config: eitherName,
        verdict: eitherAccepted ? "accepted" : w.verdict,
        latencyMs: null,
      },
    ];
  });
  return summarize(combined, bar);
}

export function describeSummary(s: ConfigSummary, bar: PassBar = DEFAULT_PASS_BAR): string {
  const p = (v: number | null) => (v === null ? "n/a" : `${v}%`);
  const verdict =
    s.meetsBar === null
      ? "pass bar: not enough data yet (run A-Z and the silence/noise rounds)"
      : s.meetsBar
        ? `MEETS pass bar (>= ${bar.minAcceptedPct}% accepted, <= ${bar.maxFalseAcceptPct}% false accepts)`
        : `does NOT meet pass bar (needs >= ${bar.minAcceptedPct}% accepted, <= ${bar.maxFalseAcceptPct}% false accepts)`;
  return (
    `${s.config}: A-Z ${s.letters} attempts - accepted ${p(s.acceptedPct)}, wrong ${p(s.wrongPct)}, ` +
    `not heard ${p(s.notHeardPct)}, technical ${p(s.technicalPct)}; silence/noise ${s.controls} - ` +
    `false accepts ${p(s.falseAcceptPct)}; avg latency ${s.avgLatencyMs ?? "n/a"} ms; ${verdict}`
  );
}

const CSV_COLUMNS: (keyof SweepRow)[] = [
  "round",
  "index",
  "config",
  "expected",
  "heard",
  "verdict",
  "failureClass",
  "noSpeechProb",
  "avgLogprob",
  "peakRms",
  "noiseFloor",
  "stopReason",
  "clipMs",
  "latencyMs",
  "retries",
  "take",
  "model",
  "httpStatus",
  "providerError",
  "providerMessage",
  "rateLimitRemaining",
  "rateLimitReset",
  "serverMs",
  "attemptMs",
  "rateLimitWaitMs",
  "acceptRepeats",
  "mode",
  "engine",
  "alternatives",
];

/** Plain CSV of the rows (no audio, no learner data), for copying out. */
export function rowsToCsv(rows: readonly SweepRow[]): string {
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [
    CSV_COLUMNS.join(","),
    ...rows.map((r) => CSV_COLUMNS.map((c) => cell(r[c])).join(",")),
  ].join("\n");
}

/**
 * The configuration the sweep currently marks safest, or null when no
 * configuration has both A-Z and silence/noise data yet. Safest = fewest false
 * accepts (a silent or noisy child marked correct is the worst outcome for a
 * learning measurement), then most A-Z accepted. Advisory only: switching the
 * production default is a deliberate edit (see sttConfig.ts).
 */
export function safestConfig(summaries: readonly ConfigSummary[]): ConfigSummary | null {
  const complete = summaries.filter((s) => s.acceptedPct !== null && s.falseAcceptPct !== null);
  if (!complete.length) return null;
  return [...complete].sort(
    (a, b) => a.falseAcceptPct! - b.falseAcceptPct! || b.acceptedPct! - a.acceptedPct!,
  )[0];
}
