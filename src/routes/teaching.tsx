import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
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
  MessageCircleQuestion,
  Sparkles,
  Trophy,
} from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { DoubtBox } from "@/modules/teaching/components/DoubtBox";
import { LessonPlayer } from "@/modules/teaching/components/LessonPlayer";
import { MathScratchpad } from "@/modules/teaching/components/MathScratchpad";
import { getMathPracticeProblems, type MathPracticeProblem } from "@/modules/teaching/math/practiceProblems";
import { ScienceTeachingView } from "@/modules/teaching/components/ScienceTeachingView";
import { getScienceContent, type ScienceConceptContent } from "@/modules/teaching/science/scienceContent";
import { SocialTeachingView } from "@/modules/teaching/components/SocialTeachingView";
import { getSocialContent, type SocialConceptContent } from "@/modules/teaching/social/socialContent";
import { getConceptInfo } from "@/modules/diagnostic/conceptDictionary";
import { loadMRI, loadLatestMRI, type MRIEnvelope } from "@/modules/diagnostic/mriStorage";
import { roadmapProgress } from "@/modules/roadmap/progress";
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
  validateSearch: (search: Record<string, unknown>) => ({
    lecture: typeof search.lecture === "string" ? search.lecture : undefined,
    subject:
      typeof search.subject === "string" && VALID.includes(search.subject as DiagnosticSubject)
        ? (search.subject as DiagnosticSubject)
        : undefined,
    // Real-bank-slug entry point (SSC Grade 10 Math roadmap) — separate
    // namespace from `lecture`, which belongs to the older mock
    // learning-plan system. See MathTeachingView below.
    conceptId: typeof search.conceptId === "string" ? search.conceptId : undefined,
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

  // Real-bank-slug entry point — Math/Science/Social roadmap concepts link
  // here directly (queue.tsx), bypassing the older lecture/subject
  // learning-plan system entirely. See modules/teaching/registry.ts for
  // which concepts have authored content.
  if (search.conceptId) {
    return <TeachingView conceptId={search.conceptId} />;
  }

  return <LegacyTeachingPage />;
}

function LegacyTeachingPage() {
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
        search: { lecture: resolved.item.id, subject: resolved.subject, conceptId: undefined },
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

// ---------- Math Teaching View (real bank slugs, EDURANCE.md Section 3.7) ----------

// Resolved teaching content for a concept slug, dispatched across the
// three subject-specific registries (modules/teaching/registry.ts checks
// existence; this resolves the actual content object so TeachingView can
// pick a right-panel component and a subject label without re-deriving
// subject from the concept id).
type ResolvedContent =
  | { kind: "math"; subject: "mathematics"; subjectLabel: string; problems: MathPracticeProblem[] }
  | {
      kind: "science";
      subject: "physical_science" | "biological_science";
      subjectLabel: string;
      content: ScienceConceptContent;
    }
  | { kind: "social"; subject: "social_studies"; subjectLabel: string; content: SocialConceptContent };

function resolveTeachingContent(conceptId: string): ResolvedContent | null {
  const mathProblems = getMathPracticeProblems(conceptId);
  if (mathProblems) {
    return { kind: "math", subject: "mathematics", subjectLabel: "Mathematics", problems: mathProblems };
  }
  const science = getScienceContent(conceptId);
  if (science) {
    return {
      kind: "science",
      subject: science.subject,
      subjectLabel: science.subject === "physical_science" ? "Physical Science" : "Biological Science",
      content: science,
    };
  }
  const social = getSocialContent(conceptId);
  if (social) {
    return { kind: "social", subject: "social_studies", subjectLabel: "Social Studies", content: social };
  }
  return null;
}

/** Two progressively-simpler restatements for "I'm Still Confused",
 *  derived from each content type's own fields rather than a new schema
 *  field — never the answer, per the same rule as the Math scratchpad. */
function confusedMessagesFor(resolved: ResolvedContent): [string, string] {
  if (resolved.kind === "math") {
    return [
      "Let's slow down. The key rule is: whatever you do to one side of the equation, you must do to the other. Look at the number being added or subtracted next to the term with x — that's usually the first thing to move.",
      "Think of the equation like a balance scale. If a number is added to the x term, subtract that same number from both sides. If it's subtracted, add it to both sides. What's left will have just the x term — divide both sides by the number in front of x to find x.",
    ];
  }
  if (resolved.kind === "science") {
    const c = resolved.content;
    return [
      `Let's slow down. ${c.statements[0]}`,
      `Focus on the visual: ${c.visual.title}. ${c.statements[c.statements.length - 1]}`,
    ];
  }
  const c = resolved.content;
  return [`Let's slow down. ${c.contextAnchor}`, `Focus on the chain: ${c.mapNodes.join(" → ")}.`];
}

function TeachingView({ conceptId }: { conceptId: string }) {
  const navigate = useNavigate();
  const generate = useServerFn(generateLesson);
  const [envelope, setEnvelope] = useState<MRIEnvelope | null>(null);
  const [ready, setReady] = useState(false);
  const [lesson, setLesson] = useState<GeneratedLesson | null>(null);
  const [lessonError, setLessonError] = useState<string | null>(null);
  const [understood, setUnderstood] = useState(false);
  const [confusedTaps, setConfusedTaps] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const cached = loadMRI();
    if (cached && !cancelled) setEnvelope(cached);
    loadLatestMRI({
      onRemote: (remote) => {
        if (remote && !cancelled) setEnvelope(remote);
      },
    }).then((initial) => {
      if (cancelled) return;
      if (!cached && !initial) {
        navigate({ to: "/diagnostic" });
        return;
      }
      if (!cached && initial) setEnvelope(initial);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  const resolved = useMemo(() => resolveTeachingContent(conceptId), [conceptId]);
  const info = useMemo(
    () => getConceptInfo(conceptId, resolved?.subject ?? "mathematics"),
    [conceptId, resolved],
  );
  const board = envelope?.mri.student_summary.board;

  useEffect(() => {
    if (!ready || !envelope || !resolved) return;
    setUnderstood(roadmapProgress.isUnderstood(board, resolved.subject, conceptId));
  }, [ready, envelope, board, conceptId, resolved]);

  useEffect(() => {
    if (!ready || !envelope || !resolved) return;
    let cancelled = false;
    setLesson(null);
    setLessonError(null);
    (async () => {
      try {
        const result = await generate({
          data: {
            grade: String(envelope.mri.student_summary.grade ?? 10),
            board: board ?? "SSC",
            subject: resolved.subjectLabel,
            concept: conceptId,
            lessonTitle: info.name,
            weakConcepts: [],
            strongConcepts: [],
            overallLevel: envelope.mri.overall_performance.level,
            overallPercentage: envelope.mri.overall_performance.accuracy,
            recommendedMinutes: 20,
          },
        });
        if (!cancelled) setLesson(result);
      } catch (e) {
        if (!cancelled) setLessonError(e instanceof Error ? e.message : "Failed to generate lesson.");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, envelope, generate, conceptId, resolved]);

  if (!ready || !envelope) {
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

  if (!resolved) {
    // Guards the case a stale link points at a concept with no authored
    // content — queue.tsx already gates this, but a direct URL shouldn't
    // 500 or show a broken panel.
    return (
      <AppLayout>
        <div className="grid min-h-[60vh] place-items-center">
          <div className="glass flex max-w-md flex-col items-center gap-3 rounded-3xl p-8 text-center">
            <Sparkles className="h-8 w-8 text-primary" />
            <div className="font-display text-xl font-extrabold">Not ready yet</div>
            <p className="text-sm text-muted-foreground">
              This concept doesn't have interactive teaching content yet.
            </p>
            <Link
              to="/queue"
              className="mt-2 rounded-xl bg-foreground px-4 py-2 text-sm font-bold text-white"
            >
              Back to Roadmap
            </Link>
          </div>
        </div>
      </AppLayout>
    );
  }

  const markUnderstood = () => {
    roadmapProgress.markUnderstood(board, resolved.subject, conceptId);
    setUnderstood(true);
  };

  const [confusedMsg1, confusedMsg2] = confusedMessagesFor(resolved);
  const confusedMessage = confusedTaps === 1 ? confusedMsg1 : confusedTaps >= 2 ? confusedMsg2 : null;

  return (
    <AppLayout>
      <div className="animate-fade-in flex flex-col gap-6">
        <header className="glass flex flex-col gap-3 rounded-3xl p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="min-w-0">
            <Link
              to="/queue"
              className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Roadmap
            </Link>
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-primary">
              <GraduationCap className="h-3 w-3" />
              {resolved.subjectLabel} · {conceptId}
            </div>
            <h1 className="mt-1 font-display text-2xl font-extrabold sm:text-3xl">
              {info.name}
            </h1>
          </div>
          {understood && (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl bg-emerald-100 px-4 py-2 text-xs font-bold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Understood
            </span>
          )}
        </header>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
          {/* LEFT: AI Tutor + Doubt Box (identical structure across subjects) */}
          <div className="flex flex-col gap-6">
            <section className="glass flex min-h-[360px] flex-col overflow-hidden rounded-3xl">
              {lessonError ? (
                <div className="grid flex-1 place-items-center p-8 text-center">
                  <div className="max-w-md">
                    <div className="mb-2 font-display text-lg font-bold">
                      Couldn't generate the lesson
                    </div>
                    <p className="mb-4 text-sm text-muted-foreground">{lessonError}</p>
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
                  </div>
                </div>
              ) : (
                <LessonPlayer
                  lesson={lesson}
                  concept={info.name}
                  subject={resolved.subjectLabel}
                  onComplete={() => {}}
                />
              )}
            </section>

            <aside className="glass min-h-[380px] overflow-hidden rounded-3xl">
              <DoubtBox
                lessonTitle={info.name}
                subject={resolved.subjectLabel}
                concept={info.name}
                notes={[info.description]}
              />
            </aside>
          </div>

          {/* RIGHT: subject-specific teaching panel */}
          <section className="glass overflow-hidden rounded-3xl lg:sticky lg:top-24 lg:self-start">
            {resolved.kind === "math" && <MathScratchpad problems={resolved.problems} />}
            {resolved.kind === "science" && <ScienceTeachingView content={resolved.content} />}
            {resolved.kind === "social" && <SocialTeachingView content={resolved.content} />}
          </section>
        </div>

        {/* BOTTOM BAR — consistent across all subjects (EDURANCE.md 3.7) */}
        <div className="glass flex flex-col gap-3 rounded-3xl p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2">
            <button
              onClick={() => setConfusedTaps((t) => Math.min(2, t + 1))}
              className="inline-flex w-fit items-center gap-1.5 rounded-2xl bg-white/70 px-4 py-2 text-xs font-bold text-foreground shadow hover:bg-white"
            >
              <MessageCircleQuestion className="h-3.5 w-3.5" />
              I'm Still Confused
            </button>
            {confusedMessage && (
              <div className="max-w-xl rounded-2xl bg-sky-50 px-4 py-3 text-xs leading-relaxed text-sky-900">
                {confusedMessage}
              </div>
            )}
          </div>
          <button
            onClick={markUnderstood}
            disabled={understood}
            className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02] disabled:opacity-60"
            style={{ background: "var(--gradient-button)" }}
          >
            <CheckCircle2 className="h-4 w-4" />
            {understood ? "Marked as Understood" : "Mark as Understood"}
          </button>
        </div>
      </div>
    </AppLayout>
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
        search: { subject, lecture: fresh.currentItem.id, conceptId: undefined },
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
                search={{ subject, lecture: it.id, conceptId: undefined }}
                className={`flex items-center gap-3 rounded-2xl border px-3 py-2 text-sm transition-colors ${it.completed
                    ? "border-emerald-200 bg-emerald-50/60 text-emerald-900"
                    : isActive
                      ? "border-primary/40 bg-white ring-2 ring-primary/20"
                      : "border-border/60 bg-white/70 hover:bg-white"
                  }`}
              >
                <span
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-xl text-[11px] font-extrabold ${it.completed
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
