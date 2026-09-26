import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { useEffect, useState } from "react";
import { BookOpen } from "lucide-react";
import { OnboardingShell, PrimaryButton, SelectableCard } from "@/modules/shared/OnboardingShell";
import { session } from "@/modules/auth/session";
import { useRedirectIfAuthed } from "@/modules/auth/useRedirectIfAuthed";
import type { Board } from "@/types";

export const Route = createFileRoute("/onboarding/board")({
  head: () => ({ meta: [{ title: "Choose curriculum — Edurance" }] }),
  component: () => (
    <AuthGuard>
      <BoardStep />
    </AuthGuard>
  ),
});

const BOARDS: { id: Extract<Board, "CBSE" | "State">; name: string; blurb: string }[] = [
  { id: "CBSE", name: "CBSE", blurb: "Central Board of Secondary Education" },
  { id: "State", name: "Telangana SSC", blurb: "Telangana State curriculum" },
];

function BoardStep() {
  useRedirectIfAuthed({ allowIncompleteOnboarding: true });
  const navigate = useNavigate();
  const [selected, setSelected] = useState<Board | undefined>(undefined);
  useEffect(() => {
    setSelected(session.get().onboarding.board);
  }, []);

  const next = () => {
    if (selected !== "CBSE" && selected !== "State") return;
    session.setBoard(selected);
    navigate({ to: "/onboarding/grade" });
  };

  return (
    <OnboardingShell
      eyebrow="Onboarding"
      title="Which curriculum does your child follow?"
      subtitle="We'll tailor concepts, questions and pace to this board."
      step={{ current: 1, total: 3 }}
      eduMessage="Let's set things up! First, which curriculum?"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {BOARDS.map((b) => (
          <SelectableCard
            key={b.id}
            active={selected === b.id}
            onClick={() => setSelected(b.id)}
            title={b.name}
            subtitle={b.blurb}
            icon={<BookOpen className="h-5 w-5" strokeWidth={2.5} />}
          />
        ))}
      </div>
      {selected && selected !== "CBSE" && selected !== "State" ? (
        <p className="mt-4 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm text-amber-100">
          Your saved {selected} choice has been preserved, but a supported diagnostic is not
          available for that board yet. Choose CBSE or Telangana SSC to continue setup.
        </p>
      ) : null}
      <div className="mt-8">
        <PrimaryButton
          onClick={next}
          disabled={selected !== "CBSE" && selected !== "State"}
        >
          Continue
        </PrimaryButton>
      </div>
    </OnboardingShell>
  );
}
