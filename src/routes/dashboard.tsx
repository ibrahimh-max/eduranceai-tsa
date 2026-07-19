import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { useEffect, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import {
  Trophy,
  Flame,
  Coins,
  Sparkles,
  ChevronRight,
  Stethoscope,
  GraduationCap,
  ClipboardCheck,
  Target,
  Play,
  ArrowRight,
} from "lucide-react";
import { session, useSession } from "@/modules/auth/session";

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
  component: () => (<AuthGuard><Dashboard /></AuthGuard>),
});

function Dashboard() {
  const navigate = useNavigate();
  const s = useSession();

  useEffect(() => {
    if (!s.user) {
      navigate({ to: "/welcome", replace: true });
      return;
    }
    if (s.hydrating) return;
    if (!s.onboardingComplete)
      navigate({ to: "/onboarding/board", replace: true });
  }, [navigate, s.user, s.hydrating, s.onboardingComplete]);

  // Do not render dashboard content until we've confirmed this auth user
  // actually has a saved profile. Prevents flashing another user's data or
  // mock defaults while the DB lookup is in flight.
  if (s.hydrating || !s.onboardingComplete || !s.onboarding.profile) return null;

  const profile = s.onboarding.profile;
  const studentName = profile.name;
  const board = profile.board;
  const grade = profile.grade;
  const avatar = profile.avatar ?? "🦊";


  const overallProgress = 32; // placeholder
  const weeklyGoal = 45; // placeholder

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
              <div className="inline-flex w-fit items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-primary shadow-sm">
                <Sparkles className="h-3.5 w-3.5" />
                Hi {studentName}
              </div>
              <h1 className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-foreground sm:text-5xl lg:text-6xl">
                Welcome back,{" "}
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
                  Grade {grade}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-3 py-1 shadow-sm">
                  {board}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap gap-2">
                <HeroStat icon={Trophy} label="XP" value="1,240" tint="var(--xp)" />
                <HeroStat icon={Flame} label="Streak" value="7 days" tint="var(--streak)" />
                <HeroStat icon={Coins} label="Coins" value="320" tint="var(--coin)" />
              </div>

              <div className="mt-3 flex flex-wrap gap-3">
                <Link
                  to="/queue"
                  className="inline-flex items-center gap-2 rounded-2xl px-5 py-3 font-display text-sm font-bold text-primary-foreground shadow-lg transition-all hover:-translate-y-0.5"
                  style={{ background: "var(--gradient-button)" }}
                >
                  <Play className="h-4 w-4" />
                  Continue Learning
                </Link>
                <Link
                  to="/diagnostic"
                  className="inline-flex items-center gap-2 rounded-2xl border-2 border-white/70 bg-white/70 px-5 py-3 font-display text-sm font-bold text-foreground transition-all hover:-translate-y-0.5 hover:border-primary/40"
                >
                  <Stethoscope className="h-4 w-4" />
                  Start Diagnostic
                </Link>
              </div>
            </div>

            {/* Ring stat card */}
            <div className="glass floating relative flex w-full flex-col items-center gap-3 rounded-3xl p-6 lg:w-64">
              <div className="relative h-32 w-32">
                <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                  <circle cx="50" cy="50" r="42" strokeWidth="10" className="fill-none stroke-white/70" />
                  <circle
                    cx="50" cy="50" r="42" strokeWidth="10" strokeLinecap="round"
                    className="fill-none"
                    stroke="url(#dashRingGrad)"
                    strokeDasharray={`${(weeklyGoal / 100) * 264} 264`}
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
                    <div className="font-display text-3xl font-extrabold tabular-nums">
                      {weeklyGoal}%
                    </div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Weekly goal
                    </div>
                  </div>
                </div>
              </div>
              <div className="text-center">
                <div className="text-sm font-bold">Keep it up!</div>
                <div className="text-xs text-muted-foreground">
                  2 lessons to hit this week's goal
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* PROGRESS */}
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
                width: `${overallProgress}%`,
                background: "var(--gradient-button)",
              }}
            />
          </div>
          <div className="mt-2 flex justify-between text-xs font-semibold text-muted-foreground">
            <span>{overallProgress}% complete</span>
            <span>Recent: Measurement of Time and Motion</span>
          </div>
        </section>

        {/* QUICK ACCESS */}
        <section>
          <div className="mb-4 px-1">
            <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
              Quick access
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
              Jump back in
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <QuickCard
              to="/queue"
              icon={Target}
              title="Learning Roadmap"
              desc="See your full journey"
            />
            <QuickCard
              to="/diagnostic"
              icon={Stethoscope}
              title="Diagnostic"
              desc="Find learning gaps"
            />
            <QuickCard
              to="/teaching"
              icon={GraduationCap}
              title="Teaching"
              desc="Interactive lessons"
            />
            <QuickCard
              to="/assessment"
              icon={ClipboardCheck}
              title="Assessment"
              desc="Prove your mastery"
            />
          </div>
        </section>
      </div>
    </AppLayout>
  );
}

function HeroStat({
  icon: Icon,
  label,
  value,
  tint,
}: {
  icon: typeof Trophy;
  label: string;
  value: string;
  tint: string;
}) {
  return (
    <div className="glass flex items-center gap-2 rounded-full px-3 py-1.5 shadow-sm">
      <span
        className="grid h-6 w-6 place-items-center rounded-full text-white"
        style={{ backgroundColor: tint }}
      >
        <Icon className="h-3.5 w-3.5" strokeWidth={2.75} />
      </span>
      <span className="text-xs font-bold">
        {value}
        <span className="ml-1 text-[10px] font-semibold text-muted-foreground">
          {label}
        </span>
      </span>
    </div>
  );
}

function QuickCard({
  to,
  icon: Icon,
  title,
  desc,
}: {
  to: "/queue" | "/diagnostic" | "/teaching" | "/assessment";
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
