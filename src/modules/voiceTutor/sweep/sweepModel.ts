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
  /** G4: the provider that answered (deepgram | groq), as the server reports. */
  provider?: string | null;
  language?: string | null;
  boosting?: boolean | null;
  fallbackUsed?: boolean | null;
  emptyOnStrongSignal?: boolean | null;
  /** The experimental error-alias the answer was (accepted or not). */
  experimentalAlias?: string | null;
  /** The configuration's provider override was applied by the server. */
  overrideApplied?: boolean | null;
  /** T7: the configuration asked for an override (client side), and the
   *  server said it received one. */
  overrideRequested?: boolean;
  overrideReceived?: boolean | null;
  /** T7: a loud line when an override was asked for but not applied. */
  overrideWarning?: string | null;
  /** D1: microphone processing asked for / applied, and the recorder's format. */
  micRequested?: string | null;
  micApplied?: string | null;
  recorderMimeType?: string | null;
  recordingMode?: string | null;
  /** D3: what the sent clip's header says, its level, and the trim. */
  clipHeader?: string | null;
  clipStats?: string | null;
  vadTrimmed?: string | null;
  /** D4: what the provider was asked and its own text before scoring
   *  (verdict / failureClass are the scorer's decision and reason). */
  providerQuery?: string | null;
  contentTypeSent?: string | null;
  providerTranscript?: string | null;
  /** D3: the exact clip sent and the original recording, in browser memory
   *  only (for download); never in the CSV, never uploaded anywhere else. */
  sentClip?: Blob;
  originalClip?: Blob;
}

export const LETTERS = Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ");
export const SILENCE_ROUND_SIZE = 10;
export const NOISE_ROUND_SIZE = 10;
/** Fewer silence + noise attempts than this cannot show a 2% false-accept
 *  rate (one false accept in 10 is already 10%). */
export const MIN_TRUSTED_CONTROLS = 20;
/** A full A-Z: fewer letter attempts than this cannot show 90% accepted. */
export const MIN_TRUSTED_LETTERS = 26;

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
    /** G3: the server's STT_EXPERIMENTAL_ALIASES (from the diagnostics). */
    experimentalAliases?: boolean;
    /** T2: the server's STT_SAME_LETTER_REPEATS. */
    sameLetterRepeats?: boolean;
    /** T4: the server's STT_LENIENT_VOWEL_RETRY. */
    lenientVowelRetry?: boolean;
    /** A1: the server's STT_ACCENT_ALIASES. */
    accentAliases?: boolean;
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
    case "close":
      // T4: a bare vowel; in a lesson the child is asked again. The sweep has
      // one try per prompt, so it counts as not accepted.
      return { verdict: "wrong", failureClass: `close_vowel_only:${evaluated.vowelFamily}` };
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

/** One configuration in one round. In the letters round "accepted" is a
 *  correct answer; in silence and noise it is a FALSE accept. */
export interface RoundSummary {
  round: SweepRound;
  attempts: number;
  accepted: number;
  wrong: number;
  notHeard: number;
  technical: number;
  acceptedPct: number | null;
  wrongPct: number | null;
  notHeardPct: number | null;
  technicalPct: number | null;
  avgLatencyMs: number | null;
  slowestLatencyMs: number | null;
}

export type BarStatus = "meets" | "does_not_meet" | "sample_too_small" | "no_data";

export interface ConfigSummary {
  config: string;
  letters: number;
  /** A-Z counts behind the percentages. */
  acceptedCount: number;
  wrongCount: number;
  notHeardCount: number;
  technicalCount: number;
  /** Silence + noise attempts accepted as a correct answer. */
  falseAccepts: number;
  slowestLatencyMs: number | null;
  /** Per round: letters, silence, noise (only rounds that were run). */
  byRound: RoundSummary[];
  /** The plain verdict: the bar needs enough data to be MET (26 A-Z and 20
   *  silence/noise attempts); numbers that already miss it do not meet it. */
  barStatus: BarStatus;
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

const ROUNDS: readonly SweepRound[] = ["letters", "silence", "noise"];

function latencyStats(rows: readonly SweepRow[]) {
  const l = rows.map((r) => r.latencyMs).filter((v): v is number => typeof v === "number");
  return {
    avg: l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : null,
    slowest: l.length ? Math.max(...l) : null,
  };
}

export function summarizeRound(rows: readonly SweepRow[], round: SweepRound): RoundSummary {
  const mine = rows.filter((r) => r.round === round);
  const n = (v: SweepVerdict) => mine.filter((r) => r.verdict === v).length;
  const lat = latencyStats(mine);
  return {
    round,
    attempts: mine.length,
    accepted: n("accepted"),
    wrong: n("wrong"),
    notHeard: n("not_heard"),
    technical: n("technical"),
    acceptedPct: pct(n("accepted"), mine.length),
    wrongPct: pct(n("wrong"), mine.length),
    notHeardPct: pct(n("not_heard"), mine.length),
    technicalPct: pct(n("technical"), mine.length),
    avgLatencyMs: lat.avg,
    slowestLatencyMs: lat.slowest,
  };
}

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
    const falseAccepts = controls.filter((r) => r.verdict === "accepted").length;
    const falseAcceptPct = pct(falseAccepts, controls.length);
    const meetsBar =
      acceptedPct === null || falseAcceptPct === null
        ? null
        : acceptedPct >= bar.minAcceptedPct && falseAcceptPct <= bar.maxFalseAcceptPct;
    const barStatus: BarStatus =
      meetsBar === null
        ? "no_data"
        : !meetsBar
          ? "does_not_meet"
          : letters.length < MIN_TRUSTED_LETTERS || controls.length < MIN_TRUSTED_CONTROLS
            ? "sample_too_small"
            : "meets";
    return {
      config,
      letters: letters.length,
      acceptedCount: count("accepted"),
      wrongCount: count("wrong"),
      notHeardCount: count("not_heard"),
      technicalCount: count("technical"),
      falseAccepts,
      slowestLatencyMs: latencyStats(mine).slowest,
      byRound: ROUNDS.map((r) => summarizeRound(mine, r)).filter((r) => r.attempts > 0),
      barStatus,
      acceptedPct,
      wrongPct: pct(count("wrong"), letters.length),
      notHeardPct: pct(count("not_heard"), letters.length),
      technicalPct: pct(count("technical"), letters.length),
      controls: controls.length,
      falseAcceptPct,
      avgLatencyMs: latencies.length
        ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
        : null,
      meetsBar,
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

/** The plain pass-bar line for one configuration. */
export function describeBar(s: ConfigSummary, bar: PassBar = DEFAULT_PASS_BAR): string {
  switch (s.barStatus) {
    case "no_data":
      return "pass bar: not enough data yet (run A-Z and the silence/noise rounds)";
    case "does_not_meet":
      return `does NOT meet pass bar (needs >= ${bar.minAcceptedPct}% accepted, <= ${bar.maxFalseAcceptPct}% false accepts)`;
    case "sample_too_small":
      return `sample too small to trust: the numbers so far are within the bar, but it needs >= ${MIN_TRUSTED_LETTERS} A-Z and >= ${MIN_TRUSTED_CONTROLS} silence/noise attempts (has ${s.letters} and ${s.controls})`;
    case "meets":
      return `MEETS pass bar (>= ${bar.minAcceptedPct}% accepted, <= ${bar.maxFalseAcceptPct}% false accepts)`;
  }
}

export function describeSummary(s: ConfigSummary, bar: PassBar = DEFAULT_PASS_BAR): string {
  const p = (v: number | null) => (v === null ? "n/a" : `${v}%`);
  return (
    `${s.config}: A-Z ${s.letters} attempts - accepted ${s.acceptedCount} (${p(s.acceptedPct)}), ` +
    `wrong ${s.wrongCount} (${p(s.wrongPct)}), not heard ${s.notHeardCount} (${p(s.notHeardPct)}), ` +
    `technical ${s.technicalCount} (${p(s.technicalPct)}); silence/noise ${s.controls} - ` +
    `false accepts ${s.falseAccepts} (${p(s.falseAcceptPct)}); avg latency ${s.avgLatencyMs ?? "n/a"} ms, ` +
    `slowest ${s.slowestLatencyMs ?? "n/a"} ms; ${describeBar(s, bar)}`
  );
}

const SUMMARY_CSV_COLUMNS = [
  "config",
  "round",
  "attempts",
  "accepted",
  "acceptedPct",
  "wrong",
  "wrongPct",
  "notHeard",
  "notHeardPct",
  "technical",
  "technicalPct",
  "controls",
  "falseAccepts",
  "falseAcceptPct",
  "avgLatencyMs",
  "slowestLatencyMs",
  "barStatus",
] as const;

/** One line per configuration and round, plus a "pass_bar" line per
 *  configuration: the summary to send back after a sweep. In the silence and
 *  noise rounds, accepted = false accepts. On the pass_bar line, attempts and
 *  the verdict counts are the A-Z ones, controls is the number of silence +
 *  noise attempts, and falseAccepts is over those. */
export function summaryToCsv(summaries: readonly ConfigSummary[]): string {
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines: string[] = [SUMMARY_CSV_COLUMNS.join(",")];
  for (const s of summaries) {
    for (const r of s.byRound) {
      const control = r.round !== "letters";
      lines.push(
        [
          s.config,
          r.round,
          r.attempts,
          r.accepted,
          r.acceptedPct,
          r.wrong,
          r.wrongPct,
          r.notHeard,
          r.notHeardPct,
          r.technical,
          r.technicalPct,
          control ? r.attempts : "",
          control ? r.accepted : "",
          control ? r.acceptedPct : "",
          r.avgLatencyMs,
          r.slowestLatencyMs,
          "",
        ]
          .map(cell)
          .join(","),
      );
    }
    lines.push(
      [
        s.config,
        "pass_bar",
        s.letters,
        s.acceptedCount,
        s.acceptedPct,
        s.wrongCount,
        s.wrongPct,
        s.notHeardCount,
        s.notHeardPct,
        s.technicalCount,
        s.technicalPct,
        s.controls,
        s.falseAccepts,
        s.falseAcceptPct,
        s.avgLatencyMs,
        s.slowestLatencyMs,
        s.barStatus,
      ]
        .map(cell)
        .join(","),
    );
  }
  return lines.join("\n");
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

/** G4: the provider columns, added to the panel's CSV. */
export const PROVIDER_CSV_COLUMNS: (keyof SweepRow)[] = [
  "provider",
  "language",
  "boosting",
  "fallbackUsed",
  "emptyOnStrongSignal",
  "experimentalAlias",
  "overrideApplied",
];

/** Capture-debug columns (diagnostics): how each recording was made. */
export const DEBUG_CSV_COLUMNS: (keyof SweepRow)[] = [
  "micRequested",
  "micApplied",
  "recorderMimeType",
  "recordingMode",
  "overrideRequested",
  "overrideWarning",
  "clipHeader",
  "clipStats",
  "vadTrimmed",
  "providerQuery",
  "contentTypeSent",
  "providerTranscript",
];

/** Plain CSV of the rows (no audio, no learner data), for copying out.
 *  `withProvider` adds PROVIDER_CSV_COLUMNS, `withDebug` DEBUG_CSV_COLUMNS. */
export function rowsToCsv(rows: readonly SweepRow[], withProvider = false, withDebug = false): string {
  const columns = [
    ...CSV_COLUMNS,
    ...(withProvider ? PROVIDER_CSV_COLUMNS : []),
    ...(withDebug ? DEBUG_CSV_COLUMNS : []),
  ];
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [columns.join(","), ...rows.map((r) => columns.map((c) => cell(r[c])).join(","))].join("\n");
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
