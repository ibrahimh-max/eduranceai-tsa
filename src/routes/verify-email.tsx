import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { MailCheck } from "lucide-react";
import {
  OnboardingShell,
  PrimaryButton,
} from "@/modules/shared/OnboardingShell";
import { session, useSession } from "@/modules/auth/session";
import { useRedirectIfAuthed } from "@/modules/auth/useRedirectIfAuthed";

export const Route = createFileRoute("/verify-email")({
  head: () => ({
    meta: [{ title: "Verify your email — Edurance" }],
  }),
  component: VerifyEmail,
});

function VerifyEmail() {
  useRedirectIfAuthed();
  const navigate = useNavigate();
  const s = useSession();
  const [resent, setResent] = useState(false);

  const email = s.user?.email ?? "your email";

  return (
    <OnboardingShell
      eyebrow="Verify email"
      title="We've sent a verification email"
      subtitle={
        <>
          Check <span className="font-semibold text-foreground">{email}</span>{" "}
          for a link to confirm your account. You can continue for now — real
          verification will be enforced later.
        </>
      }
    >
      <div className="flex flex-col items-center gap-4 py-4">
        <div
          className="grid h-16 w-16 place-items-center rounded-3xl text-primary-foreground shadow-lg"
          style={{ background: "var(--gradient-mint)" }}
        >
          <MailCheck className="h-8 w-8" strokeWidth={2.25} />
        </div>
        {resent && (
          <div className="rounded-full bg-white/70 px-3 py-1 text-xs font-semibold text-primary shadow-sm">
            Verification email resent ✓
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-3">
        <button
          type="button"
          onClick={() => setResent(true)}
          className="inline-flex w-full items-center justify-center rounded-2xl border-2 border-white/70 bg-white/70 px-5 py-3 font-display text-sm font-bold text-foreground transition-all hover:-translate-y-0.5 hover:border-primary/40"
        >
          Resend email
        </button>
        <PrimaryButton
          onClick={() => {
            session.verify();
            navigate({ to: "/login" });
          }}
        >
          Continue
        </PrimaryButton>
      </div>
    </OnboardingShell>
  );
}
