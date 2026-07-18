import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { AppLayout } from "@/components/AppLayout";
import { useEffect, useMemo, useState } from "react";
import {
  AIAssistant,
  LearningCanvas,
  LessonRoadmap,
  LessonSummary,
  TEACHER_SPEEDS,
  TEACHER_VOICES,
  getCanvas,
  getLesson,
  useAITeacher,
  useLessonProgress,
} from "@/modules/teaching";
import { buildQueue, learningProgress } from "@/modules/learning";
import { diagnosticStorage } from "@/modules/diagnostic";
import { generateReport } from "@/modules/reports";

import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Clock,
  Gauge,
  Globe2,
  GraduationCap,
  Leaf,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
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
          "A personalized learning workspace. Your AI teacher writes the lesson live while your assistant answers doubts in real time.",
      },
    ],
  }),
  component: () => (<AuthGuard><TeachingPage /></AuthGuard>),
});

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

  const lesson = useMemo(() => (topic ? getLesson(topic) : null), [topic]);

  if (!topic || !lesson) {
    return (
      <AppLayout>
        <div className="flex flex-col gap-6 animate-fade-in">
          <div className="rounded-3xl border border-border/60 bg-white/70 p-6 sm:p-8">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              Teaching workspace
            </p>
            <h1 className="mt-1 font-display text-3xl font-extrabold sm:text-4xl">
              Pick a lesson to begin
            </h1>
            <p className="mt-2 text-muted-foreground">
              Open a lesson to enter your personalized learning workspace.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <PickCard
              onClick={() => setTopic("time")}
              title="Measurement of Time & Motion"
              subject="Science · Grade 7"
              icon={<Clock className="h-5 w-5" />}
            />
            <PickCard
              onClick={() => setTopic("plants")}
              title="Life Processes in Plants"
              subject="Science · Grade 7"
              icon={<Leaf className="h-5 w-5" />}
            />
          </div>
        </div>
      </AppLayout>
    );
  }

  return <LessonWorkspace topic={topic} onExit={() => setTopic(null)} navigate={navigate} />;
}

function LessonWorkspace({
  topic,
  onExit,
  navigate,
}: {
  topic: TopicId;
  onExit: () => void;
  navigate: ReturnType<typeof useNavigate>;
}) {
  const lesson = getLesson(topic);
  const blocks = useMemo(() => getCanvas(topic), [topic]);

  // Progress engine keyed off the number of narration milestones — each
  // narration segment stands in for one interaction beat.
  const totalMilestones = blocks.length;
  const progress = useLessonProgress({
    lessonId: lesson.id,
    totalActivities: totalMilestones,
  });

  const teacher = useAITeacher({
    topic,
    activityIndex: 0,
    interactionCompleteToken: 0,
  });

  // Auto-start the lesson clock.
  useEffect(() => {
    progress.markStarted();
  }, [progress]);

  // Sync canvas reveal → lesson progress. When narration advances past a new
  // block, count it as a completed milestone.
  useEffect(() => {
    const visible = blocks.filter((b) => b.revealAt <= teacher.segmentIdx).length;
    for (let i = progress.completedCount; i < visible; i++) {
      progress.markActivityComplete(i);
    }
  }, [teacher.segmentIdx, blocks, progress]);

  // On lesson finish, persist completion.
  useEffect(() => {
    if (teacher.status === "finished") {
      learningProgress.markCompleted(lesson.conceptId);
    }
  }, [teacher.status, lesson.conceptId]);

  const nextTopic = useMemo<TopicId | null>(() => {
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
    const other: TopicId = topic === "time" ? "plants" : "time";
    const otherConceptId = other === "time" ? "cn-speed" : "cn-photosynthesis";
    if (!learningProgress.isCompleted(otherConceptId)) return other;
    return null;
  }, [lesson, topic]);

  const handleContinue = () => {
    if (!nextTopic) return;
    const nextConceptId = nextTopic === "time" ? "cn-speed" : "cn-photosynthesis";
    progress.reset();
    navigate({ to: "/teaching", search: { lecture: nextConceptId } });
  };

  const handleRetake = () => {
    learningProgress.clear(lesson.conceptId);
    progress.reset();
    teacher.replay();
  };

  if (progress.isFinished || teacher.status === "finished") {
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
          conceptsLearned={lesson.keyTakeaways}
          quickNotes=""
          hasNext={nextTopic !== null}
          onContinue={handleContinue}
          onBackToRoadmap={() => navigate({ to: "/queue" })}
          onRetake={handleRetake}
        />
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="animate-fade-in -mx-4 sm:-mx-6 lg:-mx-8">
        <div className="mx-auto flex h-[calc(100vh-8rem)] max-w-[1600px] flex-col overflow-hidden rounded-none border-y border-border/60 bg-white/50 backdrop-blur lg:mx-4 lg:h-[calc(100vh-6rem)] lg:rounded-3xl lg:border">
          {/* ============ WORKSPACE HEADER ============ */}
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border/60 bg-white/70 px-4 py-2.5 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                onClick={onExit}
                aria-label="Change lesson"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  <GraduationCap className="h-3 w-3" />
                  {lesson.subject}
                </div>
                <div className="truncate font-display text-sm font-bold sm:text-base">
                  {lesson.conceptName}
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div className="hidden items-center gap-2 rounded-lg bg-muted/50 px-3 py-1.5 text-xs md:flex">
                <Target className="h-3.5 w-3.5 text-primary" />
                <span className="max-w-md truncate text-foreground/70">
                  {lesson.learningObjective}
                </span>
              </div>
              <Link
                to="/assessment"
                search={{ concept: lesson.conceptId }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-foreground px-3 py-1.5 text-xs font-bold text-white transition-opacity hover:opacity-90"
              >
                Assessment
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </header>

          {/* ============ AUDIO CONTROL BAR ============ */}
          <TeacherControlBar teacher={teacher} />

          {/* ============ SPLIT PANELS ============ */}
          <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
            {/* LEFT: Learning Canvas */}
            <main className="min-h-0 border-b border-border/60 lg:border-b-0 lg:border-r">
              <LearningCanvas blocks={blocks} revealCursor={teacher.segmentIdx} />
            </main>

            {/* RIGHT: AI Assistant */}
            <aside className="min-h-0 lg:min-h-full">
              <AIAssistant topic={topic} currentSubtitle={teacher.current?.text} />
            </aside>
          </div>
        </div>

        {/* ============ PERSONALIZED LEARNING ROADMAP ============ */}
        <LessonRoadmap currentConceptId={lesson.conceptId} />
      </div>
    </AppLayout>
  );
}

// -------------------------------------------------------------------------
// Teacher control bar — Notion/Cursor style thin top bar with narration
// progress, play/pause, replay, speed, and voice selector.
// -------------------------------------------------------------------------
function TeacherControlBar({ teacher }: { teacher: ReturnType<typeof useAITeacher> }) {
  const [speedOpen, setSpeedOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const speaking = teacher.status === "teaching";
  const awaiting = teacher.status === "awaiting";

  const STATUS_LABEL: Record<string, string> = {
    idle: "Preparing lesson",
    teaching: "Teaching",
    paused: "Paused",
    awaiting: "Waiting for you",
    finished: "Lesson complete",
  };

  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-border/60 bg-muted/30 px-4 py-2 sm:px-6">
      <div className="flex items-center gap-2">
        {speaking ? (
          <button
            onClick={teacher.pause}
            className="grid h-8 w-8 place-items-center rounded-lg bg-foreground text-white transition-opacity hover:opacity-90"
            aria-label="Pause"
          >
            <Pause className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            onClick={teacher.resume}
            className="grid h-8 w-8 place-items-center rounded-lg bg-foreground text-white transition-opacity hover:opacity-90"
            aria-label="Play"
          >
            <Play className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          onClick={teacher.replay}
          className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="Replay"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              speaking
                ? "bg-emerald-500 animate-pulse"
                : awaiting
                  ? "bg-amber-500"
                  : "bg-muted-foreground/50"
            }`}
          />
          <span className="text-foreground/70">{STATUS_LABEL[teacher.status]}</span>
        </div>
        <div className="relative h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-primary transition-[width] duration-300"
            style={{ width: `${teacher.progress}%` }}
          />
        </div>
        <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
          {Math.round(teacher.progress)}%
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        {/* Speed */}
        <div className="relative">
          <button
            onClick={() => {
              setSpeedOpen((v) => !v);
              setVoiceOpen(false);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-border/60 bg-white/70 px-2 py-1 text-[11px] font-bold hover:bg-white"
          >
            <Gauge className="h-3 w-3" /> {teacher.speed}x
            <ChevronDown className="h-3 w-3" />
          </button>
          {speedOpen && (
            <div className="animate-fade-in absolute right-0 z-30 mt-1 flex flex-col overflow-hidden rounded-lg border border-border/60 bg-white shadow-lg">
              {TEACHER_SPEEDS.map((s) => (
                <button
                  key={s}
                  onClick={() => {
                    teacher.setSpeed(s);
                    setSpeedOpen(false);
                  }}
                  className={`px-3 py-1.5 text-left text-xs font-semibold hover:bg-muted ${
                    s === teacher.speed ? "text-primary" : ""
                  }`}
                >
                  {s}x
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Voice */}
        <div className="relative">
          <button
            onClick={() => {
              setVoiceOpen((v) => !v);
              setSpeedOpen(false);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-border/60 bg-white/70 px-2 py-1 text-[11px] font-bold hover:bg-white"
          >
            <Globe2 className="h-3 w-3" /> {teacher.voice.flag}
            <ChevronDown className="h-3 w-3" />
          </button>
          {voiceOpen && (
            <div className="animate-fade-in absolute right-0 z-30 mt-1 flex w-52 flex-col overflow-hidden rounded-lg border border-border/60 bg-white shadow-lg">
              {TEACHER_VOICES.map((v) => (
                <button
                  key={v.id}
                  onClick={() => {
                    teacher.setVoice(v);
                    setVoiceOpen(false);
                  }}
                  className={`flex items-center gap-2 px-3 py-1.5 text-left text-xs font-semibold hover:bg-muted ${
                    v.id === teacher.voice.id ? "text-primary" : ""
                  }`}
                >
                  <span>{v.flag}</span>
                  {v.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PickCard({
  title,
  subject,
  icon,
  onClick,
}: {
  title: string;
  subject: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="group flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-white/70 p-6 text-left transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg"
    >
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-foreground text-white">
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {subject}
          </div>
          <h3 className="mt-0.5 truncate font-display text-lg font-bold">{title}</h3>
        </div>
      </div>
      <div className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
        <Sparkles className="h-3.5 w-3.5 text-primary" />
        Enter workspace
        <ArrowRight className="ml-auto h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
      </div>
    </button>
  );
}
