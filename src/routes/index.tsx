import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useSession } from "@/modules/auth/session";
import { onboardingDraft, isReadyForAccountSetup } from "@/modules/onboarding/draft";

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
  const s = useSession();
  useEffect(() => {
    if (!s.user) {
      navigate({ to: "/welcome", replace: true });
      return;
    }
    // Wait until we've confirmed whether this auth user has a profile in DB.
    if (s.hydrating) return;
    if (!s.onboardingComplete) {
      const draft = onboardingDraft.read();
      if (
        draft.step === "preparing" &&
        onboardingDraft.belongsToEmail(s.user.email) &&
        isReadyForAccountSetup(draft)
      ) {
        navigate({ to: "/signup", search: { step: "preparing" }, replace: true });
      } else {
        navigate({ to: "/onboarding/board", replace: true });
      }
    } else {
      onboardingDraft.clear();
      navigate({ to: "/dashboard", replace: true });
    }
  }, [navigate, s.user, s.hydrating, s.onboardingComplete]);
  return null;
}
