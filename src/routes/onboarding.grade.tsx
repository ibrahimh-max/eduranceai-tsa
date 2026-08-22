import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { useEffect, useState } from "react";
import { OnboardingShell, PrimaryButton, SelectableCard } from "@/modules/shared/OnboardingShell";
import { session } from "@/modules/auth/session";
import { useRedirectIfAuthed } from "@/modules/auth/useRedirectIfAuthed";
import type { Grade } from "@/types";

export const Route = createFileRoute("/onboarding/grade")({
  head: () => ({ meta: [{ title: "Choose grade — Edurance" }] }),
  component: () => (
    <AuthGuard>
      <GradeStep />
    </AuthGuard>
  ),
});

const GRADES: Grade[] = [6, 7, 8, 9, 10];

function GradeStep() {
  useRedirectIfAuthed({ allowIncompleteOnboarding: true });
  const navigate = useNavigate();
  const [selected, setSelected] = useState<Grade | undefined>(undefined);
  useEffect(() => {
    setSelected(session.get().onboarding.grade);
  }, []);

  const next = () => {
    if (!selected) return;
    session.setGrade(selected);
    navigate({ to: "/onboarding/profile" });
  };

  return (
    <OnboardingShell
      eyebrow="Onboarding"
      title="What grade is your child in?"
      subtitle="This anchors the syllabus level we'll diagnose against."
      step={{ current: 2, total: 3 }}
      eduMessage="Almost there — what grade are we working with?"
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {GRADES.map((g) => (
          <SelectableCard
            key={g}
            active={selected === g}
            onClick={() => setSelected(g)}
            title={`Grade ${g}`}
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
