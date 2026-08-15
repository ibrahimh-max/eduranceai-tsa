// Failed-attempt logging — mirrors modules/reading/transcriptLog.ts's
// pattern exactly (own minimal session-less Supabase client, console log
// first, best-effort remote insert on top, never throws), and is its own
// standalone table for the same reason that one is: nothing logged here
// is a safety rejection, so it has no business in moderation_log.
//
// Why this exists: MATCH_BAND_TOLERANCE (12), MATCH_CONTAINMENT_THRESHOLD
// (80) and MATCH_COVERAGE_THRESHOLD (70) in strokeMatching.ts are a
// starting guess, not measured data — nobody knows in advance whether 12
// units is generous enough for a 5-year-old's finger on a tablet versus a
// mouse. Every failed attempt gets logged with its actual computed scores
// so those thresholds can be tuned from real numbers instead of guessed
// again. Logged on BOTH failures (attempt 1 and attempt 2), not just the
// final one — the first attempt is data too, even though the UI gives the
// child a second try.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/integrations/supabase/client";

const TABLE = "writing_failed_attempt_log";

export interface WritingFailedAttemptEvent {
  itemId: string;
  containmentScore: number;
  coverageScore: number;
  /** 1 or 2 — which of the two tries this was. */
  attemptNumber: number;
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

export async function recordWritingFailedAttempt(event: WritingFailedAttemptEvent): Promise<void> {
  console.log("[writing-attempt-failed]", {
    ...event,
    timestamp: new Date().toISOString(),
  });

  try {
    const { error } = await getServerClient().from(TABLE).insert({
      item_id: event.itemId,
      containment_score: event.containmentScore,
      coverage_score: event.coverageScore,
      attempt_number: event.attemptNumber,
    });
    if (error && import.meta.env.DEV) {
      console.warn("[writing-attempt-log] remote save failed", error.message);
    }
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[writing-attempt-log] remote save error", err);
  }
}
