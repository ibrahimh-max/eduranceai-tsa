import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  OnboardingShell,
  PrimaryButton,
  TextField,
} from "@/modules/shared/OnboardingShell";
import { session } from "@/modules/auth/session";

export const Route = createFileRoute("/signup")({
  head: () => ({
    meta: [
      { title: "Create your Edurance account" },
      {
        name: "description",
        content: "Sign up as a parent to begin your child's learning journey.",
      },
    ],
  }),
  component: SignUp,
});

function SignUp() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valid =
    name.trim() &&
    email.trim() &&
    password.length >= 6 &&
    password === confirm &&
    agree;

  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await session.signUp(name.trim(), email.trim(), password);
      navigate({ to: "/verify-email" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-up failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <OnboardingShell
      eyebrow="Parent Sign Up"
      title="Create your account"
      subtitle="Just a few details to get started. It takes less than a minute."
    >
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <TextField
          id="name"
          label="Parent full name"
          value={name}
          onChange={setName}
          placeholder="Your full name"
          autoComplete="name"
          required
        />
        <TextField
          id="email"
          type="email"
          label="Email address"
          value={email}
          onChange={setEmail}
          placeholder="you@example.com"
          autoComplete="email"
          required
        />
        <TextField
          id="password"
          type="password"
          label="Password"
          value={password}
          onChange={setPassword}
          placeholder="At least 6 characters"
          autoComplete="new-password"
          required
        />
        <TextField
          id="confirm"
          type="password"
          label="Confirm password"
          value={confirm}
          onChange={setConfirm}
          placeholder="Re-enter password"
          autoComplete="new-password"
          required
        />

        <label className="flex items-start gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={agree}
            onChange={(e) => setAgree(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-white/60 accent-[color:var(--mint)]"
          />
          <span>
            I agree to the{" "}
            <a className="font-semibold text-foreground underline" href="#">
              Terms
            </a>{" "}
            and{" "}
            <a className="font-semibold text-foreground underline" href="#">
              Privacy Policy
            </a>
            .
          </span>
        </label>

        {error && (
          <div className="rounded-xl bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
            {error}
          </div>
        )}

        <PrimaryButton type="submit" disabled={!valid || busy}>
          {busy ? "Creating account…" : "Create account"}
        </PrimaryButton>

        <div className="text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link to="/login" className="font-bold text-foreground underline">
            Login
          </Link>
        </div>
      </form>
    </OnboardingShell>
  );
}
