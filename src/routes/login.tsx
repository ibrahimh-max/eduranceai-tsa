import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  BrandAuthShell,
  BrandButton,
  BrandHeading,
  BrandInput,
} from "@/components/brand/BrandPrimitives";
import { session, useSession } from "@/modules/auth/session";
import { friendlyAuthError } from "@/lib/password";
import { onboardingDraft } from "@/modules/onboarding/draft";
import { sanitizeInternalRedirect } from "@/modules/onboarding/flow";

type LoginSearch = {
  redirect?: string;
};

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): LoginSearch => {
    const redirect = sanitizeInternalRedirect(search.redirect);
    return redirect ? { redirect } : {};
  },
  head: () => ({
    meta: [{ title: "Login — Edurance" }],
  }),
  component: Login,
});

function Login() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const auth = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const valid = email.trim().length > 0 && password.length > 0;

  useEffect(() => {
    if (!auth.user || auth.hydrating || busy) return;
    if (auth.onboardingComplete) {
      const destination = sanitizeInternalRedirect(search.redirect) ?? "/dashboard";
      onboardingDraft.clear();
      void navigate({ to: destination as "/dashboard", replace: true });
      return;
    }
    if (search.redirect?.startsWith("/signup") && onboardingDraft.belongsToEmail(auth.user.email)) {
      void navigate({ to: "/signup", search: { step: "preparing" }, replace: true });
      return;
    }
    onboardingDraft.clear();
    void navigate({ to: "/onboarding/board", replace: true });
  }, [auth.hydrating, auth.onboardingComplete, auth.user, busy, navigate, search.redirect]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await session.login(email.trim(), password);
      const state = session.get();
      if (state.onboardingComplete) {
        const destination = sanitizeInternalRedirect(search.redirect) ?? "/dashboard";
        onboardingDraft.clear();
        await navigate({ to: destination as "/dashboard", replace: true });
      } else if (search.redirect?.startsWith("/signup") && onboardingDraft.belongsToEmail(email)) {
        await navigate({ to: "/signup", search: { step: "preparing" }, replace: true });
      } else {
        onboardingDraft.clear();
        await navigate({ to: "/onboarding/board", replace: true });
      }
    } catch (cause) {
      setError(friendlyAuthError(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BrandAuthShell compact>
      <BrandHeading
        eyebrow="Welcome back"
        title="Continue your Edurance journey."
        description="Log in with the same email and password you used to create the learner account."
      />
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <BrandInput
          id="login-email"
          type="email"
          label="Email address"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
          required
          autoFocus
        />
        <BrandInput
          id="login-password"
          type="password"
          label="Password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Your password"
          autoComplete="current-password"
          required
        />

        <div className="-mt-1 text-right">
          <Link
            to="/forgot-password"
            className="text-sm font-bold text-[var(--brand-primary)] underline underline-offset-4"
          >
            Forgot password?
          </Link>
        </div>

        {error ? (
          <p className="text-sm font-semibold text-[#ff9c9c]" role="alert">
            {error}
          </p>
        ) : null}

        <BrandButton type="submit" disabled={!valid || busy} className="mt-2 w-full">
          {busy ? "Logging in…" : "Log in"}
        </BrandButton>

        <p className="text-center text-sm text-white/55">
          New to Edurance?{" "}
          <Link
            to="/signup"
            className="font-bold text-[var(--brand-primary)] underline underline-offset-4"
          >
            Find their starting point
          </Link>
        </p>
      </form>
    </BrandAuthShell>
  );
}
