import { createFileRoute, Link } from "@tanstack/react-router";
import { Search, Map, TrendingUp, ArrowRight, CheckCircle2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export const Route = createFileRoute("/welcome")({
  head: () => ({
    meta: [
      { title: "Edurance — Diagnose. Learn. Improve." },
      {
        name: "description",
        content:
          "Edurance helps parents diagnose learning gaps and guide their child through personalized remediation.",
      },
    ],
  }),
  component: Welcome,
});

const HOOKS = [
  "Your child's marks are dropping. Is it the topic — or something taught two years ago that never quite stuck?",
  "Find the exact concept holding your child back — before this year's exams do it for you.",
  "We don't just tell you the score. We tell you why — and exactly what to fix first.",
  "In 15 minutes, know precisely where your child stands — and what's actually holding them back.",
];

const STEPS = [
  {
    icon: Search,
    title: "Diagnose",
    body: "A 15-minute test that doesn't just check this year's syllabus — it finds gaps from grades ago that are quietly holding your child back now.",
  },
  {
    icon: Map,
    title: "Learn",
    body: "A personalised roadmap built on what the diagnostic actually found. No generic playlists — every concept is there because your child's data said so.",
  },
  {
    icon: TrendingUp,
    title: "Improve",
    body: "Retested, tracked, and reported back to you in plain language. You'll see exactly what changed and why.",
  },
];

const PROOF_POINTS = [
  "Built for CBSE & SSC, Grades 6–10",
  "Diagnoses concepts, not just subjects",
  "Free diagnostic — no card required",
  "Report you can actually understand",
];

/** Reveals children with a fade-up once they scroll into view — avoids the
 * "everything fades in on mount" look. */
function useReveal<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return { ref, shown };
}

function Welcome() {
  const [hookIndex, setHookIndex] = useState(0);
  const [isVisible, setIsVisible] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const problem = useReveal<HTMLDivElement>();
  const steps = useReveal<HTMLDivElement>();
  const cta = useReveal<HTMLDivElement>();

  useEffect(() => {
    setIsVisible(true);
    const interval = setInterval(() => {
      setHookIndex((i) => (i + 1) % HOOKS.length);
    }, 4500);
    return () => clearInterval(interval);
  }, []);

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x, y });
  };

  return (
    <div className="min-h-screen overflow-x-hidden">
      {/* subtle paper-grain texture so surfaces don't read as flat/glassy-generic */}
      <div
        className="pointer-events-none fixed inset-0 -z-10 opacity-[0.035] mix-blend-multiply"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
        }}
      />

      {/* NAV */}
      <header className="sticky top-0 z-40 border-b border-black/[0.04] bg-white/75 backdrop-blur-xl transition-all">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6 sm:py-3.5">
          <Link to="/welcome" className="group flex items-center gap-2">
            <div
              className="grid h-8 w-8 place-items-center rounded-xl text-[13px] font-extrabold text-primary-foreground shadow-md transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105 sm:h-9 sm:w-9 sm:rounded-2xl sm:text-[15px]"
              style={{ background: "var(--gradient-mint)" }}
            >
              E
            </div>
            <span className="font-display text-[15px] font-extrabold tracking-tight text-foreground sm:text-[17px]">
              Edurance
            </span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              to="/login"
              className="hidden text-sm font-semibold text-muted-foreground transition-colors duration-200 hover:text-foreground sm:inline-block"
            >
              Login
            </Link>
            <Link
              to="/signup"
              className="inline-flex items-center justify-center rounded-full px-4 py-2 font-display text-[13px] font-bold text-primary-foreground shadow-md transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98] sm:px-5 sm:py-2.5 sm:text-sm"
              style={{ background: "var(--gradient-button)" }}
            >
              <span className="sm:hidden">Start free</span>
              <span className="hidden sm:inline">Start free diagnostic</span>
            </Link>
          </div>
        </div>
      </header>

      {/* HERO */}
      <section
        className="relative px-4 pb-12 pt-10 sm:px-6 sm:pb-24 sm:pt-20"
        onMouseMove={handleHeroMouseMove}
      >
        {/* soft animated glow, now drifting slightly with the cursor */}
        <div
          className="pointer-events-none absolute left-1/2 top-0 -z-10 h-[320px] w-[500px] -translate-x-1/2 rounded-full opacity-40 blur-3xl transition-transform duration-500 ease-out sm:h-[520px] sm:w-[900px] sm:opacity-50"
          style={{
            background:
              "radial-gradient(circle, color-mix(in oklab, var(--mint) 22%, transparent) 0%, transparent 70%)",
            transform: `translate(calc(-50% + ${tilt.x * 30}px), ${tilt.y * 20}px)`,
          }}
        />
        {/* second, slower blob for depth */}
        <div
          className="pointer-events-none absolute right-[8%] top-8 -z-10 hidden h-64 w-64 rounded-full opacity-40 blur-3xl animate-float-slow sm:block"
          style={{
            background:
              "radial-gradient(circle, color-mix(in oklab, var(--lime) 30%, transparent) 0%, transparent 70%)",
          }}
        />

        <div
          className={`mx-auto max-w-3xl text-center transition-all duration-700 ${
            isVisible ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
          }`}
        >
          <div className="inline-flex -rotate-1 items-center gap-1.5 rounded-full border border-dashed border-primary/30 bg-white/80 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-primary shadow-sm backdrop-blur-sm transition-transform duration-300 hover:rotate-0 sm:px-3.5 sm:py-1.5 sm:text-[11px]">
            Diagnose · Learn · Improve
          </div>

          <h1 className="relative mt-5 font-display text-[1.75rem] font-extrabold leading-[1.15] tracking-tight text-foreground sm:mt-7 sm:text-[3.6rem] sm:leading-[1.08]">
            Most report cards
            <br />
            <span className="relative inline-block">
              can&apos;t tell you this.
              {/* hand-drawn underline accent, drawn in on load */}
              <svg
                viewBox="0 0 320 18"
                className="pointer-events-none absolute -bottom-1 left-0 h-2.5 w-full text-primary sm:-bottom-3 sm:h-3"
                preserveAspectRatio="none"
              >
                <path
                  d="M2 12.5C55 4 120 3 160 9C205 15.5 265 5 318 10"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="4"
                  strokeLinecap="round"
                  className="edu-draw-path"
                  style={{ opacity: 0.55 }}
                />
              </svg>
            </span>
          </h1>

          {/* Rotating hooks with smooth crossfade */}
          <div className="relative mx-auto mt-6 min-h-[100px] max-w-xl px-1 sm:mt-8 sm:min-h-[80px]">
            {HOOKS.map((hook, i) => (
              <p
                key={i}
                className={`absolute inset-x-0 text-[15px] font-medium leading-relaxed text-muted-foreground transition-all duration-700 sm:text-xl ${
                  i === hookIndex
                    ? "translate-y-0 opacity-100"
                    : "pointer-events-none translate-y-3 opacity-0"
                }`}
              >
                {hook}
              </p>
            ))}
            {/* progress dots for the rotating hooks — a small human touch instead of an invisible timer */}
            <div className="absolute -bottom-2 left-1/2 flex -translate-x-1/2 gap-1.5">
              {HOOKS.map((_, i) => (
                <span
                  key={i}
                  className={`h-1.5 rounded-full transition-all duration-500 ${
                    i === hookIndex ? "w-5 bg-primary" : "w-1.5 bg-primary/20"
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-center gap-2.5 sm:mt-12 sm:flex-row sm:gap-3">
            <Link
              to="/signup"
              className="group relative inline-flex w-full items-center justify-center gap-2 overflow-hidden rounded-2xl px-5 py-3 font-display text-[14px] font-bold text-primary-foreground shadow-lg transition-all duration-300 hover:-translate-y-1 hover:shadow-xl active:scale-[0.98] sm:w-auto sm:px-7 sm:py-3.5 sm:text-[15px]"
              style={{ background: "var(--gradient-button)" }}
            >
              <span className="relative z-10">Start my child&apos;s free diagnostic</span>
              <ArrowRight className="relative z-10 h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>

            <Link
              to="/login"
              className="inline-flex w-full items-center justify-center rounded-2xl border border-black/10 bg-white/90 px-5 py-3 font-display text-[14px] font-bold text-foreground shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-primary/25 hover:shadow-md active:scale-[0.98] sm:w-auto sm:px-7 sm:py-3.5 sm:text-[15px]"
            >
              Login
            </Link>
          </div>

          <p className="mt-3 text-[12px] font-medium text-muted-foreground sm:mt-4 sm:text-[13px]">
            Takes 15 minutes · No credit card · Just answers
          </p>
        </div>

        {/* Proof strip — continuous marquee instead of a static centered row */}
        <div
          className={`group relative mx-auto mt-10 max-w-4xl overflow-hidden transition-all delay-200 duration-700 sm:mt-16 ${
            isVisible ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
          }`}
        >
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 bg-gradient-to-r from-background to-transparent sm:w-16" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-6 bg-gradient-to-l from-background to-transparent sm:w-16" />
          <div className="flex w-max gap-x-5 [animation:marquee_26s_linear_infinite] group-hover:[animation-play-state:paused] sm:gap-x-8">
            {[...PROOF_POINTS, ...PROOF_POINTS].map((point, i) => (
              <div
                key={`${point}-${i}`}
                className="flex shrink-0 items-center gap-1.5 text-[11px] font-semibold text-muted-foreground sm:gap-2 sm:text-[13px]"
              >
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0 text-primary sm:h-4 sm:w-4"
                  strokeWidth={2.5}
                />
                {point}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PROBLEM SECTION */}
      <section className="px-4 py-8 sm:px-6 sm:py-14">
        <div
          ref={problem.ref}
          className={`relative mx-auto max-w-4xl rounded-[22px] border border-black/[0.04] bg-white/70 p-6 text-center shadow-sm backdrop-blur-sm transition-all duration-700 hover:shadow-md sm:rounded-[32px] sm:p-12 ${
            problem.shown ? "translate-y-0 rotate-0 opacity-100" : "translate-y-8 -rotate-1 opacity-0"
          }`}
        >
          {/* oversized decorative quote mark — breaks the perfectly symmetric card */}
          <span
            className="font-display absolute left-3 top-0.5 select-none text-5xl font-black leading-none text-primary/10 sm:left-6 sm:top-2 sm:text-8xl"
            aria-hidden="true"
          >
            &ldquo;
          </span>

          <h2 className="relative font-display text-[1.35rem] font-extrabold leading-snug tracking-tight text-foreground sm:text-3xl">
            &quot;Good, but not urgent&quot; isn&apos;t a school problem.
            <br className="hidden sm:block" />
            It&apos;s a visibility problem.
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-[13.5px] leading-relaxed text-muted-foreground sm:mt-5 sm:text-base">
            A child struggling in Grade 8 Maths usually isn&apos;t struggling with
            Grade 8 Maths. The real gap is often two grades back — never
            caught, never fixed, quietly compounding every year since. Edurance
            finds that gap first, then builds the plan around it.
          </p>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="px-4 py-10 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-5xl">
          <div className="text-center">
            <p className="text-[10px] font-bold uppercase tracking-wider text-primary sm:text-[11px]">
              How it works
            </p>
            <h2 className="mt-2 font-display text-[1.55rem] font-extrabold tracking-tight text-foreground sm:text-4xl">
              Three steps. One clear picture.
            </h2>
          </div>

          <div ref={steps.ref} className="relative mt-10 sm:mt-16">
            {/* connecting path — a hand-drawn feeling line linking the three steps, desktop only */}
            <svg
              className="pointer-events-none absolute left-0 top-[54px] hidden h-px w-full sm:block"
              viewBox="0 0 100 1"
              preserveAspectRatio="none"
            >
              <line
                x1="16"
                y1="0.5"
                x2="84"
                y2="0.5"
                stroke="currentColor"
                strokeWidth="0.3"
                strokeDasharray="1.2 2"
                className="text-primary/25"
              />
            </svg>

            <div className="grid gap-4 sm:grid-cols-3 sm:gap-6">
              {STEPS.map((step, index) => {
                const Icon = step.icon;
                const liftOffset = index === 1 ? "sm:-translate-y-2" : "";
                return (
                  <div
                    key={step.title}
                    className={`group relative overflow-hidden rounded-[20px] border border-black/[0.04] bg-white/80 p-5 shadow-sm transition-all duration-500 hover:-translate-y-2 hover:shadow-lg sm:rounded-[28px] sm:p-7 ${liftOffset} ${
                      steps.shown
                        ? "translate-y-0 opacity-100"
                        : "translate-y-8 opacity-0"
                    }`}
                    style={{
                      transitionDelay: steps.shown ? `${index * 120}ms` : "0ms",
                    }}
                  >
                    {/* soft hover glow */}
                    <div
                      className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
                      style={{
                        background:
                          "radial-gradient(circle at 30% 20%, color-mix(in oklab, var(--mint) 12%, transparent), transparent 60%)",
                      }}
                    />

                    {/* ghost index number tucked in the corner — a quieter, more editorial touch than a numbered badge */}
                    <span
                      className="font-display pointer-events-none absolute -right-1 -top-3 select-none text-[64px] font-black leading-none text-primary/[0.06] transition-colors duration-500 group-hover:text-primary/[0.1]"
                      aria-hidden="true"
                    >
                      {String(index + 1).padStart(2, "0")}
                    </span>

                    <div
                      className="relative grid h-11 w-11 place-items-center rounded-2xl text-primary-foreground shadow-sm transition-transform duration-400 group-hover:scale-110 group-hover:rotate-3"
                      style={{ background: "var(--gradient-mint)" }}
                    >
                      <Icon className="h-5 w-5" strokeWidth={2.25} />
                    </div>

                    <h3 className="relative mt-5 font-display text-lg font-extrabold tracking-tight text-foreground">
                      {step.title}
                    </h3>
                    <p className="relative mt-2.5 text-[14px] leading-relaxed text-muted-foreground">
                      {step.body}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="px-4 pb-14 pt-2 sm:px-6 sm:pb-28 sm:pt-4">
        <div
          ref={cta.ref}
          className={`group relative mx-auto max-w-3xl overflow-hidden rounded-[22px] p-7 text-center shadow-xl transition-all duration-700 hover:shadow-2xl sm:rounded-[32px] sm:p-12 ${
            cta.shown ? "scale-100 opacity-100" : "scale-[0.97] opacity-0"
          }`}
          style={{ background: "var(--gradient-mint)" }}
        >
          {/* subtle moving shine */}
          <div className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-1000 group-hover:translate-x-full" />
          {/* two loosely-placed decorative rings, an imperfect touch rather than a perfectly centered glow */}
          <div className="pointer-events-none absolute -left-8 -top-8 h-24 w-24 rounded-full border border-white/20" />
          <div className="pointer-events-none absolute -bottom-10 -right-6 h-32 w-32 rounded-full border border-white/15" />

          <h2 className="relative font-display text-[1.35rem] font-extrabold tracking-tight text-primary-foreground sm:text-3xl">
            Know exactly where your child stands.
          </h2>
          <p className="relative mx-auto mt-3 max-w-xl text-[13px] leading-relaxed text-primary-foreground/90 sm:mt-3.5 sm:text-base">
            Free diagnostic, plain-language report, a roadmap that actually
            explains itself. Fifteen minutes to a clearer picture than a full
            term of report cards.
          </p>
          <Link
            to="/signup"
            className="relative mt-5 inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 font-display text-[14px] font-bold text-foreground shadow-lg transition-all duration-300 hover:-translate-y-1 hover:shadow-xl active:scale-[0.98] sm:mt-7 sm:px-7 sm:py-3.5 sm:text-[15px]"
          >
            Start free diagnostic
            <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
          </Link>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-black/[0.04] px-4 py-5 sm:px-6 sm:py-7">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2.5 sm:flex-row sm:gap-3.5">
          <div className="flex items-center gap-2">
            <div
              className="grid h-6 w-6 place-items-center rounded-lg text-[10px] font-extrabold text-primary-foreground sm:h-7 sm:w-7 sm:rounded-xl sm:text-xs"
              style={{ background: "var(--gradient-mint)" }}
            >
              E
            </div>
            <span className="font-display text-[13px] font-bold text-foreground sm:text-sm">
              Edurance
            </span>
          </div>
          <p className="text-center text-[11px] text-muted-foreground sm:text-left sm:text-[12px]">
            Learn · Play · Grow — built for CBSE & SSC, Grades 6–10
          </p>
        </div>
      </footer>
    </div>
  );
}
