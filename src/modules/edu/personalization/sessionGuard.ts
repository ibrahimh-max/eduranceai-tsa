// Once-per-browser-session memory of which personal moments Edu has already
// had. sessionStorage, so a refresh, a route change (Reading → Writing) or a
// React remount can't replay "Welcome back" — and a new tab session, i.e. the
// learner genuinely coming back later, starts clean. Nothing is written to the
// database. The `edurance.` prefix means the auth module's user-switch purge
// clears it too. If storage is unavailable the in-memory copy still holds for
// the life of the page.

export type PersonalMoment = "greeting" | "milestone";

const KEY = "edurance.edu.personal-moments.v1";
let memory = new Set<PersonalMoment>();

function load(): Set<PersonalMoment> {
  const seen = new Set<PersonalMoment>(memory);
  try {
    const raw = window.sessionStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      for (const m of parsed) if (m === "greeting" || m === "milestone") seen.add(m);
    }
  } catch {
    // storage unavailable or corrupt: memory alone decides
  }
  return seen;
}

export const personalMoments = {
  has: (moment: PersonalMoment): boolean => load().has(moment),

  /** Records the moment; returns false if it had already happened. */
  claim(moment: PersonalMoment): boolean {
    const seen = load();
    if (seen.has(moment)) return false;
    seen.add(moment);
    memory = seen;
    try {
      window.sessionStorage.setItem(KEY, JSON.stringify([...seen]));
    } catch {
      // ignore quota / private-mode failures
    }
    return true;
  },

  /** Test seam. */
  reset() {
    memory = new Set();
    try {
      window.sessionStorage.removeItem(KEY);
    } catch {
      // ignore
    }
  },
};
