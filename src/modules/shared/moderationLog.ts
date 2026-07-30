// Moderation event logging — called wherever `moderateTextDetailed`/
// `moderateText` rejects something: the AI teaching server functions
// (`lesson.functions.ts`, `doubt.functions.ts`) on either the input or
// output side, and client-side callers like `report.tsx` whenever a
// templated sentence fails moderation and a generic fallback is substituted
// (a silent fallback that looks like working output is exactly the failure
// mode that let the hallucinated-concept bug go unnoticed — every fallback
// now leaves a trace here).
//
// Deliberately does NOT reuse the browser-oriented `supabase` singleton from
// `integrations/supabase/client.ts` (that client is configured with a
// sessionStorage-backed auth session, which doesn't exist in a server
// context) — this builds its own minimal, session-less client instead, so
// it works identically whether called from a server function or a route.
//
// Always logs to the server console first (works in every environment, no
// auth or schema required) — the Supabase write is a best-effort addition
// on top, same "never throws" convention as attemptService.ts.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/integrations/supabase/client";
import type { ModerationReason } from "./moderation";

const TABLE = "moderation_log";

export type ModerationSource = "lesson" | "doubt_output" | "doubt_input" | "report_sentence";
export type ModerationPriority = "normal" | "high";

export interface ModerationEvent {
  source: ModerationSource;
  reason: ModerationReason;
  priority: ModerationPriority;
  conceptId?: string | null;
  /** The student's typed question — only present for doubt.functions.ts. */
  studentInput?: string | null;
  /** The raw (rejected) model output — null for input-side blocks, since
   *  those never reach the model. */
  rawOutput?: string | null;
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

export async function recordModerationEvent(event: ModerationEvent): Promise<void> {
  // Structured console log — always works, picked up by server/edge log
  // aggregation regardless of whether Supabase is reachable or migrated.
  console.error("[moderation]", {
    ...event,
    timestamp: new Date().toISOString(),
  });

  try {
    const { error } = await getServerClient().from(TABLE).insert({
      source: event.source,
      reason: event.reason,
      priority: event.priority,
      concept_id: event.conceptId ?? null,
      student_input: event.studentInput ?? null,
      raw_output: event.rawOutput ?? null,
    });
    if (error && import.meta.env.DEV) {
      console.warn("[moderation-log] remote save failed", error.message);
    }
  } catch (err) {
    if (import.meta.env.DEV) console.warn("[moderation-log] remote save error", err);
  }
}
