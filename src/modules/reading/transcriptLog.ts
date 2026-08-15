// Unmatched-transcript logging — mirrors modules/shared/moderationLog.ts's
// pattern exactly (own minimal session-less Supabase client, console log
// first, best-effort remote insert on top, never throws) but is a
// deliberately SEPARATE table from moderation_log: nothing logged here is
// a safety rejection, so it has no business in the same table as
// profanity/self-harm flags with their `high` priority queue.
//
// Why this exists: modules/reading/data/*.ts's `acceptedTranscripts` lists
// are a starting guess, not measured data — nobody knows in advance every
// way Sarvam will transcribe a 5-year-old saying "cat". Every transcript
// that fails to match (after the fuzzy check in matching.ts) gets logged
// here with the item it was attempted against, so real variants can be
// added to the registry later from actual data instead of invented ahead
// of time. Logged on EVERY non-match, not just the final one — the first
// attempt is data too, even though the UI lets the child try again.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/integrations/supabase/client";

const TABLE = "reading_unmatched_transcript_log";

export interface UnmatchedTranscriptEvent {
  itemId: string;
  /** The raw transcript Sarvam returned, exactly as received (already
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
