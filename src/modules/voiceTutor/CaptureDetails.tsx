// /diagnostics/voice: everything known about the last self-test attempt's
// capture, so it can be compared with the same speech in Deepgram's
// playground. Diagnostics only: the clips stay in this browser's memory and
// are saved only when you press a download button.

import { useEffect, useState } from "react";
import {
  analyseClip,
  clipFileName,
  describeConstraints,
  describeHeader,
  describeStats,
  describeTrackSettings,
  describeTrim,
  downloadBlob,
  type ClipAnalysis,
} from "./captureDebug";
import { decodeToMono16k } from "./clipProcessing";
import type { RecordedClip, VoiceCaptureDiagnostics } from "./useMicRecorder";
import type { VoiceTranscription } from "./useVoiceTutor";
import type { ScorerVerdict } from "./voiceTelemetry";

const yesNo = (v: boolean | null | undefined) => (v === null || v === undefined ? "?" : v ? "on" : "off");

/** The rows shown for one capture (exported for tests). */
export function captureDetailRows(c: VoiceCaptureDiagnostics): [string, string][] {
  const s = c.trackSettings;
  return [
    ["Constraints requested", JSON.stringify(c.constraintsRequested ?? describeConstraints(undefined))],
    ["Requested by", c.constraintsSource ?? "?"],
    ["Applied by the browser", describeTrackSettings(s)],
    ["  echo cancellation", yesNo(s?.echoCancellation)],
    ["  noise suppression", yesNo(s?.noiseSuppression)],
    ["  auto gain control", yesNo(s?.autoGainControl)],
    ["  sample rate", s?.sampleRate ? `${s.sampleRate} Hz` : "?"],
    ["  channels", s?.channelCount ? String(s.channelCount) : "?"],
    ["MediaRecorder.mimeType", c.recorderMimeType ?? "?"],
    ["MIME requested", c.mimeRequested ?? "browser default"],
    ["Recording", c.recordingMode ? `${c.recordingMode} (${c.chunkCount ?? "?"} chunk${c.chunkCount === 1 ? "" : "s"})` : "?"],
    ["Recorded bytes / duration", `${c.bytes} bytes, ${c.durationMs} ms`],
    ["MIME sent to the server", c.mimeSent ?? "?"],
    ["Device class", c.deviceClass ?? "?"],
  ];
}

/** D3 rows for the clip that was sent (exported for tests). */
export function clipAnalysisRows(a: ClipAnalysis, original: ClipAnalysis | null): [string, string][] {
  const rows: [string, string][] = [
    ["Sent clip: type, size", `${a.mimeType}, ${a.bytes} bytes`],
    ["Sent clip: header check", describeHeader(a.header)],
    ["Sent clip: duration, peak, RMS", `${describeStats(a.stats)}${a.statsSource ? ` (${a.statsSource})` : ""}`],
    ["VAD / trim", describeTrim(a.trim)],
  ];
  if (original) {
    rows.push(
      ["Original recording: type, size", `${original.mimeType}, ${original.bytes} bytes`],
      ["Original recording: header check", describeHeader(original.header)],
      ["Original recording: duration, peak, RMS", `${describeStats(original.stats)}${original.statsSource ? ` (${original.statsSource})` : ""}`],
    );
  }
  return rows;
}

/** D4 rows: what the provider was asked, what it said, what we decided
 *  (exported for tests). */
export function providerRows(t: VoiceTranscription | null, scorer: ScorerVerdict | null): [string, string][] {
  const d = t?.diagnostics;
  return [
    ["Provider / model", d?.provider ? `${d.provider} ${d.model ?? ""}${d.fallbackUsed ? ` (fallback after ${d.fallbackFrom})` : ""}` : "?"],
    ["Query sent (no key)", d?.providerQuery ?? "?"],
    ["Content-Type sent", d?.contentTypeSent ?? "?"],
    ["HTTP status, latency", d ? `${d.providerStatus ?? "no response"}, ${d.providerLatencyMs ?? "?"} ms` : "?"],
    ["Provider's own text (before scoring)", d?.providerTranscript === undefined || d?.providerTranscript === null ? "(none)" : JSON.stringify(d.providerTranscript)],
    ["Provider confidence", d?.confidence === undefined || d?.confidence === null ? "n/a" : String(d.confidence)],
    ["Server result", t ? (t.errorCategory ?? "transcript") : "?"],
    ["Scorer decision", scorer ? scorer.decision : "?"],
    ["Scorer reason", scorer?.reason ?? "-"],
  ];
}

function Table({ rows, field }: { rows: [string, string][]; field: string }) {
  return (
    <table data-field={field} style={{ fontSize: 13, borderCollapse: "collapse" }}>
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k}>
            <th style={{ textAlign: "left", padding: "2px 8px", whiteSpace: "pre", verticalAlign: "top" }}>{k}</th>
            <td style={{ padding: "2px 8px" }}>{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function CaptureDetails({
  capture,
  clip,
  transcription,
  scorer,
}: {
  capture: VoiceCaptureDiagnostics | null;
  clip?: RecordedClip | null;
  transcription?: VoiceTranscription | null;
  scorer?: ScorerVerdict | null;
}) {
  const [analysis, setAnalysis] = useState<{ sent: ClipAnalysis; original: ClipAnalysis | null } | null>(null);
  useEffect(() => {
    let live = true;
    setAnalysis(null);
    if (!clip) return;
    void (async () => {
      const sent = await analyseClip(clip.blob, clip.mimeType, clip.processing ?? null, decodeToMono16k);
      const original = clip.originalBlob
        ? await analyseClip(clip.originalBlob, clip.originalBlob.type || capture?.mimeActual || "", null, decodeToMono16k)
        : null;
      if (live) setAnalysis({ sent, original });
    })();
    return () => {
      live = false;
    };
  }, [clip, capture]);

  const stamp = capture?.startedAt?.replace(/[:.]/g, "-") ?? "clip";
  return (
    <section data-section="capture-details" style={{ marginTop: 32 }}>
      <h2>Capture details (last self-test attempt)</h2>
      {!capture ? (
        <p data-field="capture-empty">Run the self-test to see what the microphone and recorder did.</p>
      ) : (
        <Table rows={captureDetailRows(capture)} field="capture-table" />
      )}
      {clip && (
        <>
          <p>
            <button
              type="button"
              data-field="download-sent"
              onClick={() => downloadBlob(clip.blob, clipFileName(clip.mimeType, `sent-${stamp}`))}
            >
              Download exact clip sent
            </button>{" "}
            {clip.originalBlob && (
              <button
                type="button"
                data-field="download-original"
                onClick={() =>
                  downloadBlob(clip.originalBlob!, clipFileName(clip.originalBlob!.type || capture?.mimeActual || "", `original-${stamp}`))
                }
              >
                Download original recording
              </button>
            )}
          </p>
          <p style={{ fontSize: 13 }}>
            Both stay in this browser's memory only. Upload either file to Deepgram's playground to
            compare: the sent clip is what the app transcribed; the original is what the microphone
            produced before trimming, gain and conversion.
          </p>
          {analysis ? (
            <Table rows={clipAnalysisRows(analysis.sent, analysis.original)} field="clip-table" />
          ) : (
            <p>Analysing the clip...</p>
          )}
        </>
      )}
      {transcription && (
        <>
          <h3>Provider and scorer</h3>
          <p style={{ fontSize: 13 }}>
            "Provider's own text" is what the provider returned; "Scorer decision" is what the app made
            of it. Different words there mean the provider heard it wrong; the right words with
            "not_heard" or "wrong" mean our rules rejected it.
          </p>
          <Table rows={providerRows(transcription, scorer ?? null)} field="provider-table" />
        </>
      )}
    </section>
  );
}
