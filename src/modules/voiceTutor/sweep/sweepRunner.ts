// Runs one sweep prompt: record ONCE per microphone setting, then put that
// same raw audio through every selected configuration (segmenter + model +
// hint on/off) so the comparison is fair. Recording and transcription are
// injected, so the whole flow is testable without a microphone or a provider.
//
// Calls go out one at a time, with a gap between them (the free tier throttles
// bursts), a client time limit, and one wait-and-retry when Groq answers 429.
//
// Nothing here stores audio: the raw PCM lives in memory for the duration of
// one prompt and goes only to the app's own transcription server function
// (which sends it to Groq). Rows carry no learner data.

import { encodeWav, frameRmsList } from "../clipProcessing";
import { heardSignalsFrom } from "../heardCheck";
import {
  describeHeader,
  describeStats,
  describeTrackSettings,
  inspectAudioHeader,
  pcmStats,
  type AppliedTrackSettings,
} from "../captureDebug";
import { experimentalAliasFor } from "@/data/speech/spokenForms";
import { sttPromptFor } from "../sttHint";
import { recordingKey, STT_CLIENT_TIMEOUT_MS, sttRequestFacts, type SttConfig } from "../sttConfig";
import type { VoiceTranscription } from "../useVoiceTutor";
import { judge, judgeBrowser, targetFor, type SweepRound, type SweepRow } from "./sweepModel";
import {
  formatAlternatives,
  type BrowserRecognition,
  type BrowserRecognizerConfig,
} from "./browserRecognizer";
import { segmentForConfig, type Segmented } from "./segmenters";

export const SWEEP_SAMPLE_RATE = 16000;

/** One raw recording: 16 kHz mono PCM, decoded in the browser. */
export interface RawRecording {
  pcm: Float32Array;
  sampleRate: number;
  /** Diagnostics only: how it was captured (absent in tests). The original
   *  blob is kept in memory for the "download" button, never uploaded. */
  capture?: {
    constraintsRequested: Record<string, unknown> | "browser-default";
    trackSettings: AppliedTrackSettings | null;
    recorderMimeType: string | null;
    recordingMode: "single_blob" | "timesliced";
    chunkCount: number;
    originalBlob?: Blob;
  };
}

export interface TranscribeRequest {
  audioBase64: string;
  mimeType: string;
  hint?: string;
  model: SttConfig["model"];
  /** Always "letter" in the sweep (turns on letter-name boosting). */
  itemKind?: string;
  /** The raw recording's loudest frame (for emptyOnStrongSignal). */
  signalPeakRms?: number;
  /** A configuration's provider override (applied only if the server allows). */
  override?: SttConfig["providerOverride"];
}

export interface SweepDeps {
  /** Record one raw clip with these microphone settings. */
  record: (config: SttConfig) => Promise<RawRecording>;
  transcribe: (request: TranscribeRequest) => Promise<VoiceTranscription>;
  /** For latency; injectable for tests. */
  now?: () => number;
  /** Optional hook, e.g. to write a sweep-marked telemetry row. */
  onRow?: (row: SweepRow, config: SttConfig, transcription: VoiceTranscription | null) => void;
  /** Minimum gap between the end of one transcription call and the start of
   *  the next, so the free tier is not hit with a burst. Default 0 (tests);
   *  the sweep panel uses SWEEP_GAP_MS. Calls are always one at a time. */
  gapMs?: number;
  /** Give up on one call after this long (default STT_CLIENT_TIMEOUT_MS). */
  clientTimeoutMs?: number;
  /** Injectable for tests. */
  sleep?: (ms: number) => Promise<void>;
  /** Told before every wait, so the page can show "waiting for rate limit". */
  onWait?: (reason: "gap" | "rate_limit", ms: number) => void;
  /** Shared across the prompts of one round so the gap and a rate-limit
   *  block carry over from one prompt to the next. */
  pacing?: PacingState;
  /** T3: score one form said 2-3 times as that answer, for every
   *  configuration alike (a configuration's own acceptRepeats wins). */
  acceptRepeats?: boolean;
}

/** Default gap between sweep calls (about 2 s, configurable on the page). */
export const SWEEP_GAP_MS = 2000;
/** Longest the sweep waits for a rate limit to reset before its one retry. */
export const MAX_RATE_LIMIT_WAIT_MS = 60000;
/** Used when Groq throttles without saying for how long. */
export const DEFAULT_RATE_LIMIT_WAIT_MS = 10000;

export interface PacingState {
  /** When the previous call finished (now() clock). */
  lastCallEndedAt: number | null;
  /** Do not call before this (set when Groq throttles or says none are left). */
  blockedUntil: number | null;
}

export function newPacingState(): PacingState {
  return { lastCallEndedAt: null, blockedUntil: null };
}

/**
 * Groq's reset values are durations like "2m59.56s", "7.66s", "120ms" or
 * "1h2m3s"; Retry-After is plain seconds. Returns ms, or null if unreadable.
 */
export function parseDurationMs(value: string | null | undefined): number | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const v = value.trim();
  if (/^\d+(\.\d+)?$/.test(v)) return Math.round(Number(v) * 1000);
  const re = /(\d+(?:\.\d+)?)(ms|h|m|s)/g;
  let total = 0;
  let consumed = "";
  for (let m = re.exec(v); m; m = re.exec(v)) {
    const n = Number(m[1]);
    total += m[2] === "h" ? n * 3600000 : m[2] === "m" ? n * 60000 : m[2] === "s" ? n * 1000 : n;
    consumed += m[0];
  }
  return consumed === v ? Math.round(total) : null;
}

/** How long Groq asks us to wait, from its headers (capped); null if it does not say. */
export function rateLimitWaitMs(
  rateLimit: Record<string, string> | null | undefined,
): number | null {
  if (!rateLimit) return null;
  const ms =
    parseDurationMs(rateLimit["retry-after"]) ??
    parseDurationMs(rateLimit["x-ratelimit-reset-requests"]);
  return ms === null ? null : Math.min(Math.max(ms, 0), MAX_RATE_LIMIT_WAIT_MS);
}

const isRateLimited = (t: VoiceTranscription | null) => t?.diagnostics?.providerStatus === 429;

class ClientTimeout extends Error {
  name = "ClientTimeout";
}

function withClientTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new ClientTimeout(`no reply within ${ms} ms`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

interface CallOutcome {
  transcription: VoiceTranscription | null;
  timedOut: boolean;
  /** Total time spent waiting for a rate limit before the counted call. */
  rateLimitWaitMs: number | null;
  /** Round trip of the call that produced `transcription` (waits excluded). */
  latencyMs: number;
}

/**
 * One transcription, paced: wait out the gap (and any rate-limit block), make
 * the call under the client time limit, and if Groq answers 429, wait for the
 * time it names (capped) and retry exactly once.
 */
async function pacedTranscribe(request: TranscribeRequest, deps: SweepDeps): Promise<CallOutcome> {
  const now = deps.now ?? (() => Date.now());
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const pacing = deps.pacing ?? newPacingState();
  const gapMs = deps.gapMs ?? 0;
  const timeoutMs = deps.clientTimeoutMs ?? STT_CLIENT_TIMEOUT_MS;
  let waited: number | null = null;

  const waitTurn = async () => {
    const t = now();
    const block = pacing.blockedUntil !== null ? pacing.blockedUntil - t : 0;
    const gap = pacing.lastCallEndedAt !== null ? pacing.lastCallEndedAt + gapMs - t : 0;
    if (block > 0 && block >= gap) {
      deps.onWait?.("rate_limit", block);
      waited = (waited ?? 0) + block;
      await sleep(block);
    } else if (gap > 0) {
      deps.onWait?.("gap", gap);
      await sleep(gap);
    }
    pacing.blockedUntil = null;
  };

  const callOnce = async () => {
    await waitTurn();
    const started = now();
    let transcription: VoiceTranscription | null = null;
    let timedOut = false;
    try {
      transcription = await withClientTimeout(deps.transcribe(request), timeoutMs);
    } catch (error) {
      timedOut = error instanceof ClientTimeout;
    }
    const ended = now();
    pacing.lastCallEndedAt = ended;
    // Groq says nothing is left in this window: hold the NEXT call until reset.
    const rl = transcription?.diagnostics?.rateLimit;
    if (rl?.["x-ratelimit-remaining-requests"] === "0") {
      const reset = rateLimitWaitMs(rl);
      if (reset) pacing.blockedUntil = ended + reset;
    }
    return { transcription, timedOut, latencyMs: ended - started };
  };

  let outcome = await callOnce();
  if (isRateLimited(outcome.transcription)) {
    const ms =
      rateLimitWaitMs(outcome.transcription!.diagnostics!.rateLimit) ?? DEFAULT_RATE_LIMIT_WAIT_MS;
    pacing.blockedUntil = Math.max(pacing.blockedUntil ?? 0, now() + ms);
    outcome = await callOnce();
  }
  return { ...outcome, rateLimitWaitMs: waited };
}

function toBase64(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  let binary = "";
  for (let i = 0; i < view.length; i += 0x8000) {
    binary += String.fromCharCode(...view.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** Loudest 20 ms frame and the 20th-percentile frame of the raw recording. */
export function levelsOf(raw: RawRecording): { peakRms: number; noiseFloor: number } {
  const { rms } = frameRmsList(raw.pcm, raw.sampleRate);
  if (!rms.length) return { peakRms: 0, noiseFloor: 0 };
  const sorted = [...rms].sort((a, b) => a - b);
  const round = (v: number) => Math.round(v * 10000) / 10000;
  return {
    peakRms: round(sorted[sorted.length - 1]),
    noiseFloor: round(sorted[Math.floor((sorted.length - 1) * 0.2)]),
  };
}

/** One configuration on one already-recorded clip. */
export async function runConfigOnRecording(
  raw: RawRecording,
  config: SttConfig,
  round: SweepRound,
  index: number,
  deps: SweepDeps,
  take = 1,
): Promise<SweepRow> {
  const { row, transcription } = await judgeRecording(raw, config, round, index, deps, take);
  deps.onRow?.(row, config, transcription);
  return row;
}

async function judgeRecording(
  raw: RawRecording,
  config: SttConfig,
  round: SweepRound,
  index: number,
  deps: SweepDeps,
  take: number,
): Promise<{ row: SweepRow; transcription: VoiceTranscription | null }> {
  const expected = targetFor(round, index);
  const acceptRepeats = config.acceptRepeats ?? deps.acceptRepeats ?? false;
  const levels = levelsOf(raw);
  const clipMs = Math.round((raw.pcm.length * 1000) / raw.sampleRate);
  const segmented: Segmented = await segmentForConfig(raw, config);
  const base = {
    round,
    index,
    take,
    config: config.name,
    model: config.model,
    expected,
    noSpeechProb: null,
    avgLogprob: null,
    peakRms: levels.peakRms,
    noiseFloor: levels.noiseFloor,
    stopReason: segmented.stopReason,
    clipMs,
    httpStatus: null,
    providerError: null,
    providerMessage: null,
    rateLimitRemaining: null,
    rateLimitReset: null,
    serverMs: null,
    attemptMs: null,
    rateLimitWaitMs: null,
    micApplied: raw.capture ? describeTrackSettings(raw.capture.trackSettings) : null,
    micRequested: raw.capture ? JSON.stringify(raw.capture.constraintsRequested) : null,
    recorderMimeType: raw.capture?.recorderMimeType ?? null,
    recordingMode: raw.capture ? `${raw.capture.recordingMode} (${raw.capture.chunkCount} chunk${raw.capture.chunkCount === 1 ? "" : "s"})` : null,
    acceptRepeats,
    mode: config.wordMode ? ("word" as const) : ("letter" as const),
    engine: "whisper" as const,
    alternatives: null,
  } satisfies Omit<SweepRow, "heard" | "verdict" | "failureClass" | "latencyMs" | "retries">;
  // Nothing worth sending: judged exactly like production's "not heard".
  if (!segmented.pcm) {
    return {
      transcription: null,
      row: {
        ...base,
        heard: null,
        verdict: "not_heard",
        failureClass: segmented.failureClass ?? "silence",
        latencyMs: null,
        retries: null,
      },
    };
  }
  const hint = sttPromptFor(config, "letter", expected);
  const wav = encodeWav(segmented.pcm, raw.sampleRate);
  // D3 (diagnostics): the exact clip sent, kept in memory for download, and
  // what is in it. The raw recording is what the segmenter trimmed from.
  const sentClip = new Blob([wav], { type: "audio/wav" });
  const rawMs = Math.round((raw.pcm.length * 1000) / raw.sampleRate);
  const sentMs = Math.round((segmented.pcm.length * 1000) / raw.sampleRate);
  const clipFacts = {
    sentClip,
    originalClip: raw.capture?.originalBlob,
    clipHeader: describeHeader(inspectAudioHeader(new Uint8Array(wav))),
    clipStats: describeStats(pcmStats(segmented.pcm, raw.sampleRate)),
    vadTrimmed:
      sentMs < rawMs
        ? `trimmed ${rawMs} -> ${sentMs} ms (${segmented.stopReason}), gain x${segmented.gain ?? 1}`
        : `not trimmed (${rawMs} ms), gain x${segmented.gain ?? 1}`,
  };
  const call = await pacedTranscribe(
    {
      audioBase64: toBase64(wav),
      mimeType: "audio/wav",
      hint,
      model: config.model,
      ...sttRequestFacts("letter", levels.peakRms),
      ...(config.providerOverride ? { override: config.providerOverride } : {}),
    },
    deps,
  );
  const { transcription, latencyMs } = call;
  const d = transcription?.diagnostics;
  const signals = heardSignalsFrom({
    clip: { durationMs: clipMs, signalPeakRms: levels.peakRms },
    capture: { audibleFrames: null, signalAnalysis: "detected" },
    diagnostics: d,
    speechMs: segmented.speechMs,
  });
  const verdict = judge(expected, transcription, signals, {
    hint,
    acceptYouForU: config.acceptYouForU,
    acceptRepeats,
    wordMode: config.wordMode === true,
    experimentalAliases: d?.experimentalAliases === true,
    sameLetterRepeats: d?.sameLetterRepeats === true,
    lenientVowelRetry: d?.lenientVowelRetry === true,
    accentAliases: d?.accentAliases === true,
  });
  return {
    transcription,
    row: {
      ...base,
      heard: transcription?.transcript ?? d?.guardedTranscript ?? null,
      verdict: verdict.verdict,
      // A reply that never came is our own time limit, not "the network".
      failureClass: call.timedOut ? "client_timeout" : verdict.failureClass,
      noSpeechProb: d?.noSpeechProb ?? null,
      avgLogprob: d?.avgLogprob ?? null,
      latencyMs,
      retries: d?.retryCount ?? null,
      model: d?.model ?? config.model,
      httpStatus: d?.providerStatus ?? null,
      providerError: d?.providerError ?? null,
      providerMessage: d?.providerErrorMessage ?? null,
      rateLimitRemaining: d?.rateLimit?.["x-ratelimit-remaining-requests"] ?? null,
      rateLimitReset: d?.rateLimit?.["x-ratelimit-reset-requests"] ?? null,
      serverMs: d?.serverTotalMs ?? null,
      attemptMs: d?.attemptMs?.length ? d.attemptMs.join("+") : null,
      rateLimitWaitMs: call.rateLimitWaitMs,
      provider: d?.provider ?? null,
      language: d?.language ?? null,
      boosting: d?.boosting ?? null,
      fallbackUsed: d?.fallbackUsed ?? null,
      emptyOnStrongSignal: d?.emptyOnStrongSignal ?? null,
      experimentalAlias:
        verdict.verdict === "accepted" || verdict.verdict === "wrong"
          ? experimentalAliasFor(expected, transcription?.transcript)
          : null,
      overrideApplied: d?.overrideApplied ?? null,
      ...overrideFacts(config, d),
      providerQuery: d?.providerQuery ?? null,
      contentTypeSent: d?.contentTypeSent ?? null,
      providerTranscript: d?.providerTranscript ?? null,
      ...clipFacts,
    },
  };
}

/** T5: one prompt through the browser recognizer, which listens for itself. */
export async function runBrowserPrompt(
  round: SweepRound,
  index: number,
  config: BrowserRecognizerConfig,
  deps: {
    recognize: (config: BrowserRecognizerConfig) => Promise<BrowserRecognition>;
    acceptRepeats?: boolean;
    onRow?: (row: SweepRow) => void;
  },
  take = 1,
): Promise<SweepRow> {
  const expected = targetFor(round, index);
  const result = await deps.recognize(config);
  const transcripts = result.alternatives.map((a) => a.transcript);
  const acceptRepeats = deps.acceptRepeats ?? false;
  const verdict = judgeBrowser(expected, transcripts, result.error, { acceptRepeats });
  const row: SweepRow = {
    round,
    index,
    take,
    config: config.name,
    model: `browser ${config.lang}`,
    expected,
    heard:
      verdict.acceptedAlternative !== null
        ? transcripts[verdict.acceptedAlternative]
        : (transcripts[0] ?? null),
    verdict: verdict.verdict,
    failureClass: verdict.failureClass,
    noSpeechProb: null,
    avgLogprob: null,
    peakRms: null,
    noiseFloor: null,
    stopReason: result.error,
    clipMs: null,
    latencyMs: result.latencyMs,
    retries: null,
    httpStatus: null,
    providerError: result.error,
    providerMessage: null,
    rateLimitRemaining: null,
    rateLimitReset: null,
    serverMs: null,
    attemptMs: null,
    rateLimitWaitMs: null,
    acceptRepeats,
    mode: "letter",
    engine: "browser",
    alternatives: formatAlternatives(result.alternatives),
  };
  deps.onRow?.(row);
  return row;
}

/**
 * T7: did a configuration's provider override take effect? The sweep's
 * "deepgram-nova-3" rows ran as nova-2 with overrideApplied=false: the
 * server ignores overrides unless STT_ALLOW_OVERRIDE=true (the default is
 * off), and the rows did not say so loudly. Now they do.
 */
export function overrideFacts(
  config: SttConfig,
  d: VoiceTranscription["diagnostics"] | undefined,
): { overrideRequested: boolean; overrideReceived: boolean | null; overrideWarning: string | null } {
  const requested = Boolean(config.providerOverride);
  const received = d ? d.overrideRequested === true : null;
  if (!requested || !d || d.overrideApplied === true) {
    return { overrideRequested: requested, overrideReceived: received, overrideWarning: null };
  }
  const ranAs = `${d.provider ?? "?"} ${d.model ?? "?"}`;
  const asked = [config.providerOverride?.provider, config.providerOverride?.model].filter(Boolean).join(" ");
  return {
    overrideRequested: true,
    overrideReceived: received,
    overrideWarning: received
      ? `OVERRIDE NOT APPLIED: the server has STT_ALLOW_OVERRIDE off; this row ran as ${ranAs}, not ${asked}`
      : `OVERRIDE NOT RECEIVED by the server (an older deployment?); this row ran as ${ranAs}, not ${asked}`,
  };
}

/** One prompt across all selected configurations: one recording per distinct
 *  microphone setting and prompt (letter / word mode), every configuration run
 *  on its group's recording, one call at a time. */
export async function runSweepPrompt(
  round: SweepRound,
  index: number,
  configs: readonly SttConfig[],
  deps: SweepDeps,
  take = 1,
): Promise<SweepRow[]> {
  // One pacing state for the whole prompt when the caller did not share one.
  const paced = deps.pacing ? deps : { ...deps, pacing: newPacingState() };
  const groups = new Map<string, SttConfig[]>();
  for (const c of configs) {
    groups.set(recordingKey(c), [...(groups.get(recordingKey(c)) ?? []), c]);
  }
  const rows: SweepRow[] = [];
  for (const group of groups.values()) {
    const raw = await paced.record(group[0]);
    for (const config of group) {
      rows.push(await runConfigOnRecording(raw, config, round, index, paced, take));
    }
  }
  return rows;
}
