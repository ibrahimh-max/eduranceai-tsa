import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { useEffect, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import {
  Sparkles,
  ChevronRight,
  Stethoscope,
  Target,
  Play,
  ArrowRight,
  TrendingUp,
  BookOpen,
} from "lucide-react";
import { useSession } from "@/modules/auth/session";
import { loadLatestMRI, type MRIEnvelope } from "@/modules/diagnostic/mriStorage";
import { loadPulseSchedule, computePulseDueStatus } from "@/modules/pulse/scheduling";
import { EduAvatar } from "@/components/EduAvatar";
import {
  isDiagnosticEligibleStage,
  learningLevelLabel,
} from "@/modules/students/learningPlacement";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Edurance" },
      {
        name: "description",
        content:
          "Your personalised Edurance dashboard — track progress, streaks and jump back into learning.",
      },
    ],
  }),
  component: () => (
    <AuthGuard>
      <Dashboard />
    </AuthGuard>
  ),
});

function Dashboard() {
  const navigate = useNavigate();
  const s = useSession();
  const [mri, setMri] = useState<MRIEnvelope | null>(null);
  const [mriLoaded, setMriLoaded] = useState(false);
  const [pulseDue, setPulseDue] = useState(false);

  useEffect(() => {
    if (!s.user) {
      navigate({ to: "/welcome", replace: true });
      return;
    }
    if (s.hydrating) return;
    if (!s.onboardingComplete) navigate({ to: "/onboarding/board", replace: true });
  }, [navigate, s.user, s.hydrating, s.onboardingComplete]);

  useEffect(() => {
    let alive = true;
    if (!s.user || s.hydrating || !s.onboardingComplete) return;
    loadLatestMRI({
      onRemote: (env) => {
        if (alive) setMri(env);
      },
    }).then((env) => {
      if (!alive) return;
      setMri(env);
      setMriLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [s.user, s.hydrating, s.onboardingComplete]);

  useEffect(() => {
    let alive = true;
    if (!s.user || s.hydrating || !s.onboardingComplete) return;
    const check = (schedule: Awaited<ReturnType<typeof loadPulseSchedule>>) => {
      if (alive) setPulseDue(computePulseDueStatus(schedule).due);
    };
    loadPulseSchedule({ onRemote: check }).then(check);
    return () => {
      alive = false;
    };
  }, [s.user, s.hydrating, s.onboardingComplete]);

  if (s.hydrating || !s.onboardingComplete || !s.onboarding.profile) return null;

  const profile = s.onboarding.profile;
  const studentName = profile.name;
  const board = profile.board;
  const grade = profile.grade;
  const avatar = profile.avatar ?? "🦊";
  const diagnosticEligible =
    isDiagnosticEligibleStage(profile.learningStage) && grade !== null && board !== null;

  const hasDiagnostic = diagnosticEligible && !!mri;

  return (
    <AppLayout>
      <div className="flex flex-col gap-8">
        {/* HERO */}
        <section className="glass floating relative overflow-hidden rounded-[32px] p-6 sm:p-10">
          <div
            className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-30 blur-3xl"
            style={{ background: "var(--gradient-mint)" }}
          />
          <div
            className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full opacity-20 blur-3xl"
            style={{ background: "var(--gradient-hero)" }}
          />

          <div className="relative grid gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
            <div className="flex flex-col gap-4">
              <EduAvatar
                expression="wave"
                size="lg"
                message={
                  hasDiagnostic
                    ? `Welcome back, ${studentName}! Ready to continue?`
                    : `Hi ${studentName}! Let's find out what you know.`
                }
              />
              <div className="inline-flex w-fit items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-primary shadow-sm">
                <Sparkles className="h-3.5 w-3.5" />
                Hi {studentName}
              </div>
              <h1 className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-foreground sm:text-5xl lg:text-6xl">
                {hasDiagnostic ? "Welcome back, " : "Welcome, "}
                <span
                  className="bg-clip-text text-transparent"
                  style={{ backgroundImage: "var(--gradient-hero)" }}
                >
                  {studentName}
                </span>
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-3 py-1 shadow-sm">
                  <span className="text-lg leading-none">{avatar}</span>
                  {learningLevelLabel(profile.learningLevel)}
                </span>
                {board ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-3 py-1 shadow-sm">
                    {board}
                  </span>
                ) : null}
              </div>

              {!mriLoaded || !diagnosticEligible ? null : !hasDiagnostic ? (
                <p className="max-w-lg text-sm text-muted-foreground">
                  Start with a quick diagnostic to unlock your personalised Learning MRI and
                  roadmap.
                </p>
              ) : null}

              <div className="mt-3 flex flex-wrap gap-3">
                {!diagnosticEligible ? (
                  <>
                    <Link
                      to="/reading"
                      className="inline-flex items-center gap-2 rounded-2xl px-5 py-3 font-display text-sm font-bold text-primary-foreground shadow-lg transition-all hover:-translate-y-0.5"
                      style={{ background: "var(--gradient-button)" }}
                    >
                      <BookOpen className="h-4 w-4" />
                      Practice Reading
                    </Link>
                    <Link
                      to="/writing"
                      className="inline-flex items-center gap-2 rounded-2xl border-2 border-white/70 bg-white/70 px-5 py-3 font-display text-sm font-bold text-foreground transition-all hover:-translate-y-0.5 hover:border-primary/40"
                    >
                      Practice Writing
                    </Link>
                    <Link
                      to="/math"
                      className="inline-flex items-center gap-2 rounded-2xl border-2 border-white/70 bg-white/70 px-5 py-3 font-display text-sm font-bold text-foreground transition-all hover:-translate-y-0.5 hover:border-primary/40"
                    >
                      Practice Numbers
                    </Link>
                  </>
                ) : hasDiagnostic ? (
                  <Link
                    to="/queue"
                    className="inline-flex items-center gap-2 rounded-2xl px-5 py-3 font-display text-sm font-bold text-primary-foreground shadow-lg transition-all hover:-translate-y-0.5"
                    style={{ background: "var(--gradient-button)" }}
                  >
                    <Play className="h-4 w-4" />
                    Continue Learning
                  </Link>
                ) : (
                  <Link
                    to="/diagnostic"
                    className="inline-flex items-center gap-2 rounded-2xl px-5 py-3 font-display text-sm font-bold text-primary-foreground shadow-lg transition-all hover:-translate-y-0.5"
                    style={{ background: "var(--gradient-button)" }}
                  >
                    <Stethoscope className="h-4 w-4" />
                    Start Diagnostic
                  </Link>
                )}
                {hasDiagnostic && (
                  <Link
                    to="/report"
                    className="inline-flex items-center gap-2 rounded-2xl border-2 border-white/70 bg-white/70 px-5 py-3 font-display text-sm font-bold text-foreground transition-all hover:-translate-y-0.5 hover:border-primary/40"
                  >
                    <Stethoscope className="h-4 w-4" />
                    View Learning MRI
                  </Link>
                )}
              </div>
            </div>

            {/* Ring stat card — only render once we have real MRI data */}
            {diagnosticEligible ? (
              hasDiagnostic && mri ? (
                <DiagnosticRing mri={mri} />
              ) : (
                <EmptyRing />
              )
            ) : null}
          </div>
        </section>

        {/* Weekly Pulse Check nudge — only once due (7 days, or 5 concepts
            completed early), per EDURANCE.md Section 4.9. */}
        {hasDiagnostic && pulseDue && (
          <section className="glass floating flex flex-col items-start gap-3 rounded-[28px] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div className="flex items-start gap-3">
              <span
                className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow"
                style={{ background: "var(--gradient-button)" }}
              >
                <TrendingUp className="h-5 w-5" />
              </span>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
                  Weekly Pulse Check
                </div>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  A quick 10-question check-in to see this week's progress.
                </p>
              </div>
            </div>
            <Link
              to="/pulse"
              className="inline-flex shrink-0 items-center gap-2 rounded-2xl px-5 py-2.5 font-display text-sm font-bold text-primary-foreground shadow-lg transition-all hover:-translate-y-0.5"
              style={{ background: "var(--gradient-button)" }}
            >
              Start Pulse Check
              <ArrowRight className="h-4 w-4" />
            </Link>
          </section>
        )}

        {/* PROGRESS — only when a diagnostic exists */}
        {hasDiagnostic && mri && (
          <section className="glass floating rounded-[28px] p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
                  Current progress
                </div>
                <h2 className="mt-1 font-display text-xl font-bold sm:text-2xl">
                  Your learning journey
                </h2>
              </div>
              <Link
                to="/queue"
                className="inline-flex items-center gap-1 text-xs font-bold text-primary"
              >
                View roadmap <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-white/60">
              <div
                className="h-full rounded-full"
                style={{
                  width: `0%`,
                  background: "var(--gradient-button)",
                }}
              />
            </div>
            <div className="mt-2 flex justify-between text-xs font-semibold text-muted-foreground">
              <span>0% complete</span>
              <span>Roadmap ready — start your first lesson</span>
            </div>
          </section>
        )}

        {/* QUICK ACCESS */}
        <section>
          <div className="mb-4 px-1">
            <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
              Quick access
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
              {hasDiagnostic ? "Jump back in" : "Get started"}
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <QuickCard
              to="/diagnostic"
              icon={Stethoscope}
              title="Diagnostic"
              desc={hasDiagnostic ? "Retake the diagnostic" : "Find learning gaps"}
            />
            {hasDiagnostic && (
              <QuickCard
                to="/queue"
                icon={Target}
                title="Learning Roadmap"
                desc="See your full journey"
              />
            )}
            {hasDiagnostic && (
              <QuickCard
                to="/pulse"
                icon={TrendingUp}
                title="Weekly Pulse Check"
                desc="See this week's progress"
              />
            )}
          </div>
        </section>
      </div>
    </AppLayout>
  );
}

function DiagnosticRing({ mri }: { mri: MRIEnvelope }) {
  // Show the overall diagnostic score as a real metric.
  const score = Math.round(mri.mri.overall_performance?.overallScore ?? 0);
  return (
    <div className="glass floating relative flex w-full flex-col items-center gap-3 rounded-3xl p-6 lg:w-64">
      <div className="relative h-32 w-32">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          <circle cx="50" cy="50" r="42" strokeWidth="10" className="fill-none stroke-white/70" />
          <circle
            cx="50"
            cy="50"
            r="42"
            strokeWidth="10"
            strokeLinecap="round"
            className="fill-none"
            stroke="url(#dashRingGrad)"
            strokeDasharray={`${(score / 100) * 264} 264`}
          />
          <defs>
            <linearGradient id="dashRingGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#2dd4a8" />
              <stop offset="100%" stopColor="#73ffb8" />
            </linearGradient>
          </defs>
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <div className="text-center">
            <div className="font-display text-3xl font-extrabold tabular-nums">{score}%</div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Diagnostic score
            </div>
          </div>
        </div>
      </div>
      <div className="text-center">
        <div className="text-sm font-bold">Learning MRI ready</div>
        <div className="text-xs text-muted-foreground">Your personalised roadmap awaits</div>
      </div>
    </div>
  );
}

function EmptyRing() {
  return (
    <div className="glass floating relative flex w-full flex-col items-center gap-3 rounded-3xl p-6 lg:w-64">
      <div className="relative h-32 w-32">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          <circle cx="50" cy="50" r="42" strokeWidth="10" className="fill-none stroke-white/70" />
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <div className="text-center">
            <div className="font-display text-2xl font-extrabold tabular-nums text-muted-foreground">
              —
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              No data yet
            </div>
          </div>
        </div>
      </div>
      <div className="text-center">
        <div className="text-sm font-bold">Take the diagnostic</div>
        <div className="text-xs text-muted-foreground">Unlock your Learning MRI</div>
      </div>
    </div>
  );
}

function QuickCard({
  to,
  icon: Icon,
  title,
  desc,
}: {
  to: "/queue" | "/diagnostic" | "/pulse";
  icon: typeof Target;
  title: string;
  desc: string;
}) {
  return (
    <Link
      to={to}
      className="glass floating group flex items-center gap-3 rounded-2xl p-4 transition-all hover:-translate-y-0.5"
    >
      <span
        className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white shadow-md"
        style={{ background: "var(--gradient-hero)" }}
      >
        <Icon className="h-5 w-5" strokeWidth={2.5} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="font-display text-sm font-bold">{title}</div>
        <div className="truncate text-xs text-muted-foreground">{desc}</div>
      </div>
      <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}
