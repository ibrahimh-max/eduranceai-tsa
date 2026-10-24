import { useCallback, useState, useSyncExternalStore } from "react";
import { useServerFn } from "@tanstack/react-start";
import { transcribeReadingAttempt } from "@/lib/readingSpeech.functions";
import type { VoiceHealth } from "@/lib/voiceHealth";
import { SUPABASE_URL } from "@/integrations/supabase/client";
import { useVoiceTutor } from "./useVoiceTutor";
import { sttPromptFor } from "./sttHint";
import { activeSttConfig, sttRequestFacts } from "./sttConfig";
import { runDatabaseCheck, supabaseProjectRef } from "./databaseCheck";
import { describeAttemptEntry, describeTelemetryStats, telemetryStatus } from "./telemetryStatus";
import { buildSelfTestReport, type SelfTestFacts, type SelfTestRow } from "./selfTest";
import { SweepPanel } from "./sweep/SweepPanel";
import { CaptureDetails } from "./CaptureDetails";
import { scorerVerdict, type ScorerVerdict } from "./voiceTelemetry";
import type { VoiceTranscription } from "./useVoiceTutor";
import { heardSignalsFrom } from "./heardCheck";
import { getReadingItemById } from "@/modules/reading";
import { evaluateSpeech } from "@/modules/reading/speechEvidence";
import { CONSTRAINT_PRESETS, constraintPreset } from "./captureDebug";
import type { RecordedClip, VoiceCaptureDiagnostics } from "./useMicRecorder";

const EXPECTED = "A";

async function countAudioInputs(): Promise<number | null> {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === "audioinput").length;
  } catch {
    return null;
  }
}

function baseFacts(): SelfTestFacts {
  return {
    secureContext: typeof window !== "undefined" && window.isSecureContext === true,
    hasMediaRecorder: typeof MediaRecorder !== "undefined",
    hasGetUserMedia:
      typeof navigator !== "undefined" &&
      typeof navigator.mediaDevices?.getUserMedia === "function",
    audioInputCount: null,
    capture: null,
    health: null,
    expected: EXPECTED,
  };
}

/** Guided mic self-test on the real device. Diagnostic only: it records one
 *  clip, sends it through the production transcription path, and shows the
 *  result per stage. It writes nothing and touches no lesson state. */
/** Database check: no microphone involved. Shows the project id from the URL
 *  host (never a key) and the outcome of one real, marked test write. */
function DatabaseCheck() {
  const projectRef = supabaseProjectRef(SUPABASE_URL);
  const [state, setState] = useState<{
    status: "idle" | "running" | "pass" | "fail";
    text: string;
  }>({
    status: "idle",
    text: "Not run yet.",
  });

  const run = useCallback(async () => {
    setState({ status: "running", text: "Writing one test row…" });
    const { result, text } = await runDatabaseCheck();
    setState({ status: result.ok ? "pass" : "fail", text });
  }, []);

  return (
    <section data-section="database-check" style={{ marginTop: 40 }}>
      <h2>Database check</h2>
      <p>
        Works without the microphone. Writes one row marked <code>telemetry.test = true</code> (no
        learner data) through the same code path as real voice attempts.
      </p>
      <p data-field="project-id">
        Supabase project id: <strong>{projectRef ?? "unknown"}</strong>
      </p>
      <button type="button" onClick={() => void run()} disabled={state.status === "running"}>
        {state.status === "running" ? "Writing…" : "Run database check"}
      </button>
      <pre
        data-field="database-result"
        data-status={state.status}
        style={{ whiteSpace: "pre-wrap", marginTop: 16 }}
      >
        {state.text}
      </pre>
    </section>
  );
}

/** What happened to this tab's telemetry writes: real Reading and Math attempts
 *  feed it, so do an attempt, open this page, and read what happened. */
function TelemetryStatusPanel() {
  const stats = useSyncExternalStore(
    telemetryStatus.subscribe,
    telemetryStatus.get,
    telemetryStatus.get,
  );
  return (
    <section data-section="telemetry-status" style={{ marginTop: 40 }}>
      <h2>Last telemetry write</h2>
      <p>This browser tab only. Updated by every real Reading and Math attempt.</p>
      <pre data-field="telemetry-status" style={{ whiteSpace: "pre-wrap" }}>
        {describeTelemetryStats(stats).map((line) => `${line}\n`)}
      </pre>
      <h3>Recent attempts</h3>
      {stats.recent.length === 0 ? (
        <p data-field="telemetry-recent-empty">No attempts reported in this tab yet.</p>
      ) : (
        <ol data-field="telemetry-recent">
          {stats.recent.map((entry, i) => (
            <li key={`${entry.at}-${i}`}>{describeAttemptEntry(entry)}</li>
          ))}
        </ol>
      )}
      <button type="button" onClick={() => telemetryStatus.reset()}>
        Clear
      </button>
    </section>
  );
}

export function VoiceSelfTest() {
  const voice = useVoiceTutor();
  const transcribe = useServerFn(transcribeReadingAttempt);
  const [running, setRunning] = useState(false);
  const [rows, setRows] = useState<SelfTestRow[]>(() => buildSelfTestReport(baseFacts()));
  // Diagnostics only: the last attempt's capture facts, for CaptureDetails.
  const [capture, setCapture] = useState<VoiceCaptureDiagnostics | null>(null);
  const [lastClip, setLastClip] = useState<RecordedClip | null>(null);
  const [lastTranscription, setLastTranscription] = useState<VoiceTranscription | null>(null);
  const [lastScorer, setLastScorer] = useState<ScorerVerdict | null>(null);
  // D2: microphone processing to try (diagnostics only; default = production).
  const [presetId, setPresetId] = useState("default");

  const run = useCallback(async () => {
    setRunning(true);
    const facts = baseFacts();
    setRows(buildSelfTestReport(facts));
    try {
      facts.audioInputCount = await countAudioInputs();

      try {
        const res = await fetch("/api/health/voice", { cache: "no-store" });
        facts.health = res.ok ? ((await res.json()) as VoiceHealth) : null;
        facts.healthFetchFailed = !res.ok;
      } catch {
        facts.healthFetchFailed = true;
      }
      setRows(buildSelfTestReport(facts));

      // Diagnostics: keep the original recording too, for the download button.
      const preset = constraintPreset(presetId);
      const clip = await voice.record({ constraints: preset.constraints, keepOriginal: true });
      facts.capture = voice.lastCapture();
      setCapture(facts.capture);
      setLastClip(clip);
      setLastTranscription(null);
      setLastScorer(null);
      setRows(buildSelfTestReport(facts));

      if (clip) {
        try {
          facts.transcription = await voice.transcribe(clip, (input) =>
            transcribe({
              data: {
                ...input,
                hint: sttPromptFor(activeSttConfig(), "letter", EXPECTED),
                model: activeSttConfig().model,
                ...sttRequestFacts("letter", clip.signalPeakRms),
              },
            }),
          );
          // D4: what the Reading screen's scorer would decide for this answer.
          const t = facts.transcription;
          setLastTranscription(t);
          const item = getReadingItemById(`letter-${EXPECTED.toLowerCase()}`);
          if (item) {
            const evaluated = evaluateSpeech(
              item,
              t.transcript,
              heardSignalsFrom({ clip, capture: facts.capture, diagnostics: t.diagnostics, speechMs: clip.speechMs }),
              {
                acceptYouForU: activeSttConfig().acceptYouForU,
                acceptRepeats: activeSttConfig().acceptRepeats,
                experimentalAliases: t.diagnostics?.experimentalAliases === true,
                sameLetterRepeats: t.diagnostics?.sameLetterRepeats === true,
                accentAliases: t.diagnostics?.accentAliases === true,
              },
            );
            setLastScorer(scorerVerdict(evaluated, t.errorCategory));
          }
        } catch (error) {
          facts.transcribeThrown = error;
        }
      }
      setRows(buildSelfTestReport(facts));
    } finally {
      setRunning(false);
    }
  }, [voice, transcribe, presetId]);

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: 24, fontFamily: "system-ui" }}>
      <h1>Voice self-test</h1>
      <p>
        Press start, allow the microphone, then clearly say the letter <strong>“{EXPECTED}”</strong>{" "}
        when recording begins (about 4 seconds). Nothing is saved.
      </p>
      <p>
        <label>
          Microphone processing (diagnostics only):{" "}
          <select
            data-field="constraint-preset"
            value={presetId}
            disabled={running}
            onChange={(e) => setPresetId(e.target.value)}
          >
            {CONSTRAINT_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      </p>
      <button type="button" onClick={() => void run()} disabled={running}>
        {running ? (voice.recording ? "Listening… say “A”" : "Working…") : "Start self-test"}
      </button>
      <ol style={{ listStyle: "none", padding: 0, marginTop: 24 }}>
        {rows.map((r) => (
          <li
            key={r.id}
            data-stage={r.id}
            data-status={r.status}
            style={{ padding: "8px 0", borderBottom: "1px solid #ddd" }}
          >
            <strong>
              {r.status === "pass" ? "PASS" : r.status === "fail" ? "FAIL" : "—"} · {r.label}
            </strong>
            <div style={{ fontSize: 14, opacity: 0.8 }}>{r.reason}</div>
          </li>
        ))}
      </ol>
      <CaptureDetails capture={capture} clip={lastClip} transcription={lastTranscription} scorer={lastScorer} />
      <SweepPanel />
      <DatabaseCheck />
      <TelemetryStatusPanel />
    </main>
  );
}
