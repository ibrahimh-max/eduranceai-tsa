// Client-side admin gate — same shape as AuthGuard, same reason: this
// app's auth session lives in sessionStorage (browser-only), so a route's
// `beforeLoad` has no way to check it during SSR (a direct hit or a hard
// refresh on `/teaching` renders server-side with no window at all). The
// route's `beforeLoad` still blocks same-app client-side navigations
// before anything renders; this component is what closes the SSR gap —
// it renders a loader shell first, then redirects once the real,
// post-mount session check comes back non-admin.

import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { isAdminEmail } from "./adminAccess";

type Status = "checking" | "allowed" | "denied";

export function AdminGuard({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("checking");
  const navigate = useNavigate();

  useEffect(() => {
    let mounted = true;

    const redirectAway = () => {
      navigate({ to: "/dashboard", replace: true }).catch(() => {
        if (typeof window !== "undefined") window.location.replace("/dashboard");
      });
    };

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      if (isAdminEmail(data.session?.user?.email)) {
        setStatus("allowed");
      } else {
        setStatus("denied");
        redirectAway();
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      if (isAdminEmail(session?.user?.email)) {
        setStatus("allowed");
      } else {
        setStatus("denied");
        redirectAway();
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (status !== "allowed") {
    return (
      <div
        className="grid min-h-[40vh] place-items-center"
        role="status"
        aria-live="polite"
        aria-label="Checking access"
      >
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return <>{children}</>;
}
