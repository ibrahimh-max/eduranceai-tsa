// Measurement sweep (on /diagnostics/voice, behind the diagnostics flag).
// Guided: shows "Say: B", records once, runs every selected configuration on
// that same recording, and tabulates the result. Silence and background-noise
// rounds measure false accepts. No audio is stored; rows are marked as sweep
// data; nothing identifies a learner.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { transcribeReadingAttempt } from "@/lib/readingSpeech.functions";
import { reportVoiceAttempt } from "@/modules/reading/transcriptLog";
import {
  STT_CONFIGS,
  DEFAULT_STT_CONFIG_NAME,
  activeSttConfig,
  type SttConfig,
} from "../sttConfig";
import {
  DEFAULT_PASS_BAR,
  LETTERS,
  MIN_TRUSTED_CONTROLS,
  NOISE_ROUND_SIZE,
  SILENCE_ROUND_SIZE,
  combineEngines,
  describeSummary,
  describeBar,
  rowsToCsv,
  safestConfig,
  summaryToCsv,
  summarize,
  targetFor,
  type PassBar,
  type SweepRound,
  type SweepRow,
} from "./sweepModel";
import {
  newPacingState,
  runBrowserPrompt,
  runSweepPrompt,
  SWEEP_GAP_MS,
  type SweepDeps,
  type TranscribeRequest,
} from "./sweepRunner";
import { recordRaw, SWEEP_RECORD_MS } from "./rawCapture";
import { MicLevelMeter } from "./MicLevelMeter";
import type { VoiceHealthReport } from "@/lib/voiceHealth";
import { clipFileName, downloadBlob } from "../captureDebug";
import {
  BROWSER_RECOGNIZER_CONFIGS,
  isBrowserRecognitionSupported,
  recognizeOnce,
} from "./browserRecognizer";
import { exampleWordFor } from "./exampleWords";

const ROUND_SIZE: Record<SweepRound, number> = {
  letters: LETTERS.length,
  silence: SILENCE_ROUND_SIZE,
  noise: NOISE_ROUND_SIZE,
};

function promptText(
  round: SweepRound,
  index: number,
  take: number,
  takes: number,
  wordMode = false,
): string {
  const of = takes > 1 ? ` (take ${take} of ${takes})` : "";
  const letter = targetFor(round, index);
  if (round === "letters" && wordMode) return `Say: ${letter} ... ${exampleWordFor(letter)}${of}`;
  if (round === "letters") return `Say: ${letter}${of}`;
  if (round === "silence") return "Stay silent";
  return "Make background noise (talk nearby, music, a fan) but do not say a letter";
}

type Status =
  | { kind: "idle" }
  | {
      kind: "ready" | "recording" | "checking" | "rate_limit" | "listening";
      round: SweepRound;
      index: number;
      take: number;
      waitMs?: number;
      wordMode?: boolean;
    };

export function SweepPanel() {
  const transcribe = useServerFn(transcribeReadingAttempt);
  const [selected, setSelected] = useState<string[]>([DEFAULT_STT_CONFIG_NAME]);
  const [bar, setBar] = useState<PassBar>(DEFAULT_PASS_BAR);
  const [rows, setRows] = useState<SweepRow[]>([]);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [gapMs, setGapMs] = useState(SWEEP_GAP_MS);
  const [takes, setTakes] = useState(1);
  const [acceptRepeats, setAcceptRepeats] = useState(true);
  const [browserSelected, setBrowserSelected] = useState<string[]>(["browser-en-IN"]);
  // Checked after mount: the server render has no window, and a different
  // first render would not hydrate.
  const [browserSupported, setBrowserSupported] = useState(false);
  useEffect(() => setBrowserSupported(isBrowserRecognitionSupported()), []);
  // Which provider the server uses (names and booleans only, never a key).
  const [server, setServer] = useState<VoiceHealthReport | null | "checking">("checking");
  useEffect(() => {
    let live = true;
    fetch("/api/health/voice", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((h) => live && setServer(h))
      .catch(() => live && setServer(null));
    return () => {
      live = false;
    };
  }, []);
  const stopRef = useRef(false);

  const configs = useMemo(() => STT_CONFIGS.filter((c) => selected.includes(c.name)), [selected]);

  const runRound = useCallback(
    async (round: SweepRound) => {
      if (!configs.length) return;
      stopRef.current = false;
      setError(null);
      // One pacing state per round: calls stay one at a time, gapMs apart,
      // and a rate-limit wait carries over to the next prompt.
      const pacing = newPacingState();
      const roundTakes = round === "letters" ? takes : 1;
      const prompts: { index: number; take: number }[] = [];
      for (let index = 0; index < ROUND_SIZE[round]; index++)
        for (let take = 1; take <= roundTakes; take++) prompts.push({ index, take });
      for (const { index, take } of prompts) {
        if (stopRef.current) break;
        const at = { round, index, take };
        try {
          const deps: SweepDeps = {
            pacing,
            gapMs,
            acceptRepeats,
            onWait: (reason: "gap" | "rate_limit", ms: number) =>
              setStatus(
                reason === "rate_limit"
                  ? { kind: "rate_limit", ...at, waitMs: ms }
                  : { kind: "checking", ...at },
              ),
            // Every recording is announced with its own prompt: a second
            // microphone group, or word mode, records separately.
            record: async (config: SttConfig) => {
              const prompt = { ...at, wordMode: config.wordMode === true };
              setStatus({ kind: "ready", ...prompt });
              await new Promise((r) => setTimeout(r, 1200));
              setStatus({ kind: "recording", ...prompt });
              const raw = await recordRaw(config);
              setStatus({ kind: "checking", ...prompt });
              return raw;
            },
            transcribe: async (request: TranscribeRequest) => {
              setStatus({ kind: "checking", ...at });
              return transcribe({ data: request });
            },
            onRow: (row, config, transcription) => {
              // A sweep-marked telemetry row: no audio, no learner.
              reportVoiceAttempt({
                itemId: `sweep-${row.round}-${row.expected.toLowerCase()}`,
                expectedAnswer: row.expected,
                capture: null,
                transcription,
                matched: row.verdict === "accepted",
                marks: { sweep: true, configName: config.name, sweepRound: row.round },
              });
            },
          };
          const newRows = await runSweepPrompt(round, index, configs, deps, take);
          setRows((prev) => [...prev, ...newRows]);
        } catch (e) {
          setError(
            `Recording failed: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`,
          );
          break;
        }
      }
      setStatus({ kind: "idle" });
    },
    [configs, transcribe, gapMs, takes, acceptRepeats],
  );

  // T5: the browser recognizer's own pass over the same prompts. It listens
  // for itself, so it cannot hear the exact recording Whisper heard.
  const runBrowserRound = useCallback(
    async (round: SweepRound) => {
      const chosen = BROWSER_RECOGNIZER_CONFIGS.filter((c) => browserSelected.includes(c.name));
      if (!chosen.length) return;
      stopRef.current = false;
      setError(null);
      const roundTakes = round === "letters" ? takes : 1;
      for (let index = 0; index < ROUND_SIZE[round] && !stopRef.current; index++) {
        for (let take = 1; take <= roundTakes && !stopRef.current; take++) {
          for (const config of chosen) {
            if (stopRef.current) break;
            const at = { round, index, take };
            setStatus({ kind: "ready", ...at });
            await new Promise((r) => setTimeout(r, 1200));
            if (stopRef.current) break;
            setStatus({ kind: "listening", ...at });
            const row = await runBrowserPrompt(
              round,
              index,
              config,
              { recognize: (c) => recognizeOnce({ lang: c.lang }), acceptRepeats },
              take,
            );
            setRows((prev) => [...prev, row]);
            if (row.failureClass === "browser_permission_denied") {
              setError("The browser recognizer was refused the microphone. Allow it and run again.");
              stopRef.current = true;
            }
          }
        }
      }
      setStatus({ kind: "idle" });
    },
    [browserSelected, takes, acceptRepeats],
  );

  const summaries = useMemo(() => summarize(rows, bar), [rows, bar]);
  // T7: rows whose provider override was asked for but not applied.
  const overrideWarnings = useMemo(() => rows.filter((r) => r.overrideWarning), [rows]);
  const combined = useMemo(() => {
    const whisper = [...new Set(rows.filter((r) => r.engine === "whisper").map((r) => r.config))];
    const browser = [...new Set(rows.filter((r) => r.engine === "browser").map((r) => r.config))];
    return whisper.flatMap((w) => browser.map((b) => ({ w, b, s: combineEngines(rows, w, b, bar) })));
  }, [rows, bar]);
  const safest = useMemo(() => safestConfig(summaries), [summaries]);
  const csv = useMemo(() => rowsToCsv(rows, true, true), [rows]);
  const summaryCsv = useMemo(() => summaryToCsv(summaries), [summaries]);
  const busy = status.kind !== "idle";
  const controlsRun = useMemo(() => rows.filter((r) => r.round !== "letters").length, [rows]);
  const controlsPerConfig = useMemo(
    () => Math.min(...summaries.map((s) => s.controls)),
    [summaries],
  );

  return (
    <section data-section="sweep" style={{ marginTop: 40 }}>
      <h2>Measurement sweep</h2>
      <p data-field="active-config">
        Production uses: <strong>{activeSttConfig().name}</strong> ({activeSttConfig().description})
      </p>
      <p data-field="server-provider">
        {server === "checking"
          ? "Server speech provider: checking..."
          : server?.sttProvider
          ? `Server speech provider: ${server.sttProvider} ${server.model ?? ""} (${server.language ?? ""}, boosting ${
              server.boosting === null || server.boosting === undefined ? "n/a" : server.boosting ? "on" : "off"
            }); fallback ${server.sttFallback ?? "none"}; Deepgram key ${server.deepgramKeyPresent ? "set" : "missing"}, Groq key ${
              server.groqKeyPresent ? "set" : "missing"
            }; per-configuration override ${server.overrideAllowed ? "ALLOWED" : "off (deepgram-* / groq-whisper rows use the server default)"}; experimental aliases ${
              server.experimentalAliases ? "on" : "off"
            }.`
          : "Server speech provider: unknown (/api/health/voice did not answer)."}
      </p>
      <p>
        Records each prompt once ({SWEEP_RECORD_MS / 1000} s) and runs every ticked configuration on
        that same recording. Nothing is saved except a sweep-marked result row (no audio).
        Configurations with different microphone settings need their own recording, so they are
        recorded one after another.
      </p>
      <MicLevelMeter />
      <fieldset disabled={busy}>
        <legend>Configurations</legend>
        {STT_CONFIGS.map((c) => (
          <label key={c.name} style={{ display: "block" }}>
            <input
              type="checkbox"
              checked={selected.includes(c.name)}
              onChange={(e) =>
                setSelected((prev) =>
                  e.target.checked ? [...prev, c.name] : prev.filter((n) => n !== c.name),
                )
              }
            />{" "}
            <strong>{c.name}</strong> - {c.description}
          </label>
        ))}
      </fieldset>
      <fieldset disabled={busy}>
        <legend>Pass bar</legend>
        <label>
          A-Z accepted at least{" "}
          <input
            type="number"
            min={0}
            max={100}
            value={bar.minAcceptedPct}
            onChange={(e) => setBar({ ...bar, minAcceptedPct: Number(e.target.value) })}
            style={{ width: 60 }}
          />
          %
        </label>{" "}
        <label>
          false accepts at most{" "}
          <input
            type="number"
            min={0}
            max={100}
            value={bar.maxFalseAcceptPct}
            onChange={(e) => setBar({ ...bar, maxFalseAcceptPct: Number(e.target.value) })}
            style={{ width: 60 }}
          />
          %
        </label>
      </fieldset>
      <fieldset disabled={busy}>
        <legend>Pacing and takes</legend>
        <label>
          Gap between calls{" "}
          <input
            type="number"
            min={0}
            max={20000}
            step={250}
            value={gapMs}
            onChange={(e) => setGapMs(Math.max(0, Number(e.target.value) || 0))}
            style={{ width: 80 }}
          />{" "}
          ms
        </label>{" "}
        <label>
          <input
            type="checkbox"
            checked={takes === 3}
            onChange={(e) => setTakes(e.target.checked ? 3 : 1)}
          />{" "}
          3 takes per letter
        </label>{" "}
        <label>
          <input
            type="checkbox"
            checked={acceptRepeats}
            onChange={(e) => setAcceptRepeats(e.target.checked)}
          />{" "}
          Accept repeats (&quot;Q! Q!&quot; as Q; not yet in production)
        </label>
        <p style={{ margin: "4px 0 0" }}>
          Every ticked configuration runs in every round (A-Z, silent, background noise). Calls are
          sent one at a time.
        </p>
      </fieldset>
      <fieldset disabled={busy}>
        <legend>Browser recognizer (separate pass, free second opinion)</legend>
        {browserSupported ? (
          <>
            {BROWSER_RECOGNIZER_CONFIGS.map((c) => (
              <label key={c.name} style={{ display: "block" }}>
                <input
                  type="checkbox"
                  checked={browserSelected.includes(c.name)}
                  onChange={(e) =>
                    setBrowserSelected((prev) =>
                      e.target.checked ? [...prev, c.name] : prev.filter((n) => n !== c.name),
                    )
                  }
                />{" "}
                <strong>{c.name}</strong> - {c.description}
              </label>
            ))}
            <p style={{ margin: "4px 0" }}>
              It records for itself, so it hears a new take of each prompt, not the recording
              Whisper heard. Run it after (or before) the Whisper rounds; the combined view pairs
              them by prompt.
            </p>
            <button
              type="button"
              disabled={busy || !browserSelected.length}
              onClick={() => void runBrowserRound("letters")}
            >
              Browser pass: A-Z
            </button>{" "}
            <button
              type="button"
              disabled={busy || !browserSelected.length}
              onClick={() => void runBrowserRound("silence")}
            >
              Browser pass: {SILENCE_ROUND_SIZE} silent
            </button>{" "}
            <button
              type="button"
              disabled={busy || !browserSelected.length}
              onClick={() => void runBrowserRound("noise")}
            >
              Browser pass: {NOISE_ROUND_SIZE} background noise
            </button>
          </>
        ) : (
          <p data-field="browser-unsupported">
            This browser has no speech recognizer (SpeechRecognition). Chrome and Edge do.
          </p>
        )}
      </fieldset>
      <p>
        <button
          type="button"
          disabled={busy || !configs.length}
          onClick={() => void runRound("letters")}
        >
          Run A-Z
        </button>{" "}
        <button
          type="button"
          disabled={busy || !configs.length}
          onClick={() => void runRound("silence")}
        >
          Run {SILENCE_ROUND_SIZE} silent
        </button>{" "}
        <button
          type="button"
          disabled={busy || !configs.length}
          onClick={() => void runRound("noise")}
        >
          Run {NOISE_ROUND_SIZE} background noise
        </button>{" "}
        <button type="button" disabled={!busy} onClick={() => (stopRef.current = true)}>
          Stop
        </button>{" "}
        <button type="button" disabled={busy || !rows.length} onClick={() => setRows([])}>
          Clear results
        </button>
      </p>
      <div
        data-field="sweep-prompt"
        style={{ fontSize: "2.4rem", fontWeight: 700, minHeight: "3.2rem" }}
        aria-live="polite"
      >
        {status.kind === "idle"
          ? ""
          : `${promptText(status.round, status.index, status.take, status.round === "letters" ? takes : 1, status.wordMode)}${
              status.kind === "ready"
                ? " (get ready...)"
                : status.kind === "recording"
                  ? " (recording...)"
                  : status.kind === "rate_limit"
                    ? ` (waiting for rate limit, about ${Math.ceil((status.waitMs ?? 0) / 1000)} s...)`
                    : status.kind === "listening"
                      ? " (browser recognizer listening...)"
                      : " (checking...)"
            }`}
      </div>
      {error && <p data-field="sweep-error">{error}</p>}
      {overrideWarnings.length > 0 && (
        <div
          role="alert"
          data-field="override-warning"
          style={{ border: "3px solid #b00", background: "#fee", padding: 12, margin: "12px 0", fontWeight: 700 }}
        >
          WARNING: {overrideWarnings.length} row(s) asked for a provider override that was NOT applied
          ({[...new Set(overrideWarnings.map((r) => r.config))].join(", ")}). They ran as the server
          default, so their names are wrong: {overrideWarnings[0].overrideWarning}. Set
          STT_ALLOW_OVERRIDE=true on this deployment, redeploy, and run them again.
        </div>
      )}
      <h3>Summary</h3>
      {summaries.length === 0 ? (
        <p>No results yet.</p>
      ) : (
        <>
          <ul data-field="sweep-summary">
            {summaries.map((s) => (
              <li key={s.config}>
                {overrideWarnings.some((r) => r.config === s.config) ? "[OVERRIDE NOT APPLIED - this is the server default, not this configuration] " : ""}
                {describeSummary(s, bar)}
              </li>
            ))}
          </ul>
          <div style={{ overflowX: "auto" }}>
            <table
              data-field="sweep-round-summary"
              style={{ fontSize: 13, borderCollapse: "collapse" }}
            >
              <thead>
                <tr>
                  {[
                    "config",
                    "round",
                    "attempts",
                    "accepted (false accepts in silence/noise)",
                    "wrong",
                    "not heard",
                    "technical",
                    "avg ms",
                    "slowest ms",
                    "pass bar",
                  ].map((h) => (
                    <th key={h} style={{ textAlign: "left", padding: "2px 6px" }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {summaries.flatMap((s) =>
                  s.byRound.map((r, i) => (
                    <tr key={`${s.config}|${r.round}`} data-round={r.round}>
                      {[
                        s.config,
                        r.round,
                        r.attempts,
                        `${r.accepted} (${r.acceptedPct ?? "n/a"}%)`,
                        `${r.wrong} (${r.wrongPct ?? "n/a"}%)`,
                        `${r.notHeard} (${r.notHeardPct ?? "n/a"}%)`,
                        `${r.technical} (${r.technicalPct ?? "n/a"}%)`,
                        r.avgLatencyMs ?? "",
                        r.slowestLatencyMs ?? "",
                        i === 0 ? describeBar(s, bar) : "",
                      ].map((v, j) => (
                        <td key={j} style={{ padding: "2px 6px" }}>
                          {String(v)}
                        </td>
                      ))}
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
      {controlsRun > 0 && controlsPerConfig < MIN_TRUSTED_CONTROLS && (
        <p data-field="sweep-small-sample">
          Sample too small to trust: {controlsPerConfig} silence/noise attempts per configuration;
          at least {MIN_TRUSTED_CONTROLS} are needed before a false-accept rate means anything.
        </p>
      )}
      <p data-field="sweep-safest">
        {safest
          ? `Safest so far: ${safest.config} (fewest false accepts, then most accepted). The production default is still ${activeSttConfig().name} until it is switched on purpose.`
          : "Safest so far: not enough data (run A-Z and the silence and noise rounds for each configuration)."}
      </p>
      {combined.length > 0 && (
        <>
          <h3>Combined view (Whisper and browser recognizer, paired by prompt)</h3>
          <ul data-field="sweep-combined">
            {combined.flatMap(({ w, b, s }) =>
              s.map((one) => <li key={`${w}|${b}|${one.config}`}>{describeSummary(one, bar)}</li>),
            )}
          </ul>
        </>
      )}
      <h3>Results</h3>
      <div style={{ overflowX: "auto" }}>
        <table data-field="sweep-table" style={{ fontSize: 13, borderCollapse: "collapse" }}>
          <thead>
            <tr>
              {[
                "round",
                "#",
                "config",
                "expected",
                "heard",
                "result",
                "failureClass",
                "no_speech",
                "logprob",
                "peak RMS",
                "noise floor",
                "stop reason",
                "clip ms",
                "latency ms",
                "retries",
                "take",
                "model",
                "http",
                "provider error",
                "provider message",
                "rate-limit left",
                "rate-limit reset",
                "server ms",
                "attempt ms",
                "rate-limit wait ms",
                "repeats",
                "mode",
                "engine",
                "alternatives",
                "provider",
                "language",
                "boosting",
                "fallback",
                "empty on strong",
                "experimental alias",
                "override applied",
                "mic requested",
                "mic applied",
                "recorder mime",
                "recording",
                "clip header",
                "clip level",
                "VAD / trim",
                "query sent",
                "content-type sent",
                "provider text",
                "clips",
              ].map((h) => (
                <th key={h} style={{ textAlign: "left", padding: "2px 6px" }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} data-verdict={r.verdict}>
                {[
                  r.round,
                  r.index + 1,
                  r.config,
                  r.expected,
                  r.heard ?? "",
                  r.verdict,
                  r.failureClass ?? "",
                  r.noSpeechProb ?? "",
                  r.avgLogprob ?? "",
                  r.peakRms ?? "",
                  r.noiseFloor ?? "",
                  r.stopReason ?? "",
                  r.clipMs ?? "",
                  r.latencyMs ?? "",
                  r.retries ?? "",
                  r.take,
                  r.model,
                  r.httpStatus ?? "",
                  r.providerError ?? "",
                  r.providerMessage ?? "",
                  r.rateLimitRemaining ?? "",
                  r.rateLimitReset ?? "",
                  r.serverMs ?? "",
                  r.attemptMs ?? "",
                  r.rateLimitWaitMs ?? "",
                  r.acceptRepeats ? "on" : "off",
                  r.mode,
                  r.engine,
                  r.alternatives ?? "",
                  r.provider ?? "",
                  r.language ?? "",
                  r.boosting === null || r.boosting === undefined ? "" : r.boosting ? "on" : "off",
                  r.fallbackUsed ? "yes" : "",
                  r.emptyOnStrongSignal ? "yes" : "",
                  r.experimentalAlias ?? "",
                  r.overrideApplied === null || r.overrideApplied === undefined ? "" : r.overrideApplied ? "yes" : "no",
                  r.micRequested ?? "",
                  r.micApplied ?? "",
                  r.recorderMimeType ?? "",
                  r.recordingMode ?? "",
                  r.clipHeader ?? "",
                  r.clipStats ?? "",
                  r.vadTrimmed ?? "",
                  r.providerQuery ?? "",
                  r.contentTypeSent ?? "",
                  r.providerTranscript === null || r.providerTranscript === undefined ? "" : JSON.stringify(r.providerTranscript),
                ].map((v, j) => (
                  <td key={j} style={{ padding: "2px 6px" }}>
                    {String(v)}
                  </td>
                ))}
                <td style={{ padding: "2px 6px", whiteSpace: "nowrap" }}>
                  {r.sentClip && (
                    <button
                      type="button"
                      data-field="download-sent"
                      onClick={() => downloadBlob(r.sentClip!, clipFileName("audio/wav", `sent-${r.config}-${r.expected}-${i}`))}
                    >
                      sent
                    </button>
                  )}{" "}
                  {r.originalClip && (
                    <button
                      type="button"
                      data-field="download-original"
                      onClick={() =>
                        downloadBlob(r.originalClip!, clipFileName(r.originalClip!.type, `original-${r.expected}-${i}`))
                      }
                    >
                      original
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Copy summary (CSV)</h3>
      <textarea
        readOnly
        value={summaryCsv}
        rows={4}
        data-field="sweep-summary-csv"
        style={{ width: "100%", fontSize: 12 }}
      />
      <h3>Copy results (CSV)</h3>
      <textarea readOnly value={csv} rows={6} style={{ width: "100%", fontSize: 12 }} />
    </section>
  );
}
