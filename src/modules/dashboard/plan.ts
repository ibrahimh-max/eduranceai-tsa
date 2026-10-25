// What the Student Dashboard should say and offer, decided in one pure
// function. The route gathers real data (MRI, diagnostic session, per-subject
// completion counts) and hands it here; this module owns the editorial and
// hierarchy decisions per learner stage, and returns a plan the components
// render verbatim.
//
// Pure on purpose: every stage rule below is unit-tested without a DOM, which
// is what keeps the honesty rules enforceable. Two of those rules exist
// because the content behind them does not exist yet:
//
//   * Building Basics must never claim a complete Grade 1-5 curriculum. What
//     ships today is the same foundational Reading/Writing/Numbers practice as
//     Starting Out, so it is labelled as foundational practice.
//   * Growing Skills (Grades 6-8) must never present the early-years Numbers
//     scene as grade-level mathematics. It is therefore excluded from that
//     stage's worlds entirely, and the literacy scenes that remain are
//     labelled foundational.
//
// Nothing here invents a number. Percentages, streaks and charts are
// deliberately absent: the repository has no streak data, and the only
// roadmap progress field available is never populated (see
// modules/roadmap/generator.ts). Counts come from real completion records.

import type { LearningLevel, LearningStage } from "@/types";
import { learningLevelLabel } from "@/modules/students/learningPlacement";
import { buildDayPlan, type DayActivity } from "@/modules/dayPlan";

/** Routes the Dashboard is allowed to send a learner to. */
export type DashboardRoute =
  | "/reading"
  | "/writing"
  | "/math"
  | "/diagnostic"
  | "/report"
  | "/queue"
  | "/roadmap"
  | "/parent"
  | "/pulse";

export type SubjectId = "reading" | "writing" | "numbers";

export interface SubjectProgress {
  /** Items finished, from real completion records. */
  completed: number;
  /** Items in the registry for this subject. */
  total: number;
  /** Label of the next unfinished item, when one is known. */
  nextLabel: string | null;
  /** What `total` counts, e.g. "letters", when it is scoped to one stage of
   *  the subject rather than the whole registry. */
  unit?: string;
}

export interface DashboardInputs {
  name: string;
  stage: LearningStage;
  level: LearningLevel;
  /** Local hour (0-23), for the greeting. */
  hour: number;
  /** True once a Learning MRI exists for this learner. */
  hasDiagnostic: boolean;
  /** Highest-priority concept label from the MRI, when there is one. */
  topPriorityConcept: string | null;
  /** How many priority concepts the MRI listed. */
  priorityConceptCount: number;
  /** Overall diagnostic score, when a Learning MRI exists. */
  diagnosticScore: number | null;
  /** The diagnostic's real time limit, from its engine constant. */
  diagnosticMinutes: number;
  reading: SubjectProgress;
  writing: SubjectProgress;
  numbers: SubjectProgress;
  pulseDue: boolean;
  /** Items marked for review today (lessonFlow/reviewMarks). */
  dueReviews?: number;
  /** The next few unfinished letters and numbers, for today's plan. */
  nextLetters?: string[];
  nextNumbers?: string[];
}

export interface PrimaryAction {
  kind: "continue-subject" | "start-subject" | "diagnostic" | "next-step";
  eyebrow: string;
  title: string;
  detail: string;
  cta: string;
  to: DashboardRoute;
}

export interface SubjectWorld {
  id: SubjectId;
  name: string;
  to: DashboardRoute;
  /** What the learner is up to, or an honest "not started yet". */
  status: string;
  cta: "Start" | "Continue";
  started: boolean;
  completed: number;
  total: number;
  unit?: string;
}

export interface ProgressStat {
  label: string;
  value: string;
}

export interface ProgressSummary {
  heading: string;
  stats: ProgressStat[];
  /** Shown instead of stats when there is genuinely nothing yet. */
  emptyMessage: string | null;
}

export interface SecondaryLink {
  label: string;
  description: string;
  to: DashboardRoute;
}

export interface DashboardPlan {
  greeting: string;
  supportLine: string;
  /** Context chip, e.g. "Kindergarten". */
  contextLabel: string;
  /** An existing EduAvatar expression — no new artwork. */
  eduExpression: "wave" | "happy" | "idea" | "reading" | "greatjob";
  primary: PrimaryAction;
  worldsHeading: string | null;
  /** Empty for stages whose scenes would misrepresent the content level. */
  worlds: SubjectWorld[];
  /** Honest caveat about what the worlds above actually are. */
  worldsNote: string | null;
  progress: ProgressSummary;
  secondaryHeading: string;
  secondary: SecondaryLink[];
  /** Today's 6-7 short activities (dayPlan), for the early-years stages;
   *  null where the early-years scenes are not the learner's work. */
  todayPlan: DayActivity[] | null;
}

const SUBJECT_META: Record<SubjectId, { name: string; to: DashboardRoute }> = {
  reading: { name: "Reading", to: "/reading" },
  writing: { name: "Writing", to: "/writing" },
  numbers: { name: "Numbers", to: "/math" },
};

function greetingFor(hour: number, name: string): string {
  const part = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  return `${part}, ${name}`;
}

function world(id: SubjectId, progress: SubjectProgress): SubjectWorld {
  const started = progress.completed > 0;
  const meta = SUBJECT_META[id];
  const status = started
    ? progress.nextLabel
      ? `Next: ${progress.nextLabel}`
      : `${progress.completed} of ${progress.total} ${progress.unit ?? "done"}`
    : "Not started yet";
  return {
    id,
    name: meta.name,
    to: meta.to,
    status,
    cta: started ? "Continue" : "Start",
    started,
    completed: progress.completed,
    total: progress.total,
    unit: progress.unit,
  };
}

/** The subject to continue: the one with the most finished items, ties going
 *  to the earlier subject in the fixed Reading → Writing → Numbers order. */
function subjectToContinue(worlds: SubjectWorld[]): SubjectWorld | null {
  let best: SubjectWorld | null = null;
  for (const candidate of worlds) {
    if (!candidate.started) continue;
    if (!best || candidate.completed > best.completed) best = candidate;
  }
  return best;
}

function practiceProgress(heading: string, worlds: SubjectWorld[]): ProgressSummary {
  const anyStarted = worlds.some((w) => w.started);
  return {
    heading,
    stats: anyStarted
      ? worlds
          .filter((w) => w.started)
          .map((w) => ({
            label: w.name,
            value: `${w.completed} of ${w.total} ${w.unit ?? "done"}`,
          }))
      : [],
    emptyMessage: anyStarted
      ? null
      : "Nothing practised yet — pick a world above and your progress will show up here.",
  };
}

function practicePrimary(worlds: SubjectWorld[], stage: LearningStage): PrimaryAction {
  const resume = subjectToContinue(worlds);
  const foundational = stage === "building_basics" || stage === "growing_skills";
  if (resume) {
    return {
      kind: "continue-subject",
      eyebrow: "Continue learning",
      title: `Continue ${resume.name}`,
      detail: resume.status,
      cta: `Continue ${resume.name}`,
      to: resume.to,
    };
  }
  const first = worlds[0];
  return {
    kind: "start-subject",
    eyebrow: foundational ? "Start here" : "Let's begin",
    title: `Start with ${first.name}`,
    detail: foundational
      ? "A short foundational session to begin with."
      : "A short session to get going.",
    cta: `Start ${first.name}`,
    to: first.to,
  };
}

function diagnosticPrimary(input: DashboardInputs): PrimaryAction | null {
  // No "resume" state is offered: the diagnostic flow keeps its progress in
  // component state and never persists a session (session.ts's saveSession
  // has no callers), so a resume prompt would be fabricated.
  if (!input.hasDiagnostic) {
    return {
      kind: "diagnostic",
      eyebrow: "Start here",
      title: "Take your diagnostic",
      detail: `About ${input.diagnosticMinutes} minutes. It builds your Learning MRI and your roadmap.`,
      cta: "Start diagnostic",
      to: "/diagnostic",
    };
  }
  return null;
}

function nextStepPrimary(input: DashboardInputs): PrimaryAction {
  return {
    kind: "next-step",
    eyebrow: "Here's what to work on next",
    title: input.topPriorityConcept
      ? input.topPriorityConcept
      : "Continue your personalised roadmap",
    detail: input.topPriorityConcept
      ? "Top priority from your Learning MRI."
      : "Your Learning MRI is ready and your roadmap is waiting.",
    cta: "Open my roadmap",
    to: "/queue",
  };
}

function diagnosticProgress(input: DashboardInputs): ProgressSummary {
  if (!input.hasDiagnostic) {
    return {
      heading: "Your progress",
      stats: [],
      emptyMessage: "Take your diagnostic to unlock your Learning MRI and personalised roadmap.",
    };
  }
  const stats: ProgressStat[] = [];
  if (input.diagnosticScore !== null) {
    stats.push({ label: "Diagnostic score", value: `${Math.round(input.diagnosticScore)}%` });
  }
  if (input.priorityConceptCount > 0) {
    stats.push({
      label: "Priority concepts",
      value: String(input.priorityConceptCount),
    });
  }
  return {
    heading: "Your progress",
    stats,
    emptyMessage: stats.length === 0 ? "Your Learning MRI is ready to view." : null,
  };
}

function diagnosticSecondary(input: DashboardInputs): SecondaryLink[] {
  const links: SecondaryLink[] = [];
  if (input.hasDiagnostic) {
    links.push({
      label: "Learning MRI",
      description: "Your full diagnostic report",
      to: "/report",
    });
    links.push({ label: "Roadmap", description: "Every phase, in order", to: "/queue" });
    if (input.pulseDue) {
      links.push({
        label: "Weekly check",
        description: "A quick 10-question check-in",
        to: "/pulse",
      });
    }
    links.push({
      label: "Retake diagnostic",
      description: "Start a fresh assessment",
      to: "/diagnostic",
    });
  }
  links.push({ label: "Parents", description: "Progress for grown-ups", to: "/parent" });
  return links;
}

function practiceSecondary(worlds: SubjectWorld[]): SecondaryLink[] {
  const links: SecondaryLink[] = [];
  if (worlds.some((w) => w.started)) {
    links.push({
      label: "Next Up",
      description: "What to practise next, and why",
      to: "/roadmap",
    });
  }
  links.push({ label: "Parents", description: "Progress for grown-ups", to: "/parent" });
  return links;
}

export function buildDashboardPlan(input: DashboardInputs): DashboardPlan {
  const greeting = greetingFor(input.hour, input.name);
  const contextLabel = learningLevelLabel(input.level);
  const base = { greeting, contextLabel };

  if (input.stage === "starting_out" || input.stage === "building_basics") {
    const worlds = [
      world("reading", input.reading),
      world("writing", input.writing),
      world("numbers", input.numbers),
    ];
    const foundational = input.stage === "building_basics";
    const todayPlan = buildDayPlan({
      readingDone: input.reading.completed,
      writingDone: input.writing.completed,
      numbersDone: input.numbers.completed,
      dueReviews: input.dueReviews ?? 0,
      nextLetters: input.nextLetters,
      nextNumbers: input.nextNumbers,
    });
    return {
      ...base,
      todayPlan,
      supportLine: foundational
        ? "Let's strengthen the basics today."
        : "Pick a world and let's read, write and count together.",
      eduExpression: worlds.some((w) => w.started) ? "happy" : "wave",
      primary: practicePrimary(worlds, input.stage),
      worldsHeading: foundational ? "Foundational practice" : "Learning worlds",
      worlds,
      worldsNote: foundational
        ? "Foundational Reading, Writing and Numbers practice — not a full Grade 1–5 curriculum yet."
        : null,
      progress: practiceProgress(foundational ? "Keep building" : "Your practice", worlds),
      secondaryHeading: "Also here",
      secondary: practiceSecondary(worlds),
    };
  }

  if (input.stage === "growing_skills") {
    // Grades 6-8: the early-years Numbers scene is deliberately NOT offered
    // here, because it is not grade-level mathematics.
    const worlds = [world("reading", input.reading), world("writing", input.writing)];
    const primary = diagnosticPrimary(input) ?? nextStepPrimary(input);
    return {
      ...base,
      // Deliberately not "here's what to work on next" — that is the primary
      // panel's eyebrow directly below, and repeating it reads as filler.
      supportLine: input.hasDiagnostic
        ? "Your Learning MRI is ready."
        : "Start with a diagnostic so we can find your gaps.",
      eduExpression: input.hasDiagnostic ? "idea" : "wave",
      primary,
      todayPlan: null,
      worldsHeading: "Foundational literacy practice",
      worlds,
      worldsNote:
        "Reading and Writing practice is foundational. Grade 6–8 subject content isn't available yet — your diagnostic and roadmap cover that.",
      progress: diagnosticProgress(input),
      secondaryHeading: "Also here",
      secondary: diagnosticSecondary(input),
    };
  }

  // high_school (Grades 9-10): diagnostic, Learning MRI and roadmap only. The
  // early-years scenes are not surfaced at all.
  const primary = diagnosticPrimary(input) ?? nextStepPrimary(input);
  return {
    ...base,
    supportLine: input.hasDiagnostic
      ? "Your Learning MRI is ready."
      : "Start with a diagnostic so we can build your roadmap.",
    eduExpression: input.hasDiagnostic ? "idea" : "wave",
    primary,
    todayPlan: null,
    worldsHeading: null,
    worlds: [],
    worldsNote: null,
    progress: diagnosticProgress(input),
    secondaryHeading: "Also here",
    secondary: diagnosticSecondary(input),
  };
}
