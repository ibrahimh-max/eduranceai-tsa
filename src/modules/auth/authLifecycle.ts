import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { validatePassword, type PasswordCheck } from "@/lib/password";
import { sanitizeInternalRedirect } from "@/modules/onboarding/flow";

export const PENDING_VERIFICATION_EMAIL_KEY = "edurance.auth.pending_verification";
export const VERIFICATION_RESEND_AT_KEY = "edurance.auth.verification_resend_at";
export const RECOVERY_SESSION_KEY = "edurance.auth.recovery_session";
export const VERIFICATION_RESEND_COOLDOWN_MS = 60_000;

type AuthApi = Pick<SupabaseClient["auth"], "resetPasswordForEmail" | "resend" | "updateUser">;

function storage(): Storage | null {
  return typeof window === "undefined" ? null : window.sessionStorage;
}

export function isValidEmail(email: string): boolean {
  return /^\S+@\S+\.\S+$/.test(email.trim());
}

export function requiresEmailConfirmation(result: { hasSession: boolean }): boolean {
  return !result.hasSession;
}

export function isProviderVerified(user: { email_confirmed_at?: string | null } | null): boolean {
  return Boolean(user?.email_confirmed_at);
}

export function validatePasswordConfirmation(
  password: string,
  confirmation: string,
): PasswordCheck {
  const passwordCheck = validatePassword(password);
  if (!passwordCheck.ok) return passwordCheck;
  if (password !== confirmation) return { ok: false, message: "Passwords don't match." };
  return { ok: true, message: null };
}

export function appRedirectUrl(path: string, origin?: string): string {
  const safePath = sanitizeInternalRedirect(path) ?? "/";
  const base =
    origin ?? (typeof window !== "undefined" ? window.location.origin : "http://localhost");
  return new URL(safePath, base).toString();
}

export function rememberPendingVerificationEmail(email: string): void {
  const value = email.trim().toLowerCase();
  if (!isValidEmail(value)) return;
  storage()?.setItem(PENDING_VERIFICATION_EMAIL_KEY, value);
}

export function pendingVerificationEmail(): string | null {
  const email = storage()?.getItem(PENDING_VERIFICATION_EMAIL_KEY)?.trim() ?? "";
  return isValidEmail(email) ? email : null;
}

export function clearPendingVerificationEmail(): void {
  storage()?.removeItem(PENDING_VERIFICATION_EMAIL_KEY);
  storage()?.removeItem(VERIFICATION_RESEND_AT_KEY);
}

export function markRecoverySession(userId: string): void {
  if (userId) storage()?.setItem(RECOVERY_SESSION_KEY, userId);
}

export function isRecoverySession(userId: string | undefined): boolean {
  return Boolean(userId && storage()?.getItem(RECOVERY_SESSION_KEY) === userId);
}

export function clearRecoverySession(): void {
  storage()?.removeItem(RECOVERY_SESSION_KEY);
}

export function secondsUntilVerificationResend(now = Date.now()): number {
  const sentAt = Number(storage()?.getItem(VERIFICATION_RESEND_AT_KEY) ?? 0);
  if (!Number.isFinite(sentAt) || sentAt <= 0) return 0;
  return Math.max(0, Math.ceil((sentAt + VERIFICATION_RESEND_COOLDOWN_MS - now) / 1000));
}

export function markVerificationResent(now = Date.now()): void {
  storage()?.setItem(VERIFICATION_RESEND_AT_KEY, String(now));
}

export function hasAuthCallbackError(location: Pick<Location, "search" | "hash">): boolean {
  const query = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  return Boolean(
    query.get("error") || query.get("error_code") || hash.get("error") || hash.get("error_code"),
  );
}

export async function requestPasswordRecovery(
  email: string,
  auth: AuthApi = supabase.auth,
): Promise<void> {
  const { error } = await auth.resetPasswordForEmail(email.trim(), {
    redirectTo: appRedirectUrl("/reset-password"),
  });
  if (error) throw error;
}

export async function resendVerificationEmail(
  email: string,
  auth: AuthApi = supabase.auth,
): Promise<void> {
  const { error } = await auth.resend({
    type: "signup",
    email: email.trim(),
    options: {
      emailRedirectTo: appRedirectUrl("/verify-email?redirect=/signup?step=preparing"),
    },
  });
  if (error) throw error;
}

export async function updateRecoveryPassword(
  password: string,
  auth: AuthApi = supabase.auth,
): Promise<void> {
  const { error } = await auth.updateUser({ password });
  if (error) throw error;
}
