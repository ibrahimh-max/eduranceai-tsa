// /diagnostics/voice: everything known about the last self-test attempt's
// capture, so it can be compared with the same speech in Deepgram's
// playground. Diagnostics only; nothing here is stored or sent anywhere.

import { describeConstraints, describeTrackSettings } from "./captureDebug";
import type { VoiceCaptureDiagnostics } from "./useMicRecorder";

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
  ];
}

export function CaptureDetails({ capture }: { capture: VoiceCaptureDiagnostics | null }) {
  return (
    <section data-section="capture-details" style={{ marginTop: 32 }}>
      <h2>Capture details (last self-test attempt)</h2>
      {!capture ? (
        <p data-field="capture-empty">Run the self-test to see what the microphone and recorder did.</p>
      ) : (
        <table data-field="capture-table" style={{ fontSize: 13, borderCollapse: "collapse" }}>
          <tbody>
            {captureDetailRows(capture).map(([k, v]) => (
              <tr key={k}>
                <th style={{ textAlign: "left", padding: "2px 8px", whiteSpace: "pre" }}>{k}</th>
                <td style={{ padding: "2px 8px" }}>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
