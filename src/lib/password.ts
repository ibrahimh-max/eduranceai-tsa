// Strong password validation for pilot production.
// Rules: min 8 chars, uppercase, lowercase, number, special char.

export interface PasswordCheck {
  ok: boolean;
  message: string | null;
}

export function validatePassword(password: string): PasswordCheck {
  if (password.length < 8) {
    return { ok: false, message: "Password must be at least 8 characters." };
  }
  if (!/[A-Z]/.test(password)) {
    return { ok: false, message: "Add at least one uppercase letter (A-Z)." };
  }
  if (!/[a-z]/.test(password)) {
    return { ok: false, message: "Add at least one lowercase letter (a-z)." };
  }
  if (!/[0-9]/.test(password)) {
    return { ok: false, message: "Add at least one number (0-9)." };
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return {
      ok: false,
      message: "Add at least one special character (e.g. ! @ # $ %).",
    };
  }
  return { ok: true, message: null };
}

/**
 * Convert Supabase/auth error messages into friendly, non-technical copy.
 */
export function friendlyAuthError(raw: unknown): string {
  const msg = raw instanceof Error ? raw.message : String(raw ?? "");
  const m = msg.toLowerCase();
  if (m.includes("invalid login") || m.includes("invalid credentials")) {
    return "That email and password don't match. Please try again.";
  }
  if (m.includes("email not confirmed")) {
    return "Please confirm your email, or try signing up again.";
  }
  if (m.includes("user already registered") || m.includes("already registered")) {
    return "An account with this email already exists. Try logging in instead.";
  }
  if (m.includes("password") && m.includes("short")) {
    return "Your password is too short. Please choose a stronger one.";
  }
  if (m.includes("rate limit") || m.includes("too many")) {
    return "Too many attempts. Please wait a moment and try again.";
  }
  if (m.includes("network") || m.includes("failed to fetch")) {
    return "Network issue. Please check your connection and try again.";
  }
  if (m.includes("not authenticated")) {
    return "Your session expired. Please sign in again.";
  }
  return "Something went wrong. Please try again.";
}
