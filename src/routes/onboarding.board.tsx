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

const BOARDS: { id: Board; name: string; blurb: string }[] = [
  { id: "CBSE", name: "CBSE", blurb: "Central Board of Secondary Education" },
  { id: "State", name: "SSC", blurb: "State Secondary Certificate" },
  { id: "ICSE", name: "ICSE", blurb: "Indian Certificate of Secondary Education" },
];

function BoardStep() {
  useRedirectIfAuthed({ allowIncompleteOnboarding: true });
  const navigate = useNavigate();
  const [selected, setSelected] = useState<Board | undefined>(undefined);
  useEffect(() => {
    setSelected(session.get().onboarding.board);
  }, []);

  const next = () => {
    if (!selected) return;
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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
      <div className="mt-8">
        <PrimaryButton onClick={next} disabled={!selected}>
          Continue
        </PrimaryButton>
      </div>
    </OnboardingShell>
  );
}
