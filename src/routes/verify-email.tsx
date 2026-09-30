import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { MailCheck } from "lucide-react";
import {
  BrandAuthShell,
  BrandButton,
  BrandHeading,
  BrandSecondaryButton,
} from "@/components/brand/BrandPrimitives";
import { supabase } from "@/integrations/supabase/client";
import {
  clearPendingVerificationEmail,
  hasAuthCallbackError,
  isProviderVerified,
  markVerificationResent,
  pendingVerificationEmail,
  resendVerificationEmail,
  secondsUntilVerificationResend,
} from "@/modules/auth/authLifecycle";
import { useSession } from "@/modules/auth/session";
import { onboardingDraft } from "@/modules/onboarding/draft";
import { sanitizeInternalRedirect } from "@/modules/onboarding/flow";

type VerifySearch = { redirect?: string };
type VerifyState = "checking" | "waiting" | "verified" | "invalid";

export const Route = createFileRoute("/verify-email")({
  validateSearch: (search: Record<string, unknown>): VerifySearch => {
    const redirect = sanitizeInternalRedirect(search.redirect);
    return redirect ? { redirect } : {};
  },
  head: () => ({ meta: [{ title: "Verify your email — Edurance" }] }),
  component: VerifyEmail,
});

export function VerifyEmail() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const auth = useSession();
  const [state, setState] = useState<VerifyState>("checking");
  const [confirmedEmail, setConfirmedEmail] = useState<string | null>(null);
  const [resendStatus, setResendStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [cooldown, setCooldown] = useState(() => secondsUntilVerificationResend());
  const email = confirmedEmail ?? auth.user?.email ?? pendingVerificationEmail();

  const checkVerification = useCallback(async () => {
    const { data, error } = await supabase.auth.getUser();
    const user = data.user;
    if (user && isProviderVerified(user)) {
      setConfirmedEmail(user.email ?? null);
      clearPendingVerificationEmail();
      setState("verified");
      return;
    }
    if (error && !pendingVerificationEmail()) {
      setState("invalid");
      return;
    }
    setState(pendingVerificationEmail() || user?.email ? "waiting" : "invalid");
  }, []);

  useEffect(() => {
    if (hasAuthCallbackError(window.location)) {
      setState("invalid");
      return;
    }
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "USER_UPDATED" || event === "TOKEN_REFRESHED") {
        void checkVerification();
      }
    });
    void checkVerification();
    return () => listener.subscription.unsubscribe();
  }, [checkVerification]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown(secondsUntilVerificationResend()), 1_000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const canResend = Boolean(email && cooldown === 0 && resendStatus !== "sending");
  const resend = async () => {
    if (!email || !canResend) return;
    setResendStatus("sending");
    try {
      await resendVerificationEmail(email);
      markVerificationResent();
      setCooldown(secondsUntilVerificationResend());
      setResendStatus("sent");
    } catch {
      setResendStatus("error");
    }
  };

  const destination = useMemo(() => {
    if (!auth.user) return "/login";
    const safeRedirect = sanitizeInternalRedirect(search.redirect);
    if (safeRedirect?.startsWith("/signup") && onboardingDraft.belongsToEmail(auth.user.email)) {
      return "/signup?step=preparing";
    }
    if (auth.onboardingComplete) return safeRedirect ?? "/dashboard";
    return "/onboarding/board";
  }, [auth.onboardingComplete, auth.user, search.redirect]);

  return (
    <BrandAuthShell compact>
      {state === "checking" ? (
        <div role="status" aria-live="polite">
          <BrandHeading
            title="Checking your email link…"
            description="This should only take a moment."
          />
        </div>
      ) : null}

      {state === "waiting" ? (
        <>
          <BrandHeading
            eyebrow="Verify email"
            title="Check your inbox."
            description={
              <>
                We sent a confirmation link
                {email ? (
                  <>
                    {" "}
                    to <span className="font-semibold text-white">{email}</span>
                  </>
                ) : null}
                . Open it in this browser to verify the account and continue setup.
              </>
            }
          />
          <div className="flex flex-col items-center gap-4 py-3">
            <div className="grid h-16 w-16 place-items-center rounded-3xl bg-[var(--brand-primary)] text-[var(--brand-on-primary)] shadow-lg">
              <MailCheck className="h-8 w-8" strokeWidth={2.25} aria-hidden="true" />
            </div>
            {resendStatus === "sent" ? (
              <p
                className="text-center text-sm font-semibold text-[var(--brand-primary)]"
                role="status"
              >
                A new verification email has been sent.
              </p>
            ) : null}
            {resendStatus === "error" ? (
              <p className="text-center text-sm font-semibold text-[#ff9c9c]" role="alert">
                We couldn't resend the email right now. Please check your connection and try again.
              </p>
            ) : null}
          </div>
          <div className="mt-4 flex flex-col gap-3">
            <BrandSecondaryButton
              type="button"
              disabled={!canResend}
              onClick={() => void resend()}
              className="w-full"
            >
              {resendStatus === "sending"
                ? "Sending…"
                : cooldown > 0
                  ? `Resend available in ${cooldown}s`
                  : "Resend verification email"}
            </BrandSecondaryButton>
            <Link
              to="/login"
              className="text-center text-sm font-bold text-[var(--brand-primary)] underline underline-offset-4"
            >
              Return to login
            </Link>
          </div>
        </>
      ) : null}

      {state === "verified" ? (
        <div role="status" aria-live="polite">
          <BrandHeading
            eyebrow="Email verified"
            title="You're ready to continue."
            description="Your email was confirmed by the secure verification link."
          />
          <BrandButton
            type="button"
            className="w-full"
            disabled={auth.hydrating}
            onClick={() => void navigate({ to: destination as "/dashboard", replace: true })}
          >
            {auth.hydrating ? "Preparing your account…" : "Continue"}
          </BrandButton>
        </div>
      ) : null}

      {state === "invalid" ? (
        <>
          <BrandHeading
            eyebrow="Verification link unavailable"
            title="This email link isn't valid."
            description="It may have expired or already been used. Return to login, or use the original signup tab to request another email."
          />
          <BrandButton
            type="button"
            className="w-full"
            onClick={() => void navigate({ to: "/login", replace: true })}
          >
            Return to login
          </BrandButton>
        </>
      ) : null}
    </BrandAuthShell>
  );
}
