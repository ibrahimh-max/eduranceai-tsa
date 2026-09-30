import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  BrandAuthShell,
  BrandButton,
  BrandHeading,
  BrandInput,
} from "@/components/brand/BrandPrimitives";
import { isValidEmail, requestPasswordRecovery } from "@/modules/auth/authLifecycle";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({ meta: [{ title: "Forgot password — Edurance" }] }),
  component: ForgotPassword,
});

export function ForgotPassword({
  request = requestPasswordRecovery,
}: {
  request?: typeof requestPasswordRecovery;
} = {}) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !isValidEmail(email)) return;
    setBusy(true);
    setError(null);
    try {
      await request(email);
      setSent(true);
    } catch {
      setError(
        "We couldn't send reset instructions right now. Please check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <BrandAuthShell compact>
      <BrandHeading
        eyebrow="Account recovery"
        title={sent ? "Check your email." : "Reset your password."}
        description={
          sent
            ? "If an Edurance account exists for that email, we'll send a secure password reset link."
            : "Enter the parent account email and we'll send reset instructions."
        }
      />
      {sent ? (
        <div className="space-y-5" role="status" aria-live="polite">
          <p className="rounded-2xl border border-white/12 bg-white/[0.055] p-4 text-sm leading-relaxed text-white/65">
            For privacy, this message is the same whether or not an account is registered. Check
            your inbox and spam folder, or try again after a few minutes.
          </p>
          <Link
            to="/login"
            className="inline-flex min-h-12 w-full items-center justify-center rounded-[var(--brand-radius-control)] bg-[var(--brand-primary)] px-5 py-3 font-display text-sm font-bold text-[var(--brand-on-primary)]"
          >
            Return to login
          </Link>
        </div>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <BrandInput
            id="recovery-email"
            type="email"
            label="Email address"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            placeholder="you@example.com"
            required
            autoFocus
          />
          {error ? (
            <p className="text-sm font-semibold text-[#ff9c9c]" role="alert">
              {error}
            </p>
          ) : null}
          <BrandButton type="submit" disabled={busy || !isValidEmail(email)} className="w-full">
            {busy ? "Sending…" : "Send reset instructions"}
          </BrandButton>
          <p className="text-center text-sm text-white/55">
            Remembered it?{" "}
            <Link
              to="/login"
              className="font-bold text-[var(--brand-primary)] underline underline-offset-4"
            >
              Return to login
            </Link>
          </p>
        </form>
      )}
    </BrandAuthShell>
  );
}
