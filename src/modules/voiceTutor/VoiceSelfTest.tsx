import { useCallback, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { transcribeReadingAttempt } from "@/lib/readingSpeech.functions";
import type { VoiceHealth } from "@/lib/voiceHealth";
import { useVoiceTutor } from "./useVoiceTutor";
import { buildSelfTestReport, type SelfTestFacts, type SelfTestRow } from "./selfTest";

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
export function VoiceSelfTest() {
  const voice = useVoiceTutor();
  const transcribe = useServerFn(transcribeReadingAttempt);
  const [running, setRunning] = useState(false);
  const [rows, setRows] = useState<SelfTestRow[]>(() => buildSelfTestReport(baseFacts()));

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

      const clip = await voice.record();
      facts.capture = voice.lastCapture();
      setRows(buildSelfTestReport(facts));

      if (clip) {
        try {
          facts.transcription = await voice.transcribe(clip, (input) =>
            transcribe({ data: input }),
          );
        } catch (error) {
          facts.transcribeThrown = error;
        }
      }
      setRows(buildSelfTestReport(facts));
    } finally {
      setRunning(false);
    }
  }, [voice, transcribe]);

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: 24, fontFamily: "system-ui" }}>
      <h1>Voice self-test</h1>
      <p>
        Press start, allow the microphone, then clearly say the letter <strong>“{EXPECTED}”</strong>{" "}
        when recording begins (about 4 seconds). Nothing is saved.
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
    </main>
  );
}
