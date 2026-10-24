// What happened to this browser session's telemetry writes, for the
// /diagnostics/voice "Last telemetry write" panel. Counters only: no audio, no
// keys, no learner names or ids. Item ids are curriculum ids ("letter-a").
//
// Kept in sessionStorage as well as memory, so opening the diagnostics page by
// typing its URL (a full page load) still shows the attempts made earlier in
// the same tab. Every storage access is guarded: a browser without it just
// keeps in-memory counts.

export interface TelemetryAttemptEntry {
  at: string;
  itemId: string;
  outcome: string;
  failureClass: string | null;
  /** What was asked for and what came back, with the signals used to judge it. */
  expected?: string;
  heard?: string | null;
  noSpeechProb?: number | null;
  avgLogprob?: number | null;
  peakRms?: number | null;
  durationMs?: number | null;
  /** M3: why the recording stopped, and what was uploaded. */
  endReason?: string | null;
  mimeSent?: string | null;
  sentDurationMs?: number | null;
  gain?: number | null;
  /** "inserted (HTTP 201)", "failed (...)", or "skipped (reason)". */
  result: string;
}

export interface TelemetryLastError {
  at: string;
  status: number | null;
  code: string | null;
  message: string | null;
  /** Which writer: the per-attempt telemetry row, or the legacy unmatched-transcript row. */
  path: "telemetry" | "legacy";
}

export interface TelemetryStats {
  /** Attempts handed to reportVoiceAttempt (Reading and Math). */
  reported: number;
  /** Telemetry inserts actually sent. */
  tried: number;
  succeeded: number;
  failed: number;
  skipped: number;
  skippedByReason: Record<string, number>;
  lastSkipReason: string | null;
  lastError: TelemetryLastError | null;
  /** The old unmatched-transcript writer (wrong, non-empty transcripts only). */
  legacy: { tried: number; succeeded: number; failed: number };
  recent: TelemetryAttemptEntry[];
}

const STORAGE_KEY = "voice-telemetry-status-v1";
const MAX_RECENT = 8;
const MAX_MESSAGE = 300;

function empty(): TelemetryStats {
  return {
    reported: 0,
    tried: 0,
    succeeded: 0,
    failed: 0,
    skipped: 0,
    skippedByReason: {},
    lastSkipReason: null,
    lastError: null,
    legacy: { tried: 0, succeeded: 0, failed: 0 },
    recent: [],
  };
}

function load(): TelemetryStats {
  try {
    const raw = typeof sessionStorage !== "undefined" ? sessionStorage.getItem(STORAGE_KEY) : null;
    if (!raw) return empty();
    const parsed = JSON.parse(raw) as Partial<TelemetryStats>;
    return { ...empty(), ...parsed, legacy: { ...empty().legacy, ...parsed.legacy } };
  } catch {
    return empty();
  }
}

let stats: TelemetryStats = load();
const listeners = new Set<() => void>();

function commit() {
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
    }
  } catch {
    /* in-memory only */
  }
  // A new object each time so useSyncExternalStore sees the change.
  stats = { ...stats };
  for (const listener of listeners) listener();
}

/** Error text is a database/PostgREST message; still, never let a credential
 *  shaped string through, and keep it short. */
export function safeMessage(message: string | null | undefined): string | null {
  if (!message) return null;
  return message
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[redacted]")
    .replace(/\b(sb_[a-z]+_|gsk_|sk-)[\w-]+/gi, "[redacted]")
    .slice(0, MAX_MESSAGE);
}

function pushRecent(entry: TelemetryAttemptEntry) {
  stats.recent = [entry, ...stats.recent].slice(0, MAX_RECENT);
}

export interface AttemptSummary {
  itemId: string;
  outcome: string;
  failureClass: string | null;
  /** What was asked for and what came back, with the signals used to judge it. */
  expected?: string;
  heard?: string | null;
  noSpeechProb?: number | null;
  avgLogprob?: number | null;
  peakRms?: number | null;
  durationMs?: number | null;
  /** M3: why the recording stopped, and what was uploaded. */
  endReason?: string | null;
  mimeSent?: string | null;
  sentDurationMs?: number | null;
  gain?: number | null;
}

const num = (v: number | null | undefined, digits: number) =>
  typeof v === "number" && Number.isFinite(v) ? v.toFixed(digits) : "n/a";

/** One recent attempt as a plain-text line for the diagnostics panel. */
export function describeAttemptEntry(e: TelemetryAttemptEntry): string {
  const head = `${e.itemId}: ${e.outcome}${e.failureClass ? ` (${e.failureClass})` : ""} - ${e.result}`;
  if (e.expected === undefined) return head;
  const heard = e.heard == null ? "nothing" : `"${e.heard}"`;
  return (
    `${head} | expected "${e.expected}", heard ${heard}` +
    ` | no_speech ${num(e.noSpeechProb, 2)}, logprob ${num(e.avgLogprob, 2)},` +
    ` peak RMS ${num(e.peakRms, 4)}, ${e.durationMs ?? "n/a"} ms` +
    (e.mimeSent
      ? ` | stopped: ${e.endReason ?? "n/a"}, sent ${e.mimeSent} ${e.sentDurationMs ?? "?"} ms, gain x${e.gain ?? 1}`
      : "")
  );
}

export const telemetryStatus = {
  get: (): TelemetryStats => stats,
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  reset(): void {
    stats = empty();
    commit();
  },
  reported(): void {
    stats.reported++;
    commit();
  },
  tried(): void {
    stats.tried++;
    commit();
  },
  succeeded(attempt: AttemptSummary, status: number | null): void {
    stats.succeeded++;
    pushRecent({
      at: new Date().toISOString(),
      ...attempt,
      result: `inserted (HTTP ${status ?? "?"})`,
    });
    commit();
  },
  failed(
    attempt: AttemptSummary,
    error: { status: number | null; code: string | null; message: string | null },
  ): void {
    const message = safeMessage(error.message);
    stats.failed++;
    stats.lastError = { at: new Date().toISOString(), ...error, message, path: "telemetry" };
    pushRecent({
      at: new Date().toISOString(),
      ...attempt,
      result: `failed (HTTP ${error.status ?? "no response"}, ${error.code ?? "no code"})`,
    });
    commit();
  },
  skipped(reason: string, attempt?: AttemptSummary): void {
    stats.skipped++;
    stats.skippedByReason = {
      ...stats.skippedByReason,
      [reason]: (stats.skippedByReason[reason] ?? 0) + 1,
    };
    stats.lastSkipReason = reason;
    if (attempt) {
      pushRecent({ at: new Date().toISOString(), ...attempt, result: `skipped (${reason})` });
    }
    commit();
  },
  legacyTried(): void {
    stats.legacy = { ...stats.legacy, tried: stats.legacy.tried + 1 };
    commit();
  },
  legacyResult(
    ok: boolean,
    error?: { status: number | null; code: string | null; message: string | null },
  ): void {
    stats.legacy = {
      ...stats.legacy,
      succeeded: stats.legacy.succeeded + (ok ? 1 : 0),
      failed: stats.legacy.failed + (ok ? 0 : 1),
    };
    if (!ok && error) {
      stats.lastError = {
        at: new Date().toISOString(),
        ...error,
        message: safeMessage(error.message),
        path: "legacy",
      };
    }
    commit();
  },
};

/** Plain-text lines for the diagnostics panel. */
export function describeTelemetryStats(s: TelemetryStats): string[] {
  const skipReasons = Object.entries(s.skippedByReason)
    .map(([reason, n]) => `${reason} x${n}`)
    .join(", ");
  const lines = [
    `Attempts reported: ${s.reported}`,
    `Inserts tried: ${s.tried}`,
    `Succeeded: ${s.succeeded}`,
    `Failed: ${s.failed}`,
    `Skipped: ${s.skipped}${skipReasons ? ` (${skipReasons})` : ""}`,
    `Old unmatched-transcript writer: tried ${s.legacy.tried}, succeeded ${s.legacy.succeeded}, failed ${s.legacy.failed}`,
  ];
  if (s.lastError) {
    const e = s.lastError;
    lines.push(
      `Last error (${e.path} writer, ${e.at}): HTTP status ${e.status ?? "no response"}, code ${
        e.code ?? "none"
      }, message: ${e.message ?? "none"}`,
    );
  } else {
    lines.push("Last error: none");
  }
  return lines;
}
