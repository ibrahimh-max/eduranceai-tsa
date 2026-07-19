import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  GraduationCap,
  Loader2,
  PlayCircle,
  Sparkles,
  Target,
} from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { DoubtBox } from "@/modules/teaching/components/DoubtBox";
import {
  loadDiagnosticAnalysis,
  type DiagnosticAnalysis,
} from "@/modules/diagnostic/analysis";
import { learningPlanService } from "@/modules/learning-plan/service";
import {
  buildLearningQueue,
  findQueueItem,
  firstOpenQueueItem,
  type QueueItem,
} from "@/modules/learning-plan/queue";

export const Route = createFileRoute("/teaching")({
  validateSearch: (search: Record<string, unknown>) => ({
    lecture: typeof search.lecture === "string" ? search.lecture : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Teaching — Edurance" },
      {
        name: "description",
        content:
          "Your personalised learning workspace — video, notes, AI doubt box, reflection and assessment.",
      },
    ],
  }),
  component: () => (
    <AuthGuard>
      <TeachingPage />
    </AuthGuard>
  ),
});

function TeachingPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [analysis, setAnalysis] = useState<DiagnosticAnalysis | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const saved = await learningPlanService.latest();
        if (!cancelled && saved) {
          setAnalysis(saved.analysis);
          setReady(true);
          return;
        }
      } catch {
        /* fall through */
      }
      const local = loadDiagnosticAnalysis();
      if (!cancelled) {
        if (!local) {
          navigate({ to: "/diagnostic" });
          return;
        }
        setAnalysis(local);
        setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  const item = useMemo<QueueItem | null>(() => {
    if (!analysis) return null;
    if (search.lecture) {
      return findQueueItem(analysis, search.lecture) ?? firstOpenQueueItem(analysis);
    }
    return firstOpenQueueItem(analysis);
  }, [analysis, search.lecture]);

  // Ensure URL always reflects the resolved lesson so the Teaching Screen
  // opens directly to the assigned lesson (no picker screen).
  useEffect(() => {
    if (item && search.lecture !== item.id) {
      navigate({ to: "/teaching", search: { lecture: item.id }, replace: true });
    }
  }, [item, search.lecture, navigate]);

  if (!ready || !analysis) {
    return (
      <AppLayout>
        <div className="grid min-h-[60vh] place-items-center">
          <div className="glass flex flex-col items-center gap-3 rounded-3xl p-8">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <div className="text-sm font-semibold">Loading your lesson…</div>
          </div>
        </div>
      </AppLayout>
    );
  }

  if (!item) {
    return (
      <AppLayout>
        <div className="grid min-h-[60vh] place-items-center">
          <div className="glass flex max-w-md flex-col items-center gap-3 rounded-3xl p-8 text-center">
            <Sparkles className="h-8 w-8 text-primary" />
            <div className="font-display text-xl font-extrabold">No lessons queued</div>
            <p className="text-sm text-muted-foreground">
              Your diagnostic didn't surface any weak concepts. Head back to your learning plan.
            </p>
            <Link
              to="/queue"
              className="mt-2 rounded-xl bg-foreground px-4 py-2 text-sm font-bold text-white"
            >
              Back to Learning Plan
            </Link>
          </div>
        </div>
      </AppLayout>
    );
  }

  return <LessonView item={item} />;
}

function LessonView({ item }: { item: QueueItem }) {
  const [reflection, setReflection] = useState("");

  return (
    <AppLayout>
      <div className="animate-fade-in flex flex-col gap-6">
        {/* Header */}
        <header className="glass flex flex-col gap-3 rounded-3xl p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="min-w-0">
            <Link
              to="/queue"
              className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Learning Plan
            </Link>
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-primary">
              <GraduationCap className="h-3 w-3" />
              {item.subject} · {item.concept}
            </div>
            <h1 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">
              {item.title}
            </h1>
          </div>
          {!item.comingSoon && (
            <Link
              to="/assessment"
              search={{ concept: item.id }}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-bold text-primary-foreground shadow-md transition-transform hover:scale-[1.02]"
              style={{ background: "var(--gradient-button)" }}
            >
              Start Assessment
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </header>

        {item.comingSoon ? (
          <ComingSoonBanner concept={item.concept} />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_420px]">
            {/* LEFT: lesson content */}
            <div className="flex flex-col gap-5">
              {/* Video */}
              <section className="glass overflow-hidden rounded-3xl">
                <div className="aspect-video w-full bg-black">
                  <iframe
                    key={item.videoUrl}
                    src={item.videoUrl}
                    title={item.title}
                    className="h-full w-full"
                    frameBorder={0}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              </section>

              {/* Notes */}
              <section className="glass rounded-3xl p-5 sm:p-6">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-primary">
                  <BookOpen className="h-3.5 w-3.5" />
                  Lesson Notes
                </div>
                <ul className="mt-3 space-y-2">
                  {item.notes.map((n, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-3 rounded-2xl bg-white/70 px-3 py-2 text-sm leading-relaxed text-foreground/90 shadow-sm"
                    >
                      <span
                        className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold text-primary-foreground"
                        style={{ background: "var(--gradient-button)" }}
                      >
                        {i + 1}
                      </span>
                      <span>{n}</span>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Reflection */}
              <section className="glass rounded-3xl p-5 sm:p-6">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-primary">
                  <Target className="h-3.5 w-3.5" />
                  Reflection
                </div>
                <p className="mt-2 text-sm font-semibold text-foreground/80">
                  {item.reflectionPrompt}
                </p>
                <textarea
                  value={reflection}
                  onChange={(e) => setReflection(e.target.value)}
                  rows={3}
                  placeholder="Write your reflection in your own words…"
                  className="mt-3 w-full resize-none rounded-2xl border border-border/60 bg-white/80 px-3 py-2 text-sm outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/20"
                />
                <div className="mt-3 flex justify-end">
                  <Link
                    to="/assessment"
                    search={{ concept: item.id }}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-bold text-primary-foreground shadow-md transition-transform hover:scale-[1.02]"
                    style={{ background: "var(--gradient-button)" }}
                  >
                    Take Assessment
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </section>
            </div>

            {/* RIGHT: DoubtBox */}
            <aside className="glass overflow-hidden rounded-3xl lg:sticky lg:top-24 lg:self-start">
              <DoubtBox
                lessonTitle={item.title}
                subject={item.subject}
                concept={item.concept}
                notes={item.notes}
              />
            </aside>
          </div>
        )}
      </div>
    </AppLayout>
  );
}

function ComingSoonBanner({ concept }: { concept: string }) {
  return (
    <div className="glass flex flex-col items-center gap-4 rounded-3xl p-10 text-center">
      <div
        className="grid h-14 w-14 place-items-center rounded-2xl text-primary-foreground shadow-md"
        style={{ background: "var(--gradient-button)" }}
      >
        <PlayCircle className="h-7 w-7" />
      </div>
      <h2 className="font-display text-2xl font-extrabold">
        Coming Soon – Interactive Mathematics Learning
      </h2>
      <p className="max-w-md text-sm text-muted-foreground">
        We're building an interactive, step-by-step experience for{" "}
        <span className="font-semibold text-foreground/80">{concept}</span>. Check back soon!
      </p>
      <button
        disabled
        aria-disabled="true"
        className="cursor-not-allowed rounded-2xl bg-muted px-5 py-2.5 text-sm font-bold text-muted-foreground opacity-70"
      >
        Lesson unavailable
      </button>
      <Link
        to="/queue"
        className="text-xs font-semibold text-primary hover:underline"
      >
        Back to Learning Plan
      </Link>
    </div>
  );
}

// Export unused import guard-free — the queue module is used above.
void buildLearningQueue;
