// The /diagnostics/voice "Database check": which Supabase project the app is
// talking to, and whether one real telemetry write succeeds. Needs no
// microphone. Pure helpers plus a thin runner; the write itself is the same
// `insertVoiceAttemptRow` that real attempts use.
//
// Shows only the project id (the host's first label). The key is never read
// here, never shown, and never part of any string this module builds.

import { insertVoiceAttemptRow, type VoiceWriteResult } from "@/modules/reading/transcriptLog";
import { buildVoiceAttemptTelemetry, type VoiceAttemptTelemetry } from "./voiceTelemetry";

/** `https://abcd1234.supabase.co` -> `abcd1234`. For a custom domain there is
 *  no project id in the URL, so the host itself is returned. Null if the URL
 *  does not parse. */
export function supabaseProjectRef(url: string): string | null {
  try {
    const host = new URL(url).hostname;
    if (!host) return null;
    const match = /^([a-z0-9-]+)\.supabase\.(co|in|net)$/i.exec(host);
    return match ? match[1] : host;
  } catch {
    return null;
  }
}

/** The probe row. Marked `test: true`; no learner, item, transcript or device data. */
export function buildDatabaseCheckTelemetry(now: Date = new Date()): VoiceAttemptTelemetry {
  const base = buildVoiceAttemptTelemetry({
    itemId: "diagnostics-database-check",
    expectedAnswer: "",
    capture: null,
    now,
  });
  return {
    ...base,
    test: true,
    failureDetail: "database_check",
    userAgent: null,
  };
}

/** Plain text for the screen. */
export function describeWriteResult(result: VoiceWriteResult): string {
  const status = result.status === null ? "no response" : String(result.status);
  if (result.ok) return `PASS - HTTP status ${status}`;
  return `FAIL - HTTP status ${status}, error code ${result.code ?? "none"}, message: ${
    result.message ?? "none"
  }`;
}

export async function runDatabaseCheck(
  write: (telemetry: VoiceAttemptTelemetry) => Promise<VoiceWriteResult> = insertVoiceAttemptRow,
): Promise<{ result: VoiceWriteResult; text: string }> {
  const result = await write(buildDatabaseCheckTelemetry());
  return { result, text: describeWriteResult(result) };
}
