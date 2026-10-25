import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { useEffect, useState } from "react";
import { OnboardingShell, PrimaryButton, TextField } from "@/modules/shared/OnboardingShell";
import { session } from "@/modules/auth/session";
import { useRedirectIfAuthed } from "@/modules/auth/useRedirectIfAuthed";
import { supabase } from "@/integrations/supabase/client";
import { learningLevelForGrade, learningStageForGrade } from "@/modules/students/learningPlacement";
import { firstRunDestination } from "@/modules/onboarding/flow";

export const Route = createFileRoute("/onboarding/profile")({
  head: () => ({ meta: [{ title: "Student profile — Edurance" }] }),
  component: () => (
    <AuthGuard>
      <ProfileStep />
    </AuthGuard>
  ),
});

const AVATARS = ["🦊", "🐼", "🦁", "🐧", "🐨", "🦄", "🐵", "🐯"];

function ProfileStep() {
  useRedirectIfAuthed({ allowIncompleteOnboarding: true });
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [age, setAge] = useState<string>("");
  const [school, setSchool] = useState("");
  const [avatar, setAvatar] = useState(AVATARS[0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const existing = session.get().onboarding;
    // Guard: board/grade must have been chosen earlier in the flow.
    if (!existing.board) {
      navigate({ to: "/onboarding/board", replace: true });
      return;
    }
    if (!existing.grade) {
      navigate({ to: "/onboarding/grade", replace: true });
      return;
    }
    if (existing.profile?.name) setName(existing.profile.name);
    if (existing.profile?.age) setAge(String(existing.profile.age));
    if (existing.profile?.school) setSchool(existing.profile.school);
    if (existing.profile?.avatar) setAvatar(existing.profile.avatar);
  }, [navigate]);

  const valid = name.trim().length > 0 && age.trim().length > 0;

  const submit = async () => {
    if (!valid || saving) return;
    setError(null);
    setSaving(true);
    try {
      // Bug 3: never trust cached auth — require a live authenticated user
      // before writing the profile. If the session is stale/invalid, sign the
      // user out and route them back to Login.
      const { data: userData, error: userErr } = await supabase.auth.getUser();
      if (userErr || !userData?.user?.id) {
        await supabase.auth.signOut().catch(() => {});
        navigate({ to: "/login", replace: true });
        return;
      }

      const { board, grade } = session.get().onboarding;
      if (!board || !grade) {
        navigate({ to: "/onboarding/board", replace: true });
        return;
      }

      const learningStage = learningStageForGrade(grade);
      await session.setProfile({
        name: name.trim(),
        age: Number(age) || null,
        school: school.trim() || undefined,
        learningStage,
        learningLevel: learningLevelForGrade(grade),
        grade,
        board,
        avatar,
      });
      // G8: a new Grade 6-10 profile starts with the diagnostic.
      navigate({ to: firstRunDestination(learningStage, grade) });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Could not save profile.";
      // JWT / user-not-found → session is stale; clear and re-authenticate.
      if (/JWT|sub claim|not authenticated|user.*not.*exist/i.test(msg)) {
        await supabase.auth.signOut().catch(() => {});
        navigate({ to: "/login", replace: true });
        return;
      }
      setError(msg);
      setSaving(false);
    }
  };

  return (
    <OnboardingShell
      eyebrow="Onboarding"
      title="Tell us about your child"
      subtitle="A quick profile so lessons feel like they were made for them."
      step={{ current: 3, total: 3 }}
      eduMessage="Last step! Tell me a little about your child."
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Choose an avatar
          </span>
          <div className="flex flex-wrap gap-2">
            {AVATARS.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setAvatar(a)}
                className={`grid h-12 w-12 place-items-center rounded-2xl border-2 text-2xl transition ${
                  avatar === a
                    ? "border-primary bg-white shadow-md"
                    : "border-white/60 bg-white/60 hover:border-primary/40"
                }`}
                aria-pressed={avatar === a}
              >
                {a}
              </button>
            ))}
          </div>
        </div>

        <TextField
          id="student-name"
          label="Student name"
          value={name}
          onChange={setName}
          placeholder="Student's full name"
          required
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="age"
            type="number"
            label="Age"
            value={age}
            onChange={setAge}
            placeholder="e.g. 12"
            required
          />
          <TextField
            id="school"
            label="School (optional)"
            value={school}
            onChange={setSchool}
            placeholder="School name"
          />
        </div>

        {error ? (
          <p className="text-sm font-medium text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        <div className="mt-4">
          <PrimaryButton onClick={submit} disabled={!valid || saving}>
            {saving ? "Saving…" : "Continue to dashboard"}
          </PrimaryButton>
        </div>
      </div>
    </OnboardingShell>
  );
}
