import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { diagnosticStorage } from "@/modules/diagnostic";
import { generateReport, LearningMRI } from "@/modules/reports";
import { useSession } from "@/modules/auth/session";

export const Route = createFileRoute("/report")({
  head: () => ({
    meta: [
      { title: "Learning MRI — Edurance" },
      {
        name: "description",
        content:
          "A concept-level Learning MRI report with a personalised prescription and roadmap.",
      },
    ],
  }),
  component: ReportPage,
});

function ReportPage() {
  const navigate = useNavigate();
  const session = useSession();
  const [generating, setGenerating] = useState(true);

  const stored = useMemo(() => diagnosticStorage.load(), []);

  const report = useMemo(
    () => (stored ? generateReport(stored.answers) : null),
    [stored],
  );

  useEffect(() => {
    if (!stored) {
      navigate({ to: "/diagnostic" });
      return;
    }
    const t = window.setTimeout(() => setGenerating(false), 1400);
    return () => window.clearTimeout(t);
  }, [stored, navigate]);

  if (!stored || !report) {
    return (
      <AppLayout>
        <GeneratingScreen />
      </AppLayout>
    );
  }

  if (generating) {
    return (
      <AppLayout>
        <GeneratingScreen />
      </AppLayout>
    );
  }

  const profile = session.onboarding.profile;
  const studentName = profile?.name ?? session.user?.parentName ?? "Student";
  const grade = profile?.grade ?? "—";
  const board = profile?.board ?? "—";

  return (
    <AppLayout>
      <LearningMRI
        report={report}
        student={{ studentName, grade, board }}
      />
    </AppLayout>
  );
}

function GeneratingScreen() {
  return (
    <div className="animate-fade-in grid min-h-[60vh] place-items-center">
      <div className="glass floating flex max-w-lg flex-col items-center gap-4 rounded-[32px] p-8 text-center sm:p-10">
        <div
          className="grid h-16 w-16 place-items-center rounded-3xl text-primary-foreground shadow-lg"
          style={{ background: "var(--gradient-button)" }}
        >
          <Sparkles className="h-7 w-7" />
        </div>
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">
          Generating Learning MRI…
        </h1>
        <p className="max-w-md text-base text-muted-foreground">
          Turning every answer into a concept-level picture of how you learn.
        </p>
        <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-2 text-sm font-semibold text-primary shadow-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          Analysing responses…
        </div>
      </div>
    </div>
  );
}
