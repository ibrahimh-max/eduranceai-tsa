import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AppLayout } from "@/components/AppLayout";
import { useEffect, useMemo, useState } from "react";
import { DoubtBox } from "@/components/teaching/DoubtBox";
import {
  ActivityCounter,
  AITeacher,
  ConceptProgress,
  getLesson,
  LearningStreakCard,
  LessonProgressBar,
  LessonSummary,
  LessonTimer,
  SimulationStage,
  TeacherVideoPlaceholder,
  useLessonProgress,
  XPCounter,
} from "@/modules/teaching";
import { buildQueue, learningProgress } from "@/modules/learning";
import { diagnosticStorage } from "@/modules/diagnostic";
import { generateReport } from "@/modules/reports";

import {
  ArrowRight,
  BookOpen,
  Clock,
  GraduationCap,
  Leaf,
  Lightbulb,
  StickyNote,
  Target,
} from "lucide-react";


type TopicId = "time" | "plants";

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
          "Interactive lesson with drag, drop, match, sort, ordering and live simulations.",
      },
    ],
  }),
  component: TeachingPage,
});

// Map a placeholder conceptId → available teaching topic.
function topicForConcept(conceptId?: string): TopicId | null {
  if (!conceptId) return null;
  if (
    conceptId.includes("photosynth") ||
    conceptId.includes("plant") ||
    conceptId.includes("transpiration")
  ) {
    return "plants";
  }
  return "time";
}

function TeachingPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const initial = topicForConcept(search.lecture);
  const [topic, setTopic] = useState<TopicId | null>(initial);
  const [notes, setNotes] = useState("");
  const [activityIdx, setActivityIdx] = useState(0);
  const [completed, setCompleted] = useState<Set<number>>(new Set());
  const [completeToken, setCompleteToken] = useState(0);
  


  const lesson = useMemo(() => (topic ? getLesson(topic) : null), [topic]);

  if (!topic || !lesson) {
    return (
      <AppLayout>
        <div className="flex flex-col gap-6 animate-fade-in">
          <div className="glass rounded-3xl p-6 sm:p-8">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              Teaching
            </p>
            <h1 className="mt-1 text-3xl font-bold sm:text-4xl">
              Pick a lesson to explore
            </h1>
            <p className="mt-2 text-muted-foreground">
              Every lesson mixes video, live simulations and interactive challenges.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <PickCard
              onClick={() => setTopic("time")}
              title="Measurement of Time and Motion"
              gradient="gradient-time"
              icon={<Clock className="h-6 w-6" />}
            />
            <PickCard
              onClick={() => setTopic("plants")}
              title="Life Processes in Plants"
              gradient="gradient-plant"
              icon={<Leaf className="h-6 w-6" />}
            />
          </div>
        </div>
      </AppLayout>
    );
  }

  const total = lesson.activities.length;
  const activity = lesson.activities[activityIdx];

  const progress = useLessonProgress({
    lessonId: lesson.id,
    totalActivities: total,
  });

  // Auto-start the lesson clock as soon as the student lands on the activity.
  useEffect(() => {
    progress.markStarted();
  }, [progress]);

  const conceptItems = useMemo(
    () =>
      lesson.activities.map((a, i) => ({
        id: `${lesson.id}-${i}`,
        name: a.title,
        done: progress.completedIndexes.includes(i),
      })),
    [lesson, progress.completedIndexes],
  );


  const goPrev = () => setActivityIdx((i) => Math.max(0, i - 1));
  const goNext = () => setActivityIdx((i) => Math.min(total - 1, i + 1));
  const markComplete = () => {
    progress.markActivityComplete(activityIdx);
    setCompleted((c) => {
      const n = new Set(c);
      n.add(activityIdx);
      return n;
    });
    // Signal the AI Teacher to resume narration.
    setCompleteToken((t) => t + 1);
  };


  const resetLesson = () => {
    setTopic(null);
    setActivityIdx(0);
    setCompleted(new Set());
    setNotes("");
    progress.reset();
  };

  // Persist lesson completion + compute the next unlocked lesson.
  useEffect(() => {
    if (progress.isFinished && lesson) {
      learningProgress.markCompleted(lesson.conceptId);
    }
  }, [progress.isFinished, lesson]);

  const nextTopic = useMemo<TopicId | null>(() => {
    if (!lesson) return null;
    // 1) Try the built lecture queue — pick the next non-completed card
    //    after the just-finished concept that maps to a known lesson topic.
    const stored = diagnosticStorage.load();
    if (stored) {
      const report = generateReport(stored.answers);
      const queue = buildQueue(report);
      const idx = queue.cards.findIndex((c) => c.conceptId === lesson.conceptId);
      const after = idx >= 0 ? queue.cards.slice(idx + 1) : queue.cards;
      for (const card of after) {
        const t = topicForConcept(card.conceptId);
        if (t && t !== topic) return t;
      }
    }
    // 2) Fallback — offer the other placeholder topic if not yet completed.
    const other: TopicId = topic === "time" ? "plants" : "time";
    const otherConceptId = other === "time" ? "cn-speed" : "cn-photosynthesis";
    if (!learningProgress.isCompleted(otherConceptId)) return other;
    return null;
  }, [lesson, topic, progress.isFinished]);

  const handleContinue = () => {
    if (!nextTopic) return;
    const nextConceptId = nextTopic === "time" ? "cn-speed" : "cn-photosynthesis";
    // Fully reset local state, then swap topic.
    setActivityIdx(0);
    setCompleted(new Set());
    setNotes("");
    progress.reset();
    setTopic(nextTopic);
    navigate({ to: "/teaching", search: { lecture: nextConceptId } });
  };

  const handleRetake = () => {
    if (!lesson) return;
    learningProgress.clear(lesson.conceptId);
    setActivityIdx(0);
    setCompleted(new Set());
    progress.reset();
  };

  const handleBackToRoadmap = () => {
    navigate({ to: "/queue" });
  };

  if (progress.isFinished) {
    return (
      <AppLayout>
        <LessonSummary
          lesson={lesson}
          timeSpentSec={progress.timeSpentSec}
          completedActivities={progress.completedCount}
          totalActivities={progress.totalActivities}
          completionPct={progress.completionPct}
          xp={progress.xp}
          coins={progress.coins}
          conceptsLearned={lesson.activities.map((a) => a.title)}
          quickNotes={notes}
          hasNext={nextTopic !== null}
          onContinue={handleContinue}
          onBackToRoadmap={handleBackToRoadmap}
          onRetake={handleRetake}
        />
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="flex flex-col gap-6 animate-fade-in">
        {/* ============ HEADER ============ */}
        <section className="glass floating relative overflow-hidden rounded-[32px] p-5 sm:p-6">
          <div
            className="pointer-events-none absolute -right-24 -top-24 h-60 w-60 rounded-full opacity-30 blur-3xl"
            style={{ background: "var(--gradient-hero)" }}
          />
          <div className="relative grid gap-4 sm:flex sm:flex-wrap sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-primary shadow-sm">
                <GraduationCap className="h-3 w-3" />
                {lesson.subject}
              </div>
              <h1 className="mt-2 font-display text-2xl font-extrabold leading-tight sm:text-3xl">
                {lesson.conceptName}
              </h1>
              <p className="mt-1 flex items-start gap-2 text-sm text-foreground/80">
                <Target className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                {lesson.learningObjective}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <XPCounter xp={progress.xp} coins={progress.coins} />
              <LessonTimer
                seconds={progress.timeSpentSec}
                running={progress.isStarted && !progress.isFinished}
              />
            </div>
          </div>

          {/* Lesson progress */}
          <div className="relative mt-5">
            <LessonProgressBar
              completed={progress.completedCount}
              total={progress.totalActivities}
              pct={progress.completionPct}
            />
          </div>
        </section>



        {/* ============ TEACHER VIDEO ============ */}
        <TeacherVideoPlaceholder
          gradientClass={lesson.heroGradient}
          label={lesson.heroPlaceholderLabel}
        />

        {/* ============ SIMULATION + SIDEBAR ============ */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section className="flex flex-col gap-5">
            <SimulationStage
              activity={activity}
              index={activityIdx}
              total={total}
              onPrev={goPrev}
              onNext={goNext}
              onComplete={markComplete}
            />

            {/* Key Insight */}
            <div className="glass rounded-3xl p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <div
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow-md"
                  style={{ background: "var(--gradient-button)" }}
                >
                  <Lightbulb className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-bold">Key Insight</h3>
                  <p className="mt-1 text-sm text-foreground/80">
                    {lesson.keyTakeaways[0]}
                  </p>
                </div>
              </div>
            </div>
          </section>

          <aside className="flex flex-col gap-5 lg:sticky lg:top-24 lg:h-fit">
            <LearningStreakCard streak={progress.streak} />
            <ActivityCounter
              completed={progress.completedCount}
              total={progress.totalActivities}
            />
            <ConceptProgress concepts={conceptItems} title="Concepts covered" />
            <AITeacher
              topic={topic}
              activityIndex={activityIdx}
              interactionCompleteToken={completeToken}
            />

            <DoubtBox topic={topic} />
          </aside>
        </div>


        {/* ============ NOTES + TAKEAWAYS ============ */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="glass rounded-3xl p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <div
                className="grid h-10 w-10 place-items-center rounded-2xl text-primary-foreground shadow-md"
                style={{ background: "var(--gradient-time)" }}
              >
                <StickyNote className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-bold">Quick Notes</h3>
            </div>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Jot down what you noticed while exploring…"
              className="mt-4 h-32 w-full resize-none rounded-2xl border border-white/60 bg-white/70 p-3 text-sm outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="glass rounded-3xl p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <div
                className="grid h-10 w-10 place-items-center rounded-2xl text-white shadow-md"
                style={{ background: "var(--gradient-plant)" }}
              >
                <BookOpen className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-bold">Key Takeaways</h3>
            </div>
            <ul className="mt-3 flex flex-col gap-2">
              {lesson.keyTakeaways.map((s) => (
                <li
                  key={s}
                  className="flex items-start gap-2 rounded-2xl bg-white/70 px-3 py-2 text-sm"
                >
                  <span className="mt-0.5 inline-block h-4 w-4 shrink-0 rounded-full bg-emerald-500/20 text-center text-[10px] font-bold leading-4 text-emerald-600">✓</span>
                  {s}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* ============ BOTTOM ACTIONS ============ */}
        <div className="flex flex-col justify-between gap-3 sm:flex-row">
          <button
            onClick={resetLesson}
            className="rounded-2xl bg-white/70 px-5 py-3 text-center text-sm font-bold text-foreground shadow"
          >
            ← Change topic
          </button>
          <Link
            to="/assessment"
            search={{ concept: lesson.conceptId }}
            className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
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


function PickCard({
  title,
  gradient,
  icon,
  onClick,
}: {
  title: string;
  gradient: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="glass group flex flex-col overflow-hidden rounded-3xl text-left transition-transform hover:-translate-y-1 hover:shadow-xl"
    >
      <div className={`relative h-32 ${gradient}`} aria-label="Background Placeholder">
        <div className="absolute inset-0 grid place-items-center">
          <span className="glass rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
            Background Placeholder
          </span>
        </div>
      </div>
      <div className="flex items-center gap-3 p-5">
        <div
          className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow-md"
          style={{ background: "var(--gradient-button)" }}
        >
          {icon}
        </div>
        <h3 className="min-w-0 truncate text-base font-bold">{title}</h3>
      </div>
    </button>
  );
}
