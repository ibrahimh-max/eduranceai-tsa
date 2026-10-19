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
import { telemetryStatus, type AttemptSummary } from "@/modules/voiceTutor/telemetryStatus";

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

  telemetryStatus.legacyTried();
  try {
    const { error, status } = await getServerClient().from(TABLE).insert({
      item_id: event.itemId,
      transcript: event.transcript,
    });
    if (error) {
      telemetryStatus.legacyResult(false, {
        status: typeof status === "number" ? status : null,
        code: error.code || null,
        message: error.message || null,
      });
      if (import.meta.env.DEV) {
        console.warn("[reading-transcript-log] remote save failed", error.message);
      }
    } else {
      telemetryStatus.legacyResult(true);
    }
  } catch (err) {
    telemetryStatus.legacyResult(false, {
      status: null,
      code: err instanceof Error ? err.name : "unknown",
      message: err instanceof Error ? err.message : String(err),
    });
    if (import.meta.env.DEV) console.warn("[reading-transcript-log] remote save error", err);
  }
}

// Per-attempt voice telemetry rides on the same table and the same session-less
// client. It needs columns the table may not have yet -- see
// docs/VOICE_TELEMETRY_MIGRATION.md and
// supabase/migrations/202610180001_voice_attempt_telemetry.sql.
//
// A rejected write used to switch remote telemetry off for the rest of the page
// view. That was silent, applied to real attempts only (the diagnostics check
// bypasses it), and never recovered: one early rejection, such as an attempt
// made before the migration was applied, meant every later real attempt wrote
// nothing until the page was reloaded. Now a rejection only pauses writes for
// a short cool-down, then the next attempt tries again, and every skip is
// counted with its reason (see voiceTutor/telemetryStatus). The console line is
// always emitted.
export const REMOTE_COOLDOWN_MS = 30_000;
let remoteRetryAt = 0;

/** Test hook: forget the cool-down and the session counters. */
export function resetVoiceTelemetryForTests(): void {
  remoteRetryAt = 0;
  telemetryStatus.reset();
}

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
  const summary: AttemptSummary = {
    itemId: telemetry.itemId,
    outcome: telemetry.outcome,
    failureClass: telemetry.failureClass,
    expected: telemetry.expectedAnswer,
    heard: telemetry.rawTranscript,
    noSpeechProb: telemetry.noSpeechProb,
    avgLogprob: telemetry.avgLogprob,
    peakRms: telemetry.peakRms,
    durationMs: telemetry.durationMs,
    endReason: telemetry.endReason,
    mimeSent: telemetry.mimeSent,
    sentDurationMs: telemetry.sentDurationMs,
    gain: telemetry.gain,
  };
  const now = Date.now();
  if (now < remoteRetryAt) {
    telemetryStatus.skipped("cooldown_after_rejected_write", summary);
    return;
  }
  telemetryStatus.tried();
  const result = await insertVoiceAttemptRow(telemetry);
  if (result.ok) {
    remoteRetryAt = 0;
    telemetryStatus.succeeded(summary, result.status);
    return;
  }
  remoteRetryAt = Date.now() + REMOTE_COOLDOWN_MS;
  telemetryStatus.failed(summary, result);
  if (import.meta.env.DEV) {
    console.warn("[voice-attempt] remote save rejected:", result.message);
  }
}

/** Build + ship one attempt's telemetry. Never throws and never awaits: a
 *  telemetry fault must not touch the lesson. */
export function reportVoiceAttempt(input: BuildTelemetryInput): void {
  telemetryStatus.reported();
  try {
    void recordVoiceAttempt(buildVoiceAttemptTelemetry(input));
  } catch (err) {
    // Best-effort, but never silent: the diagnostics page shows this.
    telemetryStatus.skipped(`could_not_build_record:${err instanceof Error ? err.name : "error"}`, {
      itemId: input.itemId,
      outcome: "unknown",
      failureClass: null,
    });
  }
}
