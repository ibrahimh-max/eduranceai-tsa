// Redirects an already-authenticated user away from public auth screens
// (Welcome / Login / Signup / Verify Email) and, optionally, away from the
// onboarding flow once their profile is complete.
//
// This is what prevents the browser Back button (or a direct URL) from
// landing a signed-in user back on an authentication page.

import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useSession } from "@/modules/auth/session";

interface Options {
  /**
   * When true, an authenticated user with incomplete onboarding is allowed
   * to stay on the current page (used by /onboarding/* screens). Otherwise
   * any authenticated user is bounced away.
   */
  allowIncompleteOnboarding?: boolean;
}

export function useRedirectIfAuthed(opts: Options = {}) {
  const navigate = useNavigate();
  const s = useSession();

  useEffect(() => {
    if (!s.user) return;
    // Wait for profile hydration so we know onboarding status.
    if (s.hydrating) return;

    if (s.onboardingComplete) {
      navigate({ to: "/dashboard", replace: true });
      return;
    }
    if (!opts.allowIncompleteOnboarding) {
      navigate({ to: "/onboarding/board", replace: true });
    }
  }, [
    navigate,
    s.user,
    s.hydrating,
    s.onboardingComplete,
    opts.allowIncompleteOnboarding,
  ]);
}
