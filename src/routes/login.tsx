import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  OnboardingShell,
  PrimaryButton,
  TextField,
} from "@/modules/shared/OnboardingShell";
import { session } from "@/modules/auth/session";
import { friendlyAuthError } from "@/lib/password";
import { useRedirectIfAuthed } from "@/modules/auth/useRedirectIfAuthed";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [{ title: "Login — Edurance" }],
  }),
  component: Login,
});

function Login() {
  useRedirectIfAuthed();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);

  const valid = email.trim() && password.length > 0;

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await session.login(email.trim(), password);
      const s = session.get();
      if (s.onboardingComplete) navigate({ to: "/dashboard" });
      else navigate({ to: "/onboarding/board" });
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <OnboardingShell
      eyebrow="Welcome back"
      title="Login to Edurance"
      subtitle="Pick up right where you left off."
    >
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <TextField
          id="email"
          type="email"
          label="Email"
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
          placeholder="Your password"
          autoComplete="current-password"
          required
        />

        <div className="flex items-center justify-between text-xs">
          <label className="flex items-center gap-2 text-muted-foreground">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-4 w-4 rounded border-white/60 accent-[color:var(--mint)]"
            />
            Remember me
          </label>
          <a href="#" className="font-semibold text-foreground underline">
            Forgot password?
          </a>
        </div>

        {error && (
          <div className="rounded-xl bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
            {error}
          </div>
        )}

        <PrimaryButton type="submit" disabled={!valid || busy}>
          {busy ? "Logging in…" : "Login"}
        </PrimaryButton>

        <div className="text-center text-sm text-muted-foreground">
          New here?{" "}
          <Link to="/signup" className="font-bold text-foreground underline">
            Create an account
          </Link>
        </div>
      </form>
    </OnboardingShell>
  );
}
