import { createFileRoute, Link } from "@tanstack/react-router";
import { AppLayout } from "@/components/AppLayout";
import { GraduationCap, ArrowRight, Sparkles, PlayCircle } from "lucide-react";

export const Route = createFileRoute("/teaching")({
  head: () => ({
    meta: [
      { title: "Teaching — Edurance" },
      {
        name: "description",
        content: "Interactive lesson explained the fun way.",
      },
    ],
  }),
  component: TeachingPage,
});

function TeachingPage() {
  return (
    <AppLayout>
      <div className="flex flex-col gap-6">
        <div className="glass rounded-3xl p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div
              className="grid h-12 w-12 place-items-center rounded-2xl text-white shadow-md"
              style={{ background: "var(--gradient-plant)" }}
            >
              <GraduationCap className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Step 2 of 3
              </p>
              <h1 className="text-2xl font-bold sm:text-3xl">
                Measurement of Time and Motion
              </h1>
            </div>
          </div>
        </div>

        <div
          className="relative h-56 overflow-hidden rounded-3xl sm:h-72"
          style={{ background: "var(--gradient-time)" }}
          aria-label="Background Placeholder"
        >
          <div className="absolute inset-0 grid place-items-center">
            <div className="glass flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold uppercase tracking-wider">
              <Sparkles className="h-4 w-4" />
              Background Placeholder
            </div>
          </div>
          <button
            className="absolute inset-0 m-auto grid h-20 w-20 place-items-center rounded-full bg-white/90 text-primary shadow-2xl transition-transform hover:scale-110"
            aria-label="Play lesson video"
          >
            <PlayCircle className="h-12 w-12" strokeWidth={2} />
          </button>
        </div>

        <div className="glass rounded-3xl p-6 sm:p-8">
          <h2 className="text-xl font-bold sm:text-2xl">What you&apos;ll learn</h2>
          <ul className="mt-4 flex flex-col gap-3 text-sm text-foreground/80 sm:text-base">
            {[
              "How we measure time with clocks and stopwatches",
              "The difference between speed and velocity",
              "Real-world examples of motion around us",
              "Fun experiments you can try at home",
            ].map((item) => (
              <li key={item} className="flex items-start gap-3">
                <span
                  className="mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-full text-white"
                  style={{ background: "var(--gradient-button)" }}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex justify-end">
          <Link
            to="/assessment"
            className="inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-white shadow-lg transition-transform hover:scale-[1.02]"
            style={{ background: "var(--gradient-button)" }}
          >
            Take Assessment
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </AppLayout>
  );
}
