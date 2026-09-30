import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  BrandAuthShell,
  BrandButton,
  BrandHeading,
  BrandInput,
} from "@/components/brand/BrandPrimitives";
import { supabase } from "@/integrations/supabase/client";
import {
  clearRecoverySession,
  hasAuthCallbackError,
  isRecoverySession,
  markRecoverySession,
  updateRecoveryPassword,
  validatePasswordConfirmation,
} from "@/modules/auth/authLifecycle";

type RecoveryState = "checking" | "ready" | "invalid" | "complete";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [{ title: "Reset password — Edurance" }] }),
  component: ResetPassword,
});

export function ResetPassword({
  initialState,
  update = updateRecoveryPassword,
}: {
  initialState?: RecoveryState;
  update?: typeof updateRecoveryPassword;
} = {}) {
  const navigate = useNavigate();
  const [state, setState] = useState<RecoveryState>(initialState ?? "checking");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialState) return;
    let active = true;
    if (hasAuthCallbackError(window.location)) {
      setState("invalid");
      return;
    }

    const check = async () => {
      const { data } = await supabase.auth.getSession();
      if (!active) return;
      setState(isRecoverySession(data.session?.user.id) ? "ready" : "invalid");
    };

    const { data: listener } = supabase.auth.onAuthStateChange((event, next) => {
      if (!active || event !== "PASSWORD_RECOVERY" || !next?.user.id) return;
      markRecoverySession(next.user.id);
      setState("ready");
    });
    void check();
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [initialState]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || state !== "ready") return;
    const checked = validatePasswordConfirmation(password, confirmation);
    if (!checked.ok) {
      setError(checked.message);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await update(password);
      clearRecoverySession();
      setState("complete");
    } catch {
      setError(
        "We couldn't update your password. The link may have expired; request a new one and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <BrandAuthShell compact>
      {state === "checking" ? (
        <div role="status" aria-live="polite">
          <BrandHeading
            title="Checking your reset link…"
            description="This should only take a moment."
          />
        </div>
      ) : null}

      {state === "invalid" ? (
        <>
          <BrandHeading
            eyebrow="Reset link unavailable"
            title="This password reset link isn't valid."
            description="It may have expired or already been used. Request a fresh link to continue safely."
          />
          <BrandButton
            type="button"
            className="w-full"
            onClick={() => void navigate({ to: "/forgot-password", replace: true })}
          >
            Request a new link
          </BrandButton>
        </>
      ) : null}

      {state === "ready" ? (
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <BrandHeading
            eyebrow="Account recovery"
            title="Choose a new password."
            description="Use at least 8 characters with uppercase, lowercase, a number and a symbol."
          />
          <BrandInput
            id="reset-password"
            type="password"
            label="New password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            required
            autoFocus
          />
          <BrandInput
            id="reset-password-confirmation"
            type="password"
            label="Confirm new password"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            autoComplete="new-password"
            required
          />
          {error ? (
            <p className="text-sm font-semibold text-[#ff9c9c]" role="alert">
              {error}
            </p>
          ) : null}
          <BrandButton type="submit" disabled={busy} className="w-full">
            {busy ? "Updating…" : "Update password"}
          </BrandButton>
        </form>
      ) : null}

      {state === "complete" ? (
        <div role="status" aria-live="polite">
          <BrandHeading
            eyebrow="Password updated"
            title="Your new password is ready."
            description="Your recovery session is still securely signed in. Continue to your Edurance account."
          />
          <BrandButton
            type="button"
            className="w-full"
            onClick={() => void navigate({ to: "/", replace: true })}
          >
            Continue to Edurance
          </BrandButton>
        </div>
      ) : null}
    </BrandAuthShell>
  );
}
