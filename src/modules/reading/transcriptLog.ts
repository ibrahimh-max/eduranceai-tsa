// Unmatched-transcript logging — mirrors modules/shared/moderationLog.ts's
// pattern exactly (own minimal session-less Supabase client, console log
// first, best-effort remote insert on top, never throws) but is a
// deliberately SEPARATE table from moderation_log: nothing logged here is
// a safety rejection, so it has no business in the same table as
// profanity/self-harm flags with their `high` priority queue.
//
// Why this exists: modules/reading/data/*.ts's `acceptedTranscripts` lists
// are a starting guess, not measured data — nobody knows in advance every
// way Groq will transcribe a 5-year-old saying "cat". Every transcript
// that fails to match (after the fuzzy check in matching.ts) gets logged
// here with the item it was attempted against, so real variants can be
// added to the registry later from actual data instead of invented ahead
// of time. Logged on EVERY non-match, not just the final one — the first
// attempt is data too, even though the UI lets the child try again.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/integrations/supabase/client";
import {
  buildVoiceAttemptTelemetry,
  type BuildTelemetryInput,
  type VoiceAttemptTelemetry,
} from "@/modules/voiceTutor/voiceTelemetry";

const TABLE = "reading_unmatched_transcript_log";

export interface UnmatchedTranscriptEvent {
  itemId: string;
  /** The raw transcript Groq returned, exactly as received (already
   *  known non-null and non-empty by the time this is called — a null/
   *  empty transcript is a "call failed" case, not a mismatch worth
   *  logging as a mis-transcription). */
  transcript: string;
}

let serverClient: SupabaseClient | null = null;
function getServerClient(): SupabaseClient {
  if (!serverClient) {
    serverClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return serverClient;
}

export async function recordUnmatchedTranscript(event: UnmatchedTranscriptEvent): Promise<void> {
  // Always works, no auth or schema required — the console log is never
  // lost even before the migration below has been applied.
  console.log("[reading-transcript-unmatched]", {
    ...event,
    timestamp: new Date().toISOString(),
  });

  try {
    const { error } = await getServerClient().from(TABLE).insert({
      item_id: event.itemId,
      transcript: event.transcript,
    });
    if (error && import.meta.env.DEV) {
      console.warn("[reading-transcript-log] remote save failed", error.message);
    }
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[reading-transcript-log] remote save error", err);
  }
}

// Per-attempt voice telemetry rides on the same table and the same session-less
// client. It needs columns the table does not have yet — see
// docs/VOICE_TELEMETRY_MIGRATION.md. Until that migration is applied the
// insert is rejected; the first rejection switches the remote write off for the
// rest of the page's life, so a missing migration costs one failed request,
// not one per attempt. The console line is always emitted.
let voiceTelemetryRemoteDisabled = false;

/** What the database said to one telemetry insert. Plain facts, no secrets. */
export interface VoiceWriteResult {
  ok: boolean;
  /** HTTP status of the PostgREST response, or null if none was received. */
  status: number | null;
  code: string | null;
  message: string | null;
}

/** The one place a telemetry row is written: same client, same table, same
 *  row shape for real attempts and for the diagnostics database check. Never
 *  throws. */
export async function insertVoiceAttemptRow(
  telemetry: VoiceAttemptTelemetry,
): Promise<VoiceWriteResult> {
  try {
    const { error, status } = await getServerClient().from(TABLE).insert({
      item_id: telemetry.itemId,
      transcript: telemetry.rawTranscript,
      event_type: "voice_attempt",
      telemetry,
    });
    if (error) {
      return {
        ok: false,
        status: typeof status === "number" ? status : null,
        code: error.code || null,
        message: error.message || null,
      };
    }
    return {
      ok: true,
      status: typeof status === "number" ? status : null,
      code: null,
      message: null,
    };
  } catch (err) {
    return {
      ok: false,
      status: null,
      code: err instanceof Error ? err.name : "unknown",
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function recordVoiceAttempt(telemetry: VoiceAttemptTelemetry): Promise<void> {
  console.log("[voice-attempt]", JSON.stringify(telemetry));
  if (voiceTelemetryRemoteDisabled) return;
  const result = await insertVoiceAttemptRow(telemetry);
  if (!result.ok) {
    voiceTelemetryRemoteDisabled = true;
    if (import.meta.env.DEV) {
      console.warn("[voice-attempt] remote save disabled:", result.message);
    }
  }
}

/** Build + ship one attempt's telemetry. Never throws and never awaits: a
 *  telemetry fault must not touch the lesson. */
export function reportVoiceAttempt(input: BuildTelemetryInput): void {
  try {
    void recordVoiceAttempt(buildVoiceAttemptTelemetry(input));
  } catch {
    /* telemetry is best-effort */
  }
}
