// Admin allowlist — gates internal-only routes (e.g. /teaching) that
// aren't ready for real users yet. Hardcoded rather than a DB-backed role
// system: this is a single-admin, ship-tomorrow gate, not a permissions
// model. Add an email here (or wire an env var) if the allowlist needs to
// grow later.

const ADMIN_EMAILS = new Set(["955ibrahimhassan@gmail.com"]);

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.has(email.trim().toLowerCase());
}
