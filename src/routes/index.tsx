import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { AppLayout } from "@/components/AppLayout";
import { LessonCard } from "@/components/LessonCard";
import { Trophy, Flame, Coins, Sparkles, ChevronRight } from "lucide-react";
import { session } from "@/modules/auth/session";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Edurance — Learn, Play, Grow" },
      {
        name: "description",
        content:
          "A colorful, AI-powered learning adventure for Grade 7 students. Explore science topics with interactive lessons.",
      },
      { property: "og:title", content: "Edurance — Learn, Play, Grow" },
      {
        property: "og:description",
        content: "AI-powered EdTech for curious Grade 7 minds.",
      },
    ],
  }),
  component: Index,
});

function Index() {
  const navigate = useNavigate();
  useEffect(() => {
    const s = session.get();
    if (!s.user) navigate({ to: "/welcome" });
    else if (!s.onboardingComplete) navigate({ to: "/onboarding/board" });
  }, [navigate]);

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
                Hi Aarav
              </div>
              <h1 className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-foreground sm:text-5xl lg:text-6xl">
                Ready for today&apos;s{" "}
                <span
                  className="bg-clip-text text-transparent"
                  style={{ backgroundImage: "var(--gradient-hero)" }}
                >
                  adventure?
                </span>
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                Pick a lesson to keep your <b className="text-foreground">7-day streak</b> alive.
                Earn XP, unlock coins, and level up your science powers.
              </p>

              <div className="mt-2 flex flex-wrap gap-2">
                <HeroStat icon={Trophy} label="XP" value="1,240" tint="var(--xp)" />
                <HeroStat icon={Flame} label="Streak" value="7 days" tint="var(--streak)" />
                <HeroStat icon={Coins} label="Coins" value="320" tint="var(--coin)" />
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
                    stroke="url(#ringGrad)"
                    strokeDasharray={`${0.45 * 264} 264`}
                    style={{ transition: "stroke-dasharray 1s ease" }}
                  />
                  <defs>
                    <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#2dd4a8" />
                      <stop offset="100%" stopColor="#73ffb8" />
                    </linearGradient>
                  </defs>
                </svg>
                <div className="absolute inset-0 grid place-items-center">
                  <div className="text-center">
                    <div className="font-display text-3xl font-extrabold tabular-nums">45%</div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      Week goal
                    </div>
                  </div>
                </div>
              </div>
              <div className="text-center">
                <div className="text-sm font-bold">You&apos;re doing great!</div>
                <div className="text-xs text-muted-foreground">2 lessons to hit this week&apos;s goal</div>
              </div>
            </div>
          </div>
        </section>

        {/* LESSONS */}
        <section>
          <div className="mb-4 flex items-end justify-between px-1">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
                Continue learning
              </div>
              <h2 className="mt-1 font-display text-2xl font-bold text-foreground sm:text-3xl">
                Your lessons
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-3 py-1 text-xs font-bold text-muted-foreground shadow-sm">
              2 topics <ChevronRight className="h-3 w-3" />
            </span>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <LessonCard
              title="Measurement of Time and Motion"
              description="Discover how we measure seconds, speed, and motion in the world around us."
              progress={35}
              gradient="time"
              badge="Physics"
            />
            <LessonCard
              title="Life Processes in Plants"
              description="Explore photosynthesis, respiration, and how plants grow and thrive."
              progress={10}
              gradient="plant"
              badge="Biology"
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
