// Single, reusable Supabase client for the whole app.
// Publishable/anon key is safe in browser code.
// Session persists in sessionStorage → ends when the tab/window closes.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Publishable (anon) credentials — safe to ship in browser code.
// Env vars take precedence when provided; otherwise fall back to the project's public config.
// Exported so server-only callers (e.g. moderationLog.ts, run from within a
// createServerFn handler) can build their own minimal client rather than
// reusing this browser-oriented singleton and its session storage config.
export const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) ??
  "https://puxscqufuccztrwmibsk.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ??
  "sb_publishable_ENAcahp03eKKUwTWDcrXZA_W1NrO8R7";


// SSR-safe storage: use sessionStorage in the browser (session ends on tab close),
// no-op on the server.
const browserSessionStorage =
  typeof window !== "undefined"
    ? window.sessionStorage
    : (undefined as unknown as Storage);

export const supabase: SupabaseClient = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      storage: browserSessionStorage,
      storageKey: "edurance.auth",
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
);
