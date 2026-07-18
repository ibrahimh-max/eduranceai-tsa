// Single, reusable Supabase client for the whole app.
// Publishable/anon key is safe in browser code.
// Session persists in sessionStorage → ends when the tab/window closes.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_PUBLISHABLE_KEY = import.meta.env
  .VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
  throw new Error(
    "Missing Supabase configuration. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.",
  );
}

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
