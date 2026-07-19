import { createFileRoute, Link, useNavigate, redirect } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  GraduationCap,
  Loader2,
  Sparkles,
  Trophy,
} from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { DoubtBox } from "@/modules/teaching/components/DoubtBox";
import { LessonPlayer } from "@/modules/teaching/components/LessonPlayer";
import {
  loadDiagnosticAnalysis,
  type DiagnosticAnalysis,
} from "@/modules/diagnostic/analysis";
import { learningPlanService } from "@/modules/learning-plan/service";
import {
  buildSubjectPlan,
  findSubjectItem,
  type SubjectPlan,
  type SubjectQueueItem,
} from "@/modules/learning-plan/subject-plan";
import { learningProgress } from "@/modules/learning/storage";
import { session } from "@/modules/auth/session";
import { generateLesson, type GeneratedLesson } from "@/lib/lesson.functions";
import type { DiagnosticSubject } from "@/data/diagnostics";

const VALID: DiagnosticSubject[] = ["science", "social", "maths"];

export const Route = createFileRoute("/teaching")({
  beforeLoad: () => { throw redirect({ to: "/dashboard" }); },
  validateSearch: (search: Record<string, unknown>) => ({
    lecture: typeof search.lecture === "string" ? search.lecture : undefined,
    subject:
      typeof search.subject === "string" && VALID.includes(search.subject as DiagnosticSubject)
        ? (search.subject as DiagnosticSubject)
        : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Teaching — Edurance" },
      {
        name: "description",
        content:
          "Your AI teacher — a personalised lesson generated live, with a doubt box and roadmap.",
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

  const resolved = useMemo(() => {
    if (!analysis) return null;
    // Determine subject first.
    const subject: DiagnosticSubject | null = (() => {
      if (search.subject) return search.subject;
      // Derive from lecture id (format `${subjectId}-...`).
      if (search.lecture) {
        const prefix = search.lecture.split("-")[0];
        if (VALID.includes(prefix as DiagnosticSubject)) return prefix as DiagnosticSubject;
      }
      // Fallback: first subject with weak concepts (not maths).
      const first = analysis.subjects.find((s) => s.subject !== "maths" && s.weak.length > 0);
      return first?.subject ?? null;
    })();
    if (!subject) return null;
    const plan = buildSubjectPlan(analysis, subject);
    const item = search.lecture
      ? findSubjectItem(analysis, subject, search.lecture) ?? plan.currentItem
      : plan.currentItem;
    return { subject, plan, item };
  }, [analysis, search.lecture, search.subject]);

  // Redirect maths to coming soon roadmap; ensure URL reflects lesson id.
  useEffect(() => {
    if (!resolved) return;
    if (resolved.subject === "maths") {
      navigate({ to: "/learn/$subject", params: { subject: "maths" }, replace: true });
      return;
    }
    if (!resolved.item) return;
    if (search.lecture !== resolved.item.id || search.subject !== resolved.subject) {
      navigate({
        to: "/teaching",
        search: { lecture: resolved.item.id, subject: resolved.subject },
        replace: true,
      });
    }
  }, [resolved, search.lecture, search.subject, navigate]);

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

  if (!resolved || !resolved.item) {
    return (
      <AppLayout>
        <div className="grid min-h-[60vh] place-items-center">
          <div className="glass flex max-w-md flex-col items-center gap-3 rounded-3xl p-8 text-center">
            <Sparkles className="h-8 w-8 text-primary" />
            <div className="font-display text-xl font-extrabold">No lessons available</div>
            <p className="text-sm text-muted-foreground">
              Head back to your learning plan to pick a subject.
            </p>
            <Link
              to="/learn"
              className="mt-2 rounded-xl bg-foreground px-4 py-2 text-sm font-bold text-white"
            >
              Choose a Subject
            </Link>
          </div>
        </div>
      </AppLayout>
    );
  }

  return (
    <LessonView
      analysis={analysis}
      subject={resolved.subject}
      plan={resolved.plan}
      item={resolved.item}
    />
  );
}

function LessonView({
  analysis,
  subject,
  plan,
  item,
}: {
  analysis: DiagnosticAnalysis;
  subject: DiagnosticSubject;
  plan: SubjectPlan;
  item: SubjectQueueItem;
}) {
  const generate = useServerFn(generateLesson);
  const [lesson, setLesson] = useState<GeneratedLesson | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const navigate = useNavigate();

  const context = useMemo(() => {
    const s = analysis.subjects.find((x) => x.subject === subject);
    const strongConcepts = s?.strong.map((t) => t.topic) ?? [];
    const weakConcepts = s?.weak.map((t) => t.topic) ?? [];
    const profile = session.get().onboarding.profile;
    return {
      grade: profile?.grade != null ? `Grade ${profile.grade}` : "Grade 7",
      board: profile?.board ?? "CBSE",
      subject: item.subject,
      concept: item.concept,
      lessonTitle: item.title,
      strongConcepts,
      weakConcepts,
      overallLevel: analysis.overallLevel,
      overallPercentage: analysis.overallPercentage,
      recommendedMinutes: s?.recommendedMinutes ?? 60,
    };
  }, [analysis, subject, item]);

  useEffect(() => {
    let cancelled = false;
    setLesson(null);
    setFinished(false);
    setError(null);
    (async () => {
      try {
        const result = await generate({ data: context });
        if (!cancelled) setLesson(result);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to generate lesson.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [generate, context]);

  const handleComplete = () => {
    if (!finished) {
      learningProgress.markCompleted(item.id);
      setFinished(true);
    }
  };

  const goToNext = () => {
    // Re-derive after marking completed.
    const fresh = buildSubjectPlan(analysis, subject);
    if (fresh.currentItem && fresh.currentItem.id !== item.id) {
      navigate({
        to: "/teaching",
        search: { subject, lecture: fresh.currentItem.id },
        replace: true,
      });
    } else {
      navigate({ to: "/learn/$subject", params: { subject } });
    }
  };

  return (
    <AppLayout>
      <div className="animate-fade-in flex flex-col gap-6">
        {/* Header */}
        <header className="glass flex flex-col gap-3 rounded-3xl p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="min-w-0">
            <Link
              to="/learn/$subject"
              params={{ subject }}
              className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to {plan.subject} Roadmap
            </Link>
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-primary">
              <GraduationCap className="h-3 w-3" />
              {item.subject} · {item.concept}
            </div>
            <h1 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">
              {item.title}
            </h1>
          </div>
          <Link
            to="/assessment"
            search={{ concept: item.id }}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-bold text-primary-foreground shadow-md transition-transform hover:scale-[1.02]"
            style={{ background: "var(--gradient-button)" }}
          >
            Take Assessment
            <ArrowRight className="h-4 w-4" />
          </Link>
        </header>

        {/* Main workspace */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_420px]">
          {/* LEFT: AI Teaching Engine */}
          <section className="glass flex min-h-[560px] flex-col overflow-hidden rounded-3xl">
            {error ? (
              <div className="grid flex-1 place-items-center p-8 text-center">
                <div className="max-w-md">
                  <div className="mb-2 font-display text-lg font-bold">
                    Couldn't generate the lesson
                  </div>
                  <p className="mb-4 text-sm text-muted-foreground">{error}</p>
                  <button
                    onClick={() => window.location.reload()}
                    className="rounded-xl bg-foreground px-4 py-2 text-sm font-bold text-white"
                  >
                    Retry
                  </button>
                </div>
              </div>
            ) : !lesson ? (
              <div className="grid flex-1 place-items-center p-8">
                <div className="flex flex-col items-center gap-3 text-center">
                  <div
                    className="grid h-14 w-14 place-items-center rounded-2xl text-primary-foreground shadow"
                    style={{ background: "var(--gradient-button)" }}
                  >
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <div className="font-display text-lg font-extrabold">
                    Preparing your personalised lesson…
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-1.5 text-xs font-semibold text-primary">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating with AI…
                  </div>
                </div>
              </div>
            ) : (
              <LessonPlayer
                lesson={lesson}
                concept={item.concept}
                subject={item.subject}
                onComplete={handleComplete}
              />
            )}

            {finished && (
              <div className="border-t border-border/60 bg-emerald-50/70 p-4 sm:p-5">
                <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <div className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-500 text-white shadow">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="font-display text-base font-extrabold text-emerald-900">
                        Lesson complete!
                      </div>
                      <p className="text-xs text-emerald-800/80">
                        Great work. Your roadmap has been updated.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      to="/assessment"
                      search={{ concept: item.id }}
                      className="inline-flex items-center gap-1.5 rounded-2xl bg-white px-4 py-2 text-xs font-bold text-foreground shadow"
                    >
                      Take Assessment
                    </Link>
                    <button
                      onClick={goToNext}
                      className="inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-bold text-primary-foreground shadow"
                      style={{ background: "var(--gradient-button)" }}
                    >
                      Next Lesson
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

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

        {/* BOTTOM: Roadmap panel */}
        <RoadmapPanel
          analysis={analysis}
          subject={subject}
          activeItemId={item.id}
          finished={finished}
        />
      </div>
    </AppLayout>
  );
}

function RoadmapPanel({
  analysis,
  subject,
  activeItemId,
  finished,
}: {
  analysis: DiagnosticAnalysis;
  subject: DiagnosticSubject;
  activeItemId: string;
  finished: boolean;
}) {
  // Rebuild every render so the completed lesson reflects in the roadmap.
  const plan = useMemo(
    () => buildSubjectPlan(analysis, subject),
    // finished is a signal to re-derive
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [analysis, subject, finished],
  );
  const current = plan.items.find((i) => i.id === activeItemId);

  return (
    <section className="glass rounded-3xl p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <span
          className="grid h-10 w-10 place-items-center rounded-2xl text-primary-foreground shadow"
          style={{ background: "var(--gradient-button)" }}
        >
          <Trophy className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-display text-xl font-extrabold">Your {plan.subject} Roadmap</h2>
          <p className="text-xs text-muted-foreground">
            Progress updates automatically as you complete lessons.
          </p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="Current Lesson" value={current?.concept ?? "—"} />
        <StatTile
          label="Completed"
          value={`${plan.completedCount} / ${plan.totalCount}`}
        />
        <StatTile label="Remaining" value={`${plan.remainingCount} lessons`} />
        <StatTile
          label="Est. Time Left"
          value={`~${plan.estimatedRemainingMin} min`}
          icon={Clock}
        />
      </div>

      <div className="mt-5 h-2 overflow-hidden rounded-full bg-muted/70">
        <div
          className="h-full rounded-full transition-all"
          style={{
            width: `${plan.progressPct}%`,
            background: "var(--gradient-button)",
          }}
        />
      </div>
      <div className="mt-1 text-right text-[11px] font-semibold text-muted-foreground">
        {plan.progressPct}% complete
      </div>

      <ol className="mt-5 flex flex-col gap-2">
        {plan.items.map((it) => {
          const isActive = it.id === activeItemId;
          return (
            <li key={it.id}>
              <Link
                to="/teaching"
                search={{ subject, lecture: it.id }}
                className={`flex items-center gap-3 rounded-2xl border px-3 py-2 text-sm transition-colors ${
                  it.completed
                    ? "border-emerald-200 bg-emerald-50/60 text-emerald-900"
                    : isActive
                      ? "border-primary/40 bg-white ring-2 ring-primary/20"
                      : "border-border/60 bg-white/70 hover:bg-white"
                }`}
              >
                <span
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-xl text-[11px] font-extrabold ${
                    it.completed
                      ? "bg-emerald-500 text-white"
                      : "text-primary-foreground"
                  }`}
                  style={
                    it.completed ? undefined : { background: "var(--gradient-button)" }
                  }
                >
                  {it.completed ? <CheckCircle2 className="h-4 w-4" /> : it.order}
                </span>
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {it.concept} · {it.title}
                </span>
                {isActive && (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                    Now
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function StatTile({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon?: typeof Clock;
}) {
  return (
    <div className="rounded-2xl bg-white/70 p-3 shadow-sm">
      <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        {Icon ? <Icon className="h-3 w-3" /> : null}
        {label}
      </div>
      <div className="mt-1 font-display text-base font-extrabold leading-snug">
        {value}
      </div>
    </div>
  );
}
