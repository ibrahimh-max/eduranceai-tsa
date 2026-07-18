// Client-side route protection.
//
// Renders children only when there's an authenticated Supabase session.
// While the session is being resolved, shows a minimal loader. If there's
// no session (including after SIGNED_OUT / token expiry), it redirects to
// /login preserving the intended destination via the `redirect` search param.
//
// SSR-safe: on the server it renders the loader shell (no window/session
// access). The real check runs after mount in the browser.

import { useEffect, useState, type ReactNode } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type Status = "checking" | "authed" | "anon";

export function AuthGuard({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("checking");
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    let mounted = true;

    const redirectToLogin = () => {
      const search =
        pathname && pathname !== "/login" ? { redirect: pathname } : undefined;
      navigate({ to: "/login", search, replace: true }).catch(() => {
        if (typeof window !== "undefined") window.location.replace("/login");
      });
    };

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      if (data.session?.user) {
        setStatus("authed");
      } else {
        setStatus("anon");
        redirectToLogin();
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, sess) => {
      if (!mounted) return;
      if (event === "SIGNED_OUT" || !sess?.user) {
        setStatus("anon");
        redirectToLogin();
      } else if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        setStatus("authed");
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (status !== "authed") {
    return (
      <div
        className="grid min-h-[40vh] place-items-center"
        role="status"
        aria-live="polite"
        aria-label="Checking your session"
      >
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return <>{children}</>;
}
