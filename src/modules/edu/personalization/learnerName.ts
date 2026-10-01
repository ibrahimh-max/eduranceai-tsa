// The learner's name as Edu may say it. The canonical source is the student
// profile (`student_profiles.name`, hydrated into the session store as
// `onboarding.profile.name`); this only turns that free-text field into
// something safe to put in a speech bubble, or null when it isn't.

const MAX_NAME_LENGTH = 20;

/** First name for the bubble: the first word of the profile name, stripped to
 *  letters/marks/apostrophes/hyphens, capitalised only when the child typed it
 *  all in lowercase. Returns null for anything that doesn't look like a name,
 *  so callers fall back to generic copy instead of greeting "Hi 123!". */
export function learnerFirstName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const word = raw.trim().split(/\s+/)[0] ?? "";
  const cleaned = word.replace(/[^\p{L}\p{M}'’-]/gu, "").replace(/^['’-]+|['’-]+$/g, "");
  if (!/\p{L}/u.test(cleaned) || cleaned.length > MAX_NAME_LENGTH) return null;
  if (cleaned !== cleaned.toLocaleLowerCase()) return cleaned;
  const [first = "", ...rest] = Array.from(cleaned);
  return first.toLocaleUpperCase() + rest.join("");
}
