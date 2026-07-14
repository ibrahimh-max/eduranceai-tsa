import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { session } from "@/modules/auth/session";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Edurance — Learn, Play, Grow" },
      {
        name: "description",
        content:
          "A colorful, AI-powered learning adventure for Grade 7 students.",
      },
    ],
  }),
  component: IndexRedirect,
});

function IndexRedirect() {
  const navigate = useNavigate();
  useEffect(() => {
    const s = session.get();
    if (!s.user) navigate({ to: "/welcome", replace: true });
    else if (!s.onboardingComplete)
      navigate({ to: "/onboarding/board", replace: true });
    else navigate({ to: "/dashboard", replace: true });
  }, [navigate]);
  return null;
}
