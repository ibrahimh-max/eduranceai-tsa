// Single source of truth for deriving a student's first name from their
// onboarding profile. Report sentences (report.tsx, pulse.tsx) address the
// student by first name only — extracted here so the two call sites can't
// drift back out of sync (pulse.tsx previously passed the full name
// straight through, producing "Priya Verify6 improved most in...").

export function firstNameOf(fullName: string | null | undefined, fallback = "Your child"): string {
  const trimmed = fullName?.trim();
  if (!trimmed) return fallback;
  return trimmed.split(" ")[0];
}
