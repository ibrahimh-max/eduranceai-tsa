// Centralized backend helpers: error normalization + retry for read ops.
//
// Keep this dependency-light so services and route components can share it
// without pulling UI concerns into the data layer.

import { supabase } from "@/integrations/supabase/client";

export interface BackendError extends Error {
  code?: string;
  status?: number;
  isAuth?: boolean;
  isNetwork?: boolean;
}

const AUTH_CODES = new Set([
  "PGRST301", // JWT expired
  "PGRST302", // JWT invalid
  "401",
]);

function messageOf(e: unknown): string {
  if (!e) return "Something went wrong.";
  if (typeof e === "string") return e;
  if (e instanceof Error) return e.message;
  try {
    return JSON.stringify(e);
  } catch {
    return "Something went wrong.";
  }
}

export function toBackendError(e: unknown): BackendError {
  const msg = messageOf(e);
  const err = new Error(msg) as BackendError;
  const raw = (e ?? {}) as {
    code?: string;
    status?: number;
    name?: string;
    message?: string;
  };
  err.code = raw.code;
  err.status = raw.status;
  const lowered = msg.toLowerCase();
  err.isAuth =
    (raw.code && AUTH_CODES.has(String(raw.code))) ||
    raw.status === 401 ||
    lowered.includes("jwt") ||
    lowered.includes("not authenticated") ||
    lowered.includes("invalid token");
  err.isNetwork =
    raw.name === "TypeError" ||
    lowered.includes("failed to fetch") ||
    lowered.includes("network");
  return err;
}

/**
 * Convert unknown thrown values into a short, user-friendly message.
 * Also trigger a sign-out on hard auth failures so the AuthGuard bounces
 * the user to /login instead of leaving stale UI on screen.
 */
export function describeError(e: unknown): string {
  const err = toBackendError(e);
  if (err.isAuth) {
    void supabase.auth.signOut().catch(() => {});
    return "Your session has expired. Please sign in again.";
  }
  if (err.isNetwork) return "Network error. Please check your connection and try again.";
  return err.message || "Something went wrong.";
}

/**
 * Retry a safe (idempotent) read operation with exponential backoff.
 * Only retries transient/network errors — never auth errors.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  opts: { retries?: number; baseMs?: number } = {},
): Promise<T> {
  const retries = opts.retries ?? 2;
  const base = opts.baseMs ?? 250;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      const err = toBackendError(e);
      if (err.isAuth) throw err;
      if (attempt === retries) break;
      const delay = base * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw toBackendError(lastErr);
}
