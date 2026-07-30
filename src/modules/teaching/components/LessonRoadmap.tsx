// Personalized Learning Roadmap — renders below the Learning Canvas.
// Reads the student's Learning MRI (via diagnostic storage) to build a
// concept-by-concept study plan. Deliberately editorial, not gamified.
// States per concept: Completed · Current · Recommended Next · Locked.

import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { Check, Lock, Sparkles, Clock, TrendingUp, ArrowRight } from "lucide-react";
import { buildQueue, learningProgress } from "@/modules/learning";
import type { LectureCard } from "@/modules/learning";
import { diagnosticStorage } from "@/modules/diagnostic";
import { generateReport } from "@/modules/reports";

type NodeState = "completed" | "current" | "next" | "locked";

interface RoadmapNode {
  conceptId: string;
  conceptName: string;
  chapterName: string;
  subjectName: string;
  durationMin: number;
  completionPct: number;
  state: NodeState;
}

function topicIdForConcept(conceptId: string): "time" | "plants" | null {
  if (
    conceptId.includes("photosynth") ||
    conceptId.includes("plant") ||
    conceptId.includes("transpiration")
  ) {
    return "plants";
  }
  if (conceptId.includes("speed") || conceptId.includes("motion") || conceptId.includes("time")) {
    return "time";
  }
  return null;
}

/**
 * Fallback roadmap when the student hasn't taken a diagnostic yet. Uses the
 * current concept plus a small illustrative sequence so the section still
 * communicates the "living study plan" idea.
 */
function fallbackNodes(currentConceptId: string): RoadmapNode[] {
  const completed = new Set(learningProgress.getCompleted());
  const seed: Omit<RoadmapNode, "state">[] = [
    { conceptId: "cn-motion", conceptName: "Motion", chapterName: "Motion & Time", subjectName: "Science", durationMin: 12, completionPct: 100 },
    { conceptId: "cn-speed", conceptName: "Speed & Measurement", chapterName: "Motion & Time", subjectName: "Science", durationMin: 14, completionPct: 0 },
    { conceptId: "cn-force", conceptName: "Force", chapterName: "Force & Motion", subjectName: "Science", durationMin: 15, completionPct: 0 },
    { conceptId: "cn-newton", conceptName: "Newton's Laws", chapterName: "Force & Motion", subjectName: "Science", durationMin: 18, completionPct: 0 },
    { conceptId: "cn-friction", conceptName: "Friction", chapterName: "Force & Motion", subjectName: "Science", durationMin: 12, completionPct: 0 },
    { conceptId: "cn-gravitation", conceptName: "Gravitation", chapterName: "Force & Motion", subjectName: "Science", durationMin: 16, completionPct: 0 },
  ];
  let currentAssigned = false;
  return seed.map((s): RoadmapNode => {
    if (completed.has(s.conceptId) || s.conceptId === currentConceptId ? false : completed.has(s.conceptId)) {
      return { ...s, state: "completed", completionPct: 100 };
    }
    if (completed.has(s.conceptId)) {
      return { ...s, state: "completed", completionPct: 100 };
    }
    if (s.conceptId === currentConceptId) {
      currentAssigned = true;
      return { ...s, state: "current", completionPct: Math.max(s.completionPct, 35) };
    }
    if (!currentAssigned) {
      // Not yet reached the current — treat as completed if pct already 100, else "next"
      return { ...s, state: s.completionPct === 100 ? "completed" : "locked" };
    }
    // After current: first one is "next", rest locked.
    return { ...s, state: "locked" };
  }).map((n, i, arr) => {
    if (n.state !== "locked") return n;
    // Promote the first locked-after-current to "next".
    const currentIdx = arr.findIndex((x) => x.state === "current");
    if (currentIdx >= 0 && i === currentIdx + 1) return { ...n, state: "next" };
    return n;
  });
}

function cardsToNodes(cards: LectureCard[], currentConceptId: string): RoadmapNode[] {
  const nodes: RoadmapNode[] = cards.map((c) => ({
    conceptId: c.conceptId,
    conceptName: c.conceptName,
    chapterName: c.chapterName,
    subjectName: c.subjectName,
    durationMin: c.durationMin,
    completionPct: c.completionPct,
    state:
      c.status === "completed"
        ? "completed"
        : c.conceptId === currentConceptId
          ? "current"
          : c.status === "current"
            ? "next"
            : "locked",
  }));

  // If the current concept isn't in the queue, prepend it as "current".
  if (!nodes.some((n) => n.conceptId === currentConceptId)) {
    // no-op — the top-level page still shows enough context.
  }

  // Ensure exactly one "next": first non-completed after current.
  const currentIdx = nodes.findIndex((n) => n.state === "current");
  if (currentIdx >= 0) {
    let nextAssigned = false;
    for (let i = currentIdx + 1; i < nodes.length; i++) {
      if (nodes[i].state === "completed") continue;
      if (!nextAssigned) {
        nodes[i] = { ...nodes[i], state: "next" };
        nextAssigned = true;
      } else {
        nodes[i] = { ...nodes[i], state: "locked" };
      }
    }
  }
  return nodes;
}

export function LessonRoadmap({ currentConceptId }: { currentConceptId: string }) {
  const nodes = useMemo<RoadmapNode[]>(() => {
    const stored = diagnosticStorage.load();
    if (stored) {
      try {
        const report = generateReport(stored.answers);
        const queue = buildQueue(report);
        if (queue.cards.length > 0) return cardsToNodes(queue.cards, currentConceptId);
      } catch {
        // fall through to fallback
      }
    }
    return fallbackNodes(currentConceptId);
  }, [currentConceptId]);

  const completed = nodes.filter((n) => n.state === "completed").length;
  const remainingMin = nodes
    .filter((n) => n.state !== "completed")
    .reduce((s, n) => s + n.durationMin, 0);
  const overallMastery = Math.round(
    nodes.reduce((s, n) => s + (n.state === "completed" ? 100 : n.completionPct), 0) /
    Math.max(1, nodes.length),
  );

  return (
    <section
      aria-labelledby="roadmap-heading"
      className="mx-auto mt-8 max-w-[1600px] px-4 pb-16 sm:px-6 lg:px-8"
    >
      <div className="rounded-3xl border border-border/60 bg-white/70 p-6 backdrop-blur sm:p-8 lg:p-10">
        {/* ---- Header ---- */}
        <div className="flex flex-col gap-4 border-b border-border/60 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
              <Sparkles className="h-3 w-3" /> Your study plan
            </div>
            <h2
              id="roadmap-heading"
              className="mt-3 font-display text-2xl font-extrabold leading-tight text-foreground sm:text-3xl"
            >
              Personalized Learning Roadmap
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-foreground/70">
              Generated from your Learning MRI — the path adjusts as you progress.
            </p>
          </div>

          <dl className="grid grid-cols-3 gap-3 sm:gap-5">
            <Stat
              icon={<TrendingUp className="h-3.5 w-3.5" />}
              label="Overall mastery"
              value={`${overallMastery}%`}
            />
            <Stat
              icon={<Check className="h-3.5 w-3.5" />}
              label="Completed"
              value={`${completed}/${nodes.length}`}
            />
            <Stat
              icon={<Clock className="h-3.5 w-3.5" />}
              label="Remaining"
              value={`${remainingMin} min`}
            />
          </dl>
        </div>

        {/* ---- Roadmap list ---- */}
        <ol className="relative mt-8 space-y-3">
          <div
            aria-hidden
            className="absolute bottom-4 left-[26px] top-4 w-px bg-gradient-to-b from-primary/40 via-border to-border/40"
          />
          {nodes.map((n, i) => (
            <RoadmapItem key={n.conceptId} node={n} index={i} />
          ))}
        </ol>
      </div>
    </section>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="min-w-[92px]">
      <dt className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        {icon}
        {label}
      </dt>
      <dd className="mt-1 font-display text-xl font-extrabold tabular-nums text-foreground sm:text-2xl">
        {value}
      </dd>
    </div>
  );
}

function RoadmapItem({ node, index }: { node: RoadmapNode; index: number }) {
  const topic = topicIdForConcept(node.conceptId);
  const isInteractive = (node.state === "current" || node.state === "next") && topic;

  const badge = STATE_BADGES[node.state];
  const body = (
    <div
      className={`relative flex items-center gap-4 rounded-2xl border px-4 py-4 transition-colors sm:px-5 ${node.state === "current"
          ? "border-primary/40 bg-primary/5"
          : node.state === "completed"
            ? "border-border/60 bg-white/50"
            : node.state === "next"
              ? "border-border/70 bg-white/70 hover:border-primary/30"
              : "border-border/50 bg-muted/30"
        }`}
    >
      {/* Node marker */}
      <div
        className={`relative z-[1] grid h-10 w-10 shrink-0 place-items-center rounded-full ring-4 transition-colors ${node.state === "completed"
            ? "bg-primary text-primary-foreground ring-primary/15"
            : node.state === "current"
              ? "bg-white text-primary ring-primary/25"
              : node.state === "next"
                ? "bg-white text-foreground ring-border/60"
                : "bg-muted text-muted-foreground/70 ring-transparent"
          }`}
      >
        {node.state === "completed" ? (
          <Check className="h-4 w-4" strokeWidth={3} />
        ) : node.state === "locked" ? (
          <Lock className="h-3.5 w-3.5" />
        ) : (
          <span className="text-xs font-bold tabular-nums">{index + 1}</span>
        )}
        {node.state === "current" && (
          <span className="absolute inset-0 -m-1 animate-ping rounded-full bg-primary/20" />
        )}
      </div>

      {/* Body */}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            className={`text-[10px] font-bold uppercase tracking-[0.16em] ${badge.tone}`}
          >
            {badge.label}
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            · {node.subjectName} · {node.durationMin} min
          </span>
        </div>
        <div className="mt-1 truncate font-display text-base font-bold text-foreground sm:text-[17px]">
          {node.conceptName}
        </div>
        <div className="mt-0.5 truncate text-xs text-muted-foreground">
          {node.chapterName}
        </div>

        {/* Concept completion bar (hidden for locked) */}
        {node.state !== "locked" && (
          <div className="mt-3 flex items-center gap-3">
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full rounded-full transition-[width] duration-500 ${node.state === "completed" ? "bg-primary" : "bg-primary/70"
                  }`}
                style={{ width: `${node.state === "completed" ? 100 : node.completionPct}%` }}
              />
            </div>
            <span className="w-9 shrink-0 text-right text-[11px] font-semibold tabular-nums text-muted-foreground">
              {node.state === "completed" ? 100 : node.completionPct}%
            </span>
          </div>
        )}
      </div>

      {/* Action */}
      {isInteractive && (
        <ArrowRight className="h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-0.5" />
      )}
    </div>
  );

  if (isInteractive && topic) {
    const nextConceptId = topic === "time" ? "cn-speed" : "cn-photosynthesis";
    return (
      <li>
        <Link
          to="/teaching"
          search={{ lecture: nextConceptId, subject: undefined, conceptId: undefined }}
          className="group block focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-2xl"
        >
          {body}
        </Link>
      </li>
    );
  }
  return <li>{body}</li>;
}

const STATE_BADGES: Record<NodeState, { label: string; tone: string }> = {
  completed: { label: "Completed", tone: "text-primary" },
  current: { label: "Current lesson", tone: "text-primary" },
  next: { label: "Recommended next", tone: "text-foreground/70" },
  locked: { label: "Locked", tone: "text-muted-foreground" },
};
