import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { useEffect, useState } from "react";
import {
  OnboardingShell,
  PrimaryButton,
  TextField,
} from "@/modules/shared/OnboardingShell";
import { session } from "@/modules/auth/session";
import type { Board, Grade } from "@/types";

export const Route = createFileRoute("/onboarding/profile")({
  head: () => ({ meta: [{ title: "Student profile — Edurance" }] }),
  component: () => (<AuthGuard><ProfileStep /></AuthGuard>),
});

const AVATARS = ["🦊", "🐼", "🦁", "🐧", "🐨", "🦄", "🐵", "🐯"];

function ProfileStep() {
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [age, setAge] = useState<string>("");
  const [school, setSchool] = useState("");
  const [grade, setGrade] = useState<Grade>(7);
  const [board, setBoard] = useState<Board>("CBSE");
  const [avatar, setAvatar] = useState(AVATARS[0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const existing = session.get().onboarding;
    if (existing.profile?.name) setName(existing.profile.name);
    if (existing.profile?.age) setAge(String(existing.profile.age));
    if (existing.profile?.school) setSchool(existing.profile.school);
    setGrade(existing.profile?.grade ?? existing.grade ?? 7);
    setBoard(existing.profile?.board ?? existing.board ?? "CBSE");
    if (existing.profile?.avatar) setAvatar(existing.profile.avatar);
  }, []);

  const valid = name.trim().length > 0 && age.trim().length > 0;

  const submit = async () => {
    if (!valid || saving) return;
    setError(null);
    setSaving(true);
    try {
      await session.setProfile({
        name: name.trim(),
        age: Number(age) || null,
        school: school.trim() || undefined,
        grade,
        board,
        avatar,
      });
      navigate({ to: "/dashboard" });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not save profile. Please try again.",
      );
      setSaving(false);
    }
  };

  return (
    <OnboardingShell
      eyebrow="Onboarding"
      title="Tell us about your child"
      subtitle="A quick profile so lessons feel like they were made for them."
      step={{ current: 3, total: 3 }}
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

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Grade
            </span>
            <select
              value={grade}
              onChange={(e) => setGrade(Number(e.target.value) as Grade)}
              className="w-full rounded-2xl border border-white/60 bg-white/80 px-4 py-3 text-sm font-semibold text-foreground shadow-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/50"
            >
              {[6, 7, 8, 9, 10].map((g) => (
                <option key={g} value={g}>
                  Grade {g}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Board
            </span>
            <select
              value={board}
              onChange={(e) => setBoard(e.target.value as Board)}
              className="w-full rounded-2xl border border-white/60 bg-white/80 px-4 py-3 text-sm font-semibold text-foreground shadow-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/50"
            >
              <option value="CBSE">CBSE</option>
              <option value="State">SSC</option>
              <option value="ICSE">ICSE</option>
              <option value="IB">IB</option>
            </select>
          </label>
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
