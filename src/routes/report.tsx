// Learning MRI Report — Parent-friendly presentation.
//
// This file only redesigns the presentation layer. It does NOT modify any
// MRI calculation, priority algorithm, or evaluation logic. It reads the
// same `LearningMRI` object and renders it in a warm, human, parent-first way.
//
// Detailed engineering-style analysis (priority scores, tier percentages,
// misconceptions, metadata) is preserved and hidden behind a "Show Detailed
// Analysis" toggle for advanced users.

import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Brain,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  FlaskConical,
  GraduationCap,
  Landmark,
  Sigma,
  Sparkles,
  Sprout,
  Target,
  TrendingUp,
} from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { EduAvatar } from "@/components/EduAvatar";
import {
  loadMRI,
  loadLatestMRI,
  fetchPreviousMRI,
  type MRIEnvelope,
} from "@/modules/diagnostic/mriStorage";
import { moderateText } from "@/modules/shared";
import { moderateOrFallback } from "@/modules/shared/moderateOrFallback";
import { firstNameOf } from "@/modules/shared/studentName";
import { useSession } from "@/modules/auth/session";
import type {
  LearningMRI,
  SubjectAnalysis,
  SubjectReadiness,
  PulseInfo,
  PulseConceptResult,
} from "@/modules/diagnostic/mri";
import {
  getConceptInfo,
  getSkillCategoryName,
  cleanConceptNameForSentence,
} from "@/modules/diagnostic/conceptDictionary";
import type { DiagnosticTier } from "@/modules/diagnostic/bank";
// Evaluation Engine integration point. The engine supplies Academic
// Performance, Class Performance, Board Analysis and Talent Intelligence.
// This route passes the MRI in and renders the result — it performs no
// scoring, grading or comparison of its own.
import { useEvaluationReport } from "@/modules/reports/evaluation";
import { EvaluationSections } from "@/modules/reports/components/EvaluationSections";
import { SectionHeader } from "@/modules/reports/components/SectionHeader";

export const Route = createFileRoute("/report")({
  head: () => ({
    meta: [
      { title: "Learning Report — Edurance" },
      {
        name: "description",
        content: "A simple, parent-friendly Learning Report from your child's diagnostic.",
      },
    ],
  }),
  component: () => (
    <AuthGuard>
      <ReportPage />
    </AuthGuard>
  ),
});

function ReportPage() {
  const navigate = useNavigate();
  const [envelope, setEnvelope] = useState<MRIEnvelope | null>(null);
  const [previousMri, setPreviousMri] = useState<LearningMRI | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // Cache-first for instant render.
    const cached = loadMRI();
    if (cached) {
      setEnvelope(cached);
      setReady(true);
    }
    // Reconcile with Supabase (source of truth). If remote has a newer or
    // first-time-on-this-device MRI, swap it in.
    loadLatestMRI({
      onRemote: (remote) => {
        if (cancelled || !remote) return;
        setEnvelope(remote);
        setReady(true);
      },
    }).then((initial) => {
      if (cancelled) return;
      if (!cached && !initial) {
        void navigate({ to: "/diagnostic" });
        return;
      }
      if (!cached && initial) {
        setEnvelope(initial);
        setReady(true);
      }
    });

    // Load previous MRI in the background
    fetchPreviousMRI().then((prev) => {
      if (!cancelled && prev) {
        setPreviousMri(prev.mri);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  if (!ready || !envelope) {
    return (
      <AppLayout>
        <div className="grid min-h-[50vh] place-items-center">
          <EduAvatar
            expression="thinking"
            size="lg"
            message="Putting your Learning Report together…"
          />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <ParentReport
        mri={envelope.mri}
        previousMri={previousMri}
        subjectNames={envelope.subjectNames}
      />
    </AppLayout>
  );
}

// ================= Parent-first layout =================

function ParentReport({
  mri,
  previousMri,
  subjectNames,
}: {
  mri: LearningMRI;
  previousMri: LearningMRI | null;
  subjectNames: Record<string, string>;
}) {
  const session = useSession();
  const studentName = firstNameOf(session.onboarding.profile?.name);
  const nameOfSubject = (id: string) => subjectNames[id] ?? id;
  const [showDetailed, setShowDetailed] = useState(false);

  const weekly = useMemo(() => estimateWeekly(mri), [mri]);

  // Evaluation Engine output. Null while loading or if the engine could not
  // run — in either case the MRI sections below render exactly as before.
  const { report: evaluationReport } = useEvaluationReport(mri);

  return (
    <div className="flex animate-fade-in flex-col gap-6">
      <Hero mri={mri} studentName={studentName} />
      {/* Engine-driven sections. Each renders its own placeholder when the
          underlying dataset is not available yet. */}
      <EvaluationSections report={evaluationReport} />
      <SubjectPerformance mri={mri} nameOfSubject={nameOfSubject} />
      {mri.pulseInfo && <WeeklyProgress pulseInfo={mri.pulseInfo} />}
      <NextSteps
        mri={mri}
        previousMri={previousMri}
        nameOfSubject={nameOfSubject}
        studentName={studentName}
      />
      <ReadinessRow mri={mri} nameOfSubject={nameOfSubject} />
      <WeeklyCard weekly={weekly} studentName={studentName} />

      {/* Chapter breakdown, root cause and predicted risk are parent-facing
          insights, not "advanced/engineering" data — unlike the
          concept-level Detailed Analysis below, they're always visible,
          not hidden behind a toggle. Wrapped together so "Share with My
          Teacher" can print exactly this scope regardless of whether the
          concept-level toggle has ever been opened. */}
      <TeacherShareScope mri={mri} nameOfSubject={nameOfSubject} studentName={studentName} />

      <div className="flex justify-center pt-2">
        <button
          type="button"
          onClick={() => setShowDetailed((v) => !v)}
          className="inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-2 text-xs font-bold uppercase tracking-wider text-primary shadow-sm hover:bg-white"
        >
          {showDetailed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              Hide Detailed Analysis
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              Show Detailed Analysis
            </>
          )}
        </button>
      </div>

      {showDetailed && (
        <DetailedAnalysis mri={mri} previousMri={previousMri} nameOfSubject={nameOfSubject} />
      )}

      {/* Primary CTA */}
      <div className="flex flex-col justify-end gap-3 pb-4 sm:flex-row">
        <Link
          to="/dashboard"
          className="rounded-2xl bg-white/80 px-6 py-3 text-center text-sm font-bold text-foreground shadow-md"
        >
          Back to Dashboard
        </Link>
        {(mri.chapter_analysis?.length ?? 0) > 0 && (
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-2xl bg-white/80 px-6 py-3 text-center text-sm font-bold text-foreground shadow-md"
          >
            Share with My Teacher
          </button>
        )}
        <Link
          to="/queue"
          className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
          style={{ background: "var(--gradient-button)" }}
        >
          View My Personalized Roadmap
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}

// ---------------- Hero (dynamic headline, no big % as focus) ----------------

function Hero({ mri, studentName }: { mri: LearningMRI; studentName: string }) {
  const pct = mri.overall_performance.overallScore;
  const grade = mri.metadata.grade;
  const gradeLabel = grade ? `Grade ${grade}` : "this grade";

  let headline: string;
  let sub: string;
  if (pct >= 80) {
    headline = `${studentName} is doing wonderfully in ${gradeLabel}!`;
    sub = "A confident start with just a few polish points to lift them even higher.";
  } else if (pct >= 60) {
    headline = `${studentName} has a solid start — a few areas to strengthen.`;
    sub = "With focused practice on the right concepts, results will lift quickly.";
  } else if (pct >= 40) {
    headline = `${studentName} is building the basics — let's focus on a few key skills.`;
    sub = "We've spotted exactly where to help. Small daily steps will make a big difference.";
  } else {
    headline = `${studentName} needs some extra support to strengthen the fundamentals.`;
    sub = "That's completely okay — a clear plan is ready to rebuild confidence gently.";
  }

  return (
    <section className="glass floating relative overflow-hidden rounded-[32px] p-6 sm:p-10">
      <div
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-30 blur-3xl"
        style={{ background: "var(--gradient-hero)" }}
      />
      <div className="relative flex flex-col gap-4">
        <EduAvatar expression="greatjob" size="lg" />
        <div className="inline-flex w-fit items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-primary shadow-sm">
          <Brain className="h-3.5 w-3.5" />
          Your child's Learning Report
        </div>
        <h1 className="max-w-3xl font-display text-3xl font-extrabold leading-tight sm:text-4xl">
          {headline}
        </h1>
        <p className="max-w-2xl text-base text-foreground/75">{sub}</p>
        <p className="text-xs text-muted-foreground">
          {mri.metadata.board ?? "—"} · {gradeLabel} ·{" "}
          {new Date(mri.metadata.generatedAt).toLocaleDateString(undefined, {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
        </p>
      </div>
    </section>
  );
}

// ---------------- Subject Performance (Strong / On Track / Needs Practice / Needs Support) ----------------

type SubjectStatus = "Strong" | "On Track" | "Needs Practice" | "Needs Support";

function subjectStatus(pct: number): SubjectStatus {
  if (pct >= 80) return "Strong";
  if (pct >= 65) return "On Track";
  if (pct >= 45) return "Needs Practice";
  return "Needs Support";
}

const STATUS_STYLE: Record<
  SubjectStatus,
  { chip: string; bar: string; ring: string; icon: string; fallback: (name: string) => string }
> = {
  Strong: {
    chip: "bg-emerald-100 text-emerald-700",
    bar: "linear-gradient(90deg, #10b981, #34d399)",
    ring: "ring-emerald-200",
    icon: "🟢",
    fallback: (n) => `${n} is confident here — keep the momentum going.`,
  },
  "On Track": {
    chip: "bg-sky-100 text-sky-700",
    bar: "linear-gradient(90deg, #0ea5e9, #38bdf8)",
    ring: "ring-sky-200",
    icon: "🔵",
    fallback: (n) => `${n} is on track. A little practice will build real mastery.`,
  },
  "Needs Practice": {
    chip: "bg-amber-100 text-amber-800",
    bar: "linear-gradient(90deg, #f59e0b, #fbbf24)",
    ring: "ring-amber-200",
    icon: "🟡",
    fallback: (n) => `${n} has the foundation — a few focused sessions will help.`,
  },
  "Needs Support": {
    chip: "bg-rose-100 text-rose-700",
    bar: "linear-gradient(90deg, #f43f5e, #fb7185)",
    ring: "ring-rose-200",
    icon: "🔴",
    fallback: (n) => `${n} needs some gentle rebuilding here. We'll go step by step.`,
  },
};

const SUBJECT_ICON: Record<string, React.ReactNode> = {
  mathematics: <Sigma className="h-5 w-5" />,
  physical_science: <FlaskConical className="h-5 w-5" />,
  biological_science: <Sprout className="h-5 w-5" />,
  social_studies: <Landmark className="h-5 w-5" />,
};

// Parent-friendly tier phrases used when calling out a specific weak concept.
const TIER_PHRASE: Record<DiagnosticTier, string> = {
  1: "foundation gaps in",
  2: "earlier-grade bridge skills like",
  3: "current-grade",
};

function weakConceptsForSubject(
  mri: LearningMRI,
  subjectId: string,
): Array<{ concept: string; name: string; tier: DiagnosticTier | null; accuracy: number }> {
  return mri.concept_analysis
    .filter((c) => c.subject === subjectId && c.attempted > 0)
    .sort((a, b) => a.accuracy - b.accuracy || b.incorrect - a.incorrect)
    .slice(0, 2)
    .filter((c) => c.accuracy < 80)
    .map((c) => ({
      concept: c.concept,
      name: getConceptInfo(c.concept, subjectId).name,
      tier: c.tier,
      accuracy: c.accuracy,
    }));
}

// Tier 1/2 read as "old ground still shaky"; tier 3 reads as "this year's
// material specifically" — a materially different message for a parent,
// not just different wording, so it's one of the axes the summary varies on.
function weakGapKind(tier: DiagnosticTier | null): "foundational" | "current" {
  return tier === 3 ? "current" : "foundational";
}

/**
 * Five sentence structures, not one template with the concept swapped in.
 * Selected (first match wins) on three signals: how many concepts are weak
 * (one vs several), whether the weakest gap is foundational or this year's
 * material, and whether the subject shows real strength elsewhere despite
 * the weak spot. Only the Strong-status branch above is exempt — it already
 * has its own dedicated phrasing.
 */
function buildSubjectSummary(
  mri: LearningMRI,
  subject: SubjectAnalysis,
  name: string,
  status: SubjectStatus,
): string {
  const subjectShort = name.split(" ")[0];
  const fallback = STATUS_STYLE[status].fallback(subjectShort);

  // Strong subjects: highlight a top strength if one exists; else fallback.
  if (status === "Strong") {
    const strong = subject.strongConcepts[0];
    if (!strong) return fallback;
    const friendly = getConceptInfo(strong, subject.subject).name;
    const raw = `${subjectShort} is confident here — especially with ${friendly}. Keep the momentum going.`;
    return moderateOrFallback(raw, friendly, strong, fallback);
  }

  const weak = weakConceptsForSubject(mri, subject.subject);
  if (weak.length === 0) return fallback;

  const [w1, w2] = weak;
  const t1 = w1.tier ? TIER_PHRASE[w1.tier] : "practice with";
  const gapKind = weakGapKind(w1.tier);
  const hasOtherStrength = subject.strongConcepts.length > 0;

  let raw: string;
  if (weak.length === 1 && hasOtherStrength) {
    // Pattern 1 — confidence contrast: solid everywhere else, one thing left.
    raw = `${subjectShort} is strong overall — just ${t1} ${w1.name} left to polish.`;
  } else if (weak.length === 1 && gapKind === "current") {
    // Pattern 2 — single gap, but it's this year's material, not old ground.
    raw = `${subjectShort} is close — ${w1.name} is this year's sticking point, not an old gap.`;
  } else if (weak.length === 1 || !w2) {
    // Pattern 3 — single foundational blocker.
    raw = `${subjectShort}'s progress is held back by one thing: ${t1} ${w1.name}. Clearing that opens up the rest.`;
  } else if (gapKind !== "current") {
    // Pattern 4 — several foundational gaps, name the top two.
    const t2 = w2.tier ? TIER_PHRASE[w2.tier] : "work on";
    raw = `${subjectShort} needs some foundational catching up — ${t1} ${w1.name} and ${t2} ${w2.name} are the two to start with.`;
  } else {
    // Pattern 5 — several gaps, at least one at this year's level.
    raw = `${subjectShort} is still settling into this year's material — ${w1.name} and ${w2.name} need the most attention right now.`;
  }

  return moderateOrFallback(raw, w1.name, w1.concept, fallback);
}

function SubjectPerformance({
  mri,
  nameOfSubject,
}: {
  mri: LearningMRI;
  nameOfSubject: (id: string) => string;
}) {
  if (mri.subject_analysis.length === 0) return null;
  return (
    <section>
      <SectionHeader
        icon={<BookOpen className="h-5 w-5" />}
        title="How your child did in each subject"
        subtitle="A simple view of strengths and where extra practice will help."
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {mri.subject_analysis.map((s) => (
          <FriendlySubjectCard
            key={s.subject}
            subject={s}
            name={nameOfSubject(s.subject)}
            mri={mri}
          />
        ))}
      </div>
    </section>
  );
}

function FriendlySubjectCard({
  subject,
  name,
  mri,
}: {
  subject: SubjectAnalysis;
  name: string;
  mri: LearningMRI;
}) {
  const status = subjectStatus(subject.percentage);
  const style = STATUS_STYLE[status];
  const icon = SUBJECT_ICON[subject.subject] ?? <BookOpen className="h-5 w-5" />;
  const summary = buildSubjectSummary(mri, subject, name, status);

  return (
    <div className={`glass flex flex-col gap-4 rounded-3xl p-5 ring-1 ${style.ring}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow"
            style={{ background: "var(--gradient-button)" }}
          >
            {icon}
          </span>
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Subject
            </div>
            <h3 className="font-display text-lg font-extrabold leading-snug">{name}</h3>
          </div>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${style.chip}`}
        >
          {style.icon} {status}
        </span>
      </div>

      <p className="text-sm leading-relaxed text-foreground/80">{summary}</p>

      <div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/70">
          <div
            className="h-full rounded-full transition-all duration-700"
            style={{ width: `${subject.percentage}%`, background: style.bar }}
          />
        </div>
        <div className="mt-1.5 text-right text-[11px] font-semibold text-muted-foreground tabular-nums">
          {subject.percentage}%
        </div>
      </div>
    </div>
  );
}

// ---------------- Next Steps (Priority concepts with friendly names) ----------------

export interface PatternInsight {
  categoryKey: string;
  categoryName: string;
  concepts: string[];
  formattedConceptList: string;
  subjectName: string;
  message: string;
}

function formatConceptList(names: string[]): string {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function getPatternInsight(mri: LearningMRI, studentName: string): PatternInsight | null {
  const weakItems: Array<{ concept: string; subject: string }> = [];
  const seen = new Set<string>();

  for (const p of mri.priority_concepts) {
    if (!seen.has(p.concept)) {
      seen.add(p.concept);
      weakItems.push({ concept: p.concept, subject: p.subject });
    }
  }

  for (const w of mri.weaknesses.concepts) {
    if (!seen.has(w.concept)) {
      seen.add(w.concept);
      weakItems.push({ concept: w.concept, subject: w.subject });
    }
  }

  if (weakItems.length < 2) return null;

  const groups = new Map<string, Array<{ concept: string; subject: string; name: string }>>();

  for (const item of weakItems) {
    const info = getConceptInfo(item.concept, item.subject);
    const cat = info.skill_category;
    const arr = groups.get(cat) ?? [];
    arr.push({ ...item, name: info.name });
    groups.set(cat, arr);
  }

  let bestCategory: string | null = null;
  let maxCount = 0;

  for (const [cat, items] of groups.entries()) {
    if (items.length >= 2 && items.length > maxCount) {
      maxCount = items.length;
      bestCategory = cat;
    }
  }

  if (!bestCategory) return null;

  const matchedItems = groups.get(bestCategory)!;
  const categoryName = getSkillCategoryName(bestCategory);

  const cleanNames: string[] = [];
  const nameSeen = new Set<string>();

  for (const item of matchedItems) {
    const cleanName = cleanConceptNameForSentence(item.name);
    if (!nameSeen.has(cleanName)) {
      nameSeen.add(cleanName);
      cleanNames.push(cleanName);
    }
  }

  if (cleanNames.length < 2) return null;

  const formattedConceptList = formatConceptList(cleanNames);
  const info = getConceptInfo(matchedItems[0].concept, matchedItems[0].subject);
  const subjectLower = (info.subject || "Mathematics").toLowerCase();

  const message = `${studentName}'s challenges with ${formattedConceptList} all point to one underlying area: ${categoryName}. Strengthening this one skill will improve several ${subjectLower} topics together.`;

  const isSafe = moderateText(message);
  const safeMessage = isSafe
    ? message
    : "Focusing on this pattern will improve performance across several related topics.";

  return {
    categoryKey: bestCategory,
    categoryName,
    concepts: cleanNames,
    formattedConceptList,
    subjectName: info.subject,
    message: safeMessage,
  };
}

function PatternInsightCard({ insight }: { insight: PatternInsight }) {
  return (
    <div
      className="glass mb-5 flex flex-col gap-3 rounded-3xl p-5 shadow-md border border-primary/20"
      style={{
        background:
          "linear-gradient(135deg, rgba(255, 255, 255, 0.95) 0%, rgba(243, 244, 246, 0.9) 100%)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-primary-foreground shadow-sm"
          style={{ background: "var(--gradient-button)" }}
        >
          <Brain className="h-3.5 w-3.5" />
          Pattern Insight
        </span>
        <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground ring-1 ring-black/5">
          {insight.categoryName}
        </span>
      </div>
      <p className="text-base font-semibold leading-relaxed text-foreground/90">
        {insight.message}
      </p>
    </div>
  );
}

interface ConceptImprovement {
  conceptId: string;
  subjectId: string;
  name: string;
  prevAccuracy: number;
  currentAccuracy: number;
  improvement: number;
  message: string;
}

function getStrongestImprovement(
  current: LearningMRI,
  previous: LearningMRI | null,
  studentName: string,
): ConceptImprovement | null {
  if (!previous) return null;

  let best: ConceptImprovement | null = null;

  for (const currConcept of current.concept_analysis) {
    if (currConcept.attempted === 0) continue;
    const prevConcept = previous.concept_analysis.find(
      (c) => c.concept === currConcept.concept && c.subject === currConcept.subject,
    );
    if (!prevConcept || prevConcept.attempted === 0) continue;

    const improvement = currConcept.accuracy - prevConcept.accuracy;
    if (improvement <= 0) continue;

    const info = getConceptInfo(currConcept.concept, currConcept.subject);
    const friendlyName = cleanConceptNameForSentence(info.name);
    const msg = `${friendlyName} improved from ${prevConcept.accuracy}% to ${currConcept.accuracy}%, representing ${studentName}'s strongest recent improvement.`;

    const isSafe = moderateText(msg, {
      conceptName: info.name,
      expectedPercentages: [prevConcept.accuracy, currConcept.accuracy],
    });

    if (!isSafe) continue;

    if (!best || improvement > best.improvement) {
      best = {
        conceptId: currConcept.concept,
        subjectId: currConcept.subject,
        name: info.name,
        prevAccuracy: prevConcept.accuracy,
        currentAccuracy: currConcept.accuracy,
        improvement,
        message: msg,
      };
    }
  }

  return best;
}

type Priority = "Fix First" | "Work On Soon" | "Keep Practising";

const PRIORITY_STYLE: Record<Priority, { chip: string; icon: string }> = {
  "Fix First": { chip: "bg-rose-100 text-rose-700", icon: "🔴" },
  "Work On Soon": { chip: "bg-amber-100 text-amber-800", icon: "🟡" },
  "Keep Practising": { chip: "bg-emerald-100 text-emerald-700", icon: "🟢" },
};

function priorityForRank(rank: number, total: number): Priority {
  if (total <= 3) return rank === 1 ? "Fix First" : "Work On Soon";
  if (rank <= Math.max(1, Math.ceil(total * 0.34))) return "Fix First";
  if (rank <= Math.max(2, Math.ceil(total * 0.67))) return "Work On Soon";
  return "Keep Practising";
}

function estLearningMinutes(accuracy: number): number {
  if (accuracy < 30) return 45;
  if (accuracy < 60) return 30;
  return 20;
}

// A meaningful gain gets ✅ even short of mastery (e.g. 25% → 60%); a
// small gain that's still weak gets ⚠️, matching EDURANCE.md Section 3.8's
// own example ("⚠️ Exponents: 30% → 35% — still needs work"). A regression
// is shown honestly, never hidden. A concept retested at an unchanged
// score is only "still needs work" if it's actually still weak — holding
// steady at or above mastery is a good outcome, not a stall, so it gets
// its own ✅ "held steady" case rather than falling into ⚠️.
const MEANINGFUL_DELTA = 15;

type PulseRowStatus = "improved" | "held" | "marginal" | "regressed";

function pulseRowStatus(r: PulseConceptResult): PulseRowStatus {
  if (r.delta < 0) return "regressed";
  if (r.delta > 0 && (r.crossedMastery || r.delta >= MEANINGFUL_DELTA)) return "improved";
  if (r.delta === 0 && r.crossedMastery) return "held";
  return "marginal";
}

function WeeklyProgress({ pulseInfo }: { pulseInfo: PulseInfo }) {
  if (pulseInfo.concepts.length === 0) return null;
  const hasImprovement = pulseInfo.concepts.some((r) => pulseRowStatus(r) === "improved");

  return (
    <section>
      <SectionHeader
        icon={<TrendingUp className="h-5 w-5" />}
        title="This week's progress"
        subtitle="Before vs. after this week's pulse check."
      />
      <div className="glass flex flex-col gap-3 rounded-3xl p-5 sm:p-6">
        {hasImprovement && <EduAvatar expression="awesome" size="md" />}
        <p className="text-sm leading-relaxed text-foreground/85">{pulseInfo.summarySentence}</p>
        <ul className="flex flex-col gap-2">
          {pulseInfo.concepts.map((r) => {
            const status = pulseRowStatus(r);
            const info = getConceptInfo(r.concept, r.subject);
            const isStrongest =
              pulseInfo.strongestImprovementConcept === r.concept &&
              pulseInfo.strongestImprovementSubject === r.subject;
            const icon = status === "regressed" ? "🔻" : status === "marginal" ? "⚠️" : "✅";
            return (
              <li
                key={`${r.subject}::${r.concept}`}
                className={`flex flex-wrap items-center gap-2 rounded-2xl px-3 py-2 text-sm font-semibold ${
                  status === "regressed"
                    ? "bg-rose-50 text-rose-900"
                    : status === "marginal"
                      ? "bg-amber-50 text-amber-900"
                      : "bg-emerald-50 text-emerald-900"
                }`}
              >
                <span>{icon}</span>
                <span className="min-w-0 flex-1">
                  {info.name}: {r.before}% → {r.after}%
                  {status !== "improved" && (
                    <span className="font-normal opacity-90">
                      {" "}
                      —{" "}
                      {status === "regressed"
                        ? "went down this week"
                        : status === "held"
                          ? "held steady"
                          : "still needs work"}
                    </span>
                  )}
                </span>
                {isStrongest && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                    ✨ Strongest Improvement
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {pulseInfo.filledFromWeak && (
          <p className="text-xs font-medium text-muted-foreground">
            Fewer than 8 concepts were touched this week, so this pulse also checked in on other
            priority concepts.
          </p>
        )}
      </div>
    </section>
  );
}

function NextSteps({
  mri,
  previousMri,
  nameOfSubject,
  studentName,
}: {
  mri: LearningMRI;
  previousMri: LearningMRI | null;
  nameOfSubject: (id: string) => string;
  studentName: string;
}) {
  const top = mri.priority_concepts.slice(0, 3);
  const insight = useMemo(() => getPatternInsight(mri, studentName), [mri, studentName]);

  const strongestImprovement = useMemo(
    () => getStrongestImprovement(mri, previousMri, studentName),
    [mri, previousMri, studentName],
  );

  if (top.length === 0 && !insight) {
    return (
      <section>
        <SectionHeader
          icon={<Target className="h-5 w-5" />}
          title="Your child's next steps"
          subtitle="No specific concepts need extra attention right now — great work!"
        />
      </section>
    );
  }
  return (
    <section>
      {insight && <PatternInsightCard insight={insight} />}
      {top.length > 0 && (
        <>
          <SectionHeader
            icon={<Target className="h-5 w-5" />}
            title="Your child's next steps"
            subtitle="The three most important concepts to focus on next."
          />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {top.map((p) => {
              const info = getConceptInfo(p.concept, p.subject);
              const priority = priorityForRank(p.rank, mri.priority_concepts.length);
              const pStyle = PRIORITY_STYLE[priority];
              const mins = estLearningMinutes(p.accuracy);

              // Check if this concept has trajectory info
              const prevConcept = previousMri?.concept_analysis.find(
                (c) => c.concept === p.concept && c.subject === p.subject && c.attempted > 0,
              );
              const hasTrajectory = !!prevConcept;
              const prevAccuracy = prevConcept?.accuracy ?? 0;

              const isStrongest =
                strongestImprovement &&
                strongestImprovement.conceptId === p.concept &&
                strongestImprovement.subjectId === p.subject;

              return (
                <div
                  key={`${p.subject}-${p.concept}-${p.rank}`}
                  className="glass flex flex-col gap-3 rounded-3xl p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${pStyle.chip}`}
                      >
                        {pStyle.icon} {priority}
                      </span>
                      {isStrongest && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 text-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider">
                          ✨ Strongest Improvement
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {nameOfSubject(p.subject)}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-extrabold leading-snug">{info.name}</h3>
                  <p className="text-sm leading-relaxed text-foreground/75">{info.description}</p>

                  {/* Accuracy/Progress Section if previousMri exists */}
                  {previousMri && (
                    <div className="mt-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
                        <span>Accuracy</span>
                        <span className="tabular-nums font-bold">
                          {hasTrajectory ? `${prevAccuracy}% → ${p.accuracy}%` : `${p.accuracy}%`}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/70">
                        <div
                          className="h-full rounded-full transition-all duration-700"
                          style={{
                            width: `${p.accuracy}%`,
                            background: hasTrajectory
                              ? "linear-gradient(90deg, #10b981, #34d399)"
                              : "linear-gradient(90deg, #f59e0b, #fbbf24)",
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Trajectory message below accuracy/progress section */}
                  {isStrongest && strongestImprovement && (
                    <p className="mt-1 text-xs font-medium text-emerald-700 leading-relaxed bg-emerald-50 p-2.5 rounded-2xl border border-emerald-100/50">
                      {strongestImprovement.message}
                    </p>
                  )}

                  <div className="mt-auto inline-flex items-center gap-1.5 rounded-full bg-white/70 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground w-fit">
                    <Clock className="h-3 w-3" />~{mins} min of learning
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

// ---------------- Readiness row ----------------

const READINESS_MAP: Record<SubjectReadiness, { label: string; icon: string; chip: string }> = {
  ready: {
    label: "Ready to Advance",
    icon: "🟢",
    chip: "bg-emerald-100 text-emerald-700",
  },
  needs_reinforcement: {
    label: "On Track with Gaps",
    icon: "🟡",
    chip: "bg-amber-100 text-amber-800",
  },
  needs_foundation: {
    label: "Needs Support",
    icon: "🔴",
    chip: "bg-rose-100 text-rose-700",
  },
};

function ReadinessRow({
  mri,
  nameOfSubject,
}: {
  mri: LearningMRI;
  nameOfSubject: (id: string) => string;
}) {
  if (mri.readiness.length === 0) return null;
  return (
    <section>
      <SectionHeader
        icon={<Compass className="h-5 w-5" />}
        title="Ready for this year's learning?"
        subtitle="A quick readiness snapshot per subject."
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {mri.readiness.map((r) => {
          const m = READINESS_MAP[r.readiness];
          return (
            <div
              key={r.subject}
              className="glass flex items-center justify-between gap-3 rounded-2xl p-4"
            >
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Subject
                </div>
                <div className="truncate text-base font-extrabold">{nameOfSubject(r.subject)}</div>
              </div>
              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${m.chip}`}
              >
                {m.icon} {m.label}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ---------------- Weekly card ----------------

interface WeeklyEstimate {
  minutes: number;
  sessions: number;
  hoursLabel: string;
}

function estimateWeekly(mri: LearningMRI): WeeklyEstimate {
  const top = mri.priority_concepts.slice(0, 5);
  const minutes = Math.min(
    240,
    Math.max(
      60,
      top.reduce((s, p) => s + estLearningMinutes(p.accuracy), 0),
    ),
  );
  const sessions = Math.max(3, Math.min(5, Math.round(minutes / 25)));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const hoursLabel =
    h === 0 ? `${m} minutes` : m === 0 ? `${h} hour${h > 1 ? "s" : ""}` : `${h}h ${m}m`;
  return { minutes, sessions, hoursLabel };
}

function WeeklyCard({ weekly, studentName }: { weekly: WeeklyEstimate; studentName: string }) {
  return (
    <section className="glass floating rounded-[28px] p-6 sm:p-8">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <span
            className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow"
            style={{ background: "var(--gradient-button)" }}
          >
            <CalendarClock className="h-5 w-5" />
          </span>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
              This Week
            </div>
            <h2 className="mt-0.5 font-display text-2xl font-extrabold leading-tight">
              About {weekly.hoursLabel} of focused learning
            </h2>
            <p className="mt-1 max-w-xl text-sm text-foreground/75">
              We suggest {weekly.sessions} short sessions this week to help {studentName} make
              steady progress on the concepts above.
            </p>
          </div>
        </div>
        <Link
          to="/queue"
          className="inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
          style={{ background: "var(--gradient-button)" }}
        >
          See the plan
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}

// ---------------- Section helpers ----------------

// SectionHeader now lives in @/modules/reports/components/SectionHeader and is
// shared with the Evaluation Engine sections, so both render identically.

// ================= Detailed (advanced) view =================
// Preserved for advanced users. Hidden by default. Uses friendly concept
// names throughout — but keeps engineering fields (accuracy %, correct
// counts) so the underlying data is still inspectable.

const PARENT_TIER_LABEL: Record<DiagnosticTier, string> = {
  1: "Earlier Grade Basics",
  2: "Connecting Concepts",
  3: "This Year's Learning",
};

// Misconception tags are internal slugs authored by subject teachers
// (e.g. "sphere_volume_formula") — never shown raw. No dictionary exists
// for these yet, so fall back to the same title-case-and-despace rule the
// spec uses for undocumented concept slugs.
function humanizeMisconception(tag: string): string {
  return tag
    .split("_")
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}

// ---------------- Chapter-wise breakdown (display layer over chapter_analysis) ----------------
// Purely presentational — reads mri.chapter_analysis, which is empty for any
// board/grade without an authoritative chapter list yet (see mri.ts). This
// section renders nothing at all in that case so the report falls back
// cleanly to the concept-level view below it.

type ChapterStatus = "Strong" | "Needs Practice" | "Needs Support";

function chapterStatus(accuracy: number): ChapterStatus {
  if (accuracy >= 80) return "Strong";
  if (accuracy >= 60) return "Needs Practice";
  return "Needs Support";
}

const CHAPTER_STATUS_STYLE: Record<ChapterStatus, { chip: string; icon: string }> = {
  Strong: { chip: "bg-emerald-100 text-emerald-700", icon: "🟢" },
  "Needs Practice": { chip: "bg-amber-100 text-amber-800", icon: "🟡" },
  "Needs Support": { chip: "bg-rose-100 text-rose-700", icon: "🔴" },
};

function ChapterBreakdown({
  mri,
  nameOfSubject,
}: {
  mri: LearningMRI;
  nameOfSubject: (id: string) => string;
}) {
  // Defensive default: older stored MRIs (saved before this field existed)
  // are cast straight from Supabase JSON with no runtime validation, so
  // they may genuinely lack this key even though the type says otherwise.
  const chapters = mri.chapter_analysis ?? [];
  if (chapters.length === 0) return null;

  // Group by subject, preserving the same subject order as the rest of
  // the report rather than whatever order chapters happen to appear in.
  const bySubject = new Map<string, typeof chapters>();
  for (const c of chapters) {
    const list = bySubject.get(c.subject) ?? [];
    list.push(c);
    bySubject.set(c.subject, list);
  }
  const subjectOrder = mri.subject_analysis.map((s) => s.subject);
  const orderedSubjects = [...bySubject.keys()].sort(
    (a, b) => subjectOrder.indexOf(a) - subjectOrder.indexOf(b),
  );

  // "This test covered N of M chapters" — only for subjects with a known
  // roster (TS SSC Grade 10 today). A parent shouldn't assume silence on
  // a chapter means it's fine; this makes the gap explicit.
  const coverageBySubject = new Map((mri.chapter_coverage ?? []).map((c) => [c.subject, c]));

  return (
    <section className="glass rounded-3xl p-5 sm:p-6">
      <header className="mb-5 flex items-start gap-3">
        <span
          className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow"
          style={{ background: "var(--gradient-button)" }}
        >
          <BookOpen className="h-5 w-5" />
        </span>
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
            Chapter-wise Breakdown
          </div>
          <h2 className="font-display text-xl font-extrabold sm:text-2xl">
            How your child did, chapter by chapter
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Questions correct out of total, for each chapter tested this diagnostic.
          </p>
        </div>
      </header>

      <div className="flex flex-col gap-4">
        {orderedSubjects.map((subjectId) => {
          const subjectChapters = (bySubject.get(subjectId) ?? []).sort(
            (a, b) => a.accuracy - b.accuracy || a.chapter.localeCompare(b.chapter),
          );
          const coverage = coverageBySubject.get(subjectId);
          return (
            <div key={subjectId} className="rounded-3xl bg-white/60 p-4 sm:p-5">
              <h3
                className={`flex items-center gap-2 font-display text-lg font-extrabold ${coverage ? "mb-1" : "mb-3"}`}
              >
                <GraduationCap className="h-4 w-4 text-primary" />
                {nameOfSubject(subjectId)}
              </h3>
              {coverage && (
                <p className="mb-3 text-xs text-muted-foreground">
                  This test covered {coverage.tested} of {coverage.total} {nameOfSubject(subjectId)}{" "}
                  chapters.
                </p>
              )}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {subjectChapters.map((c) => {
                  const status = chapterStatus(c.accuracy);
                  const style = CHAPTER_STATUS_STYLE[status];
                  return (
                    <div
                      key={c.chapter}
                      className="glass flex items-center justify-between gap-3 rounded-2xl p-4"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold">{c.chapter}</div>
                        <div className="text-[11px] font-semibold text-muted-foreground tabular-nums">
                          {c.correct}/{Math.max(1, c.attempted)} correct
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${style.chip}`}
                      >
                        {style.icon} {status}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ---------------- Root cause (Layer 3) ----------------
// Purely presentational over mri.chapter_root_causes. A "confirmed" root
// cause (prerequisite chapter was also tested and is itself weak) reads as
// a plain statement; an inferred one (prerequisite has zero authored
// questions, so it could never be tested) is explicitly labeled "likely"
// so the report never overstates a 0.6-confidence guess as fact.

function RootCauseSection({ mri }: { mri: LearningMRI }) {
  const causes = mri.chapter_root_causes ?? [];
  if (causes.length === 0) return null;

  return (
    <section className="glass rounded-3xl p-5 sm:p-6">
      <header className="mb-5 flex items-start gap-3">
        <span
          className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow"
          style={{ background: "var(--gradient-hero)" }}
        >
          <Compass className="h-5 w-5" />
        </span>
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
            Root Cause
          </div>
          <h2 className="font-display text-xl font-extrabold sm:text-2xl">
            Why a weak chapter is weak
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Some gaps trace back to an earlier chapter this one builds on.
          </p>
        </div>
      </header>

      <div className="flex flex-col gap-3">
        {causes.map((c) => {
          const key = `${c.subject}-${c.chapter}`;
          const raw = c.confirmed
            ? `${c.chapter} is weak — but the root cause is ${c.rootCauseChapter}, which ${c.chapter} builds on. Fix that first.`
            : `${c.chapter} is weak — the likely root cause is ${c.rootCauseChapter}, which ${c.chapter} builds on. Fix that first.`;
          const fallback = c.confirmed
            ? `${c.chapter} needs work, and so does ${c.rootCauseChapter}, which it builds on.`
            : `${c.chapter} needs work — ${c.rootCauseChapter} is a likely root cause worth checking.`;
          // Empty conceptName deliberately skips moderateOrFallback's
          // concept-dictionary hallucination check — that check validates
          // against conceptDictionaryData.ts's ~150 CONCEPT names, a
          // different, unrelated namespace from chapter names (which have
          // no dictionary of their own). Chapter names here come straight
          // from the same static, hand-authored roster chapter_analysis
          // itself was built from, never from freeform/AI text, so there
          // is nothing to check a chapter name against — every other
          // safety check (profanity, self-harm, violence, length, etc.)
          // still applies.
          const text = moderateOrFallback(raw, "", key, fallback);
          return (
            <div key={key} className="flex items-start gap-3 rounded-2xl bg-white/60 p-4">
              <span className="mt-0.5 shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-700">
                {c.confirmed ? "Confirmed" : "Likely"}
              </span>
              <p className="text-sm leading-relaxed text-foreground/85">{text}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ---------------- Predicted risk (Layer 6) ----------------
// Purely presentational over mri.chapter_predicted_risks. Framed as
// "worth revising before the class reaches it" — never "will fail" or "at
// risk of failing." Only ever built from a CONFIRMED weak prerequisite
// (measured, not inferred) — predicting forward from an unmeasured guess
// would be inference stacked on inference.

function PredictedRiskSection({ mri, studentName }: { mri: LearningMRI; studentName: string }) {
  const risks = mri.chapter_predicted_risks ?? [];
  if (risks.length === 0) return null;

  return (
    <section className="glass rounded-3xl p-5 sm:p-6">
      <header className="mb-5 flex items-start gap-3">
        <span
          className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow"
          style={{ background: "var(--gradient-button)" }}
        >
          <TrendingUp className="h-5 w-5" />
        </span>
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
            Predicted Risk
          </div>
          <h2 className="font-display text-xl font-extrabold sm:text-2xl">
            Worth getting ahead of
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Chapters not yet reached that build on something still shaky today.
          </p>
        </div>
      </header>

      <div className="flex flex-col gap-3">
        {risks.map((r) => {
          const key = `${r.subject}-${r.chapter}`;
          const raw = `Coming up: ${r.chapter}. ${studentName} currently has a gap in ${r.weakPrerequisiteChapter}, which ${r.chapter} builds on. Worth revising before the class reaches it.`;
          const fallback = `Coming up: ${r.chapter}, which builds on ${r.weakPrerequisiteChapter} — worth revising before the class reaches it.`;
          // Empty conceptName — see RootCauseSection's comment above;
          // chapter names aren't in the concept-name dictionary this check
          // validates against, so there's nothing for it to check here.
          const text = moderateOrFallback(raw, "", key, fallback);
          return (
            <div key={key} className="flex items-start gap-3 rounded-2xl bg-white/60 p-4">
              <span className="mt-0.5 shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                Coming Up
              </span>
              <p className="text-sm leading-relaxed text-foreground/85">{text}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ---------------- Teacher-share scope (chapter breakdown + root cause + predicted risk) ----------------
// Wraps exactly the three sections "Share with My Teacher" should print.
// Visible in normal browsing too (these are parent-facing insights, not
// hidden/advanced data) — the id is only what the print stylesheet in
// ParentReport's parent scope targets. Renders nothing at all when there's
// no chapter data for this board/grade.

function TeacherShareScope({
  mri,
  nameOfSubject,
  studentName,
}: {
  mri: LearningMRI;
  nameOfSubject: (id: string) => string;
  studentName: string;
}) {
  if ((mri.chapter_analysis ?? []).length === 0) return null;

  return (
    <div id="teacher-share-report" className="flex flex-col gap-6">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #teacher-share-report, #teacher-share-report * { visibility: visible !important; }
          #teacher-share-report { position: absolute; inset: 0; margin: 0; padding: 24px; }
        }
      `}</style>
      <div className="text-xs text-muted-foreground">
        <span className="font-bold text-foreground">{studentName}</span>
        {" · "}
        {mri.metadata.board ?? "—"} · Grade {mri.metadata.grade ?? "—"} ·{" "}
        {new Date(mri.metadata.generatedAt).toLocaleDateString(undefined, {
          day: "numeric",
          month: "short",
          year: "numeric",
        })}
      </div>
      <ChapterBreakdown mri={mri} nameOfSubject={nameOfSubject} />
      <RootCauseSection mri={mri} />
      <PredictedRiskSection mri={mri} studentName={studentName} />
    </div>
  );
}

function DetailedAnalysis({
  mri,
  previousMri,
  nameOfSubject,
}: {
  mri: LearningMRI;
  previousMri: LearningMRI | null;
  nameOfSubject: (id: string) => string;
}) {
  return (
    <section className="glass rounded-3xl p-5 sm:p-6">
      <header className="mb-5 flex items-start gap-3">
        <span
          className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow"
          style={{ background: "var(--gradient-hero)" }}
        >
          <Sparkles className="h-5 w-5" />
        </span>
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
            Detailed Analysis
          </div>
          <h2 className="font-display text-xl font-extrabold sm:text-2xl">
            Concept-by-concept breakdown
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            All the concepts we looked at, grouped by subject and difficulty band.
          </p>
        </div>
      </header>

      <div className="flex flex-col gap-4">
        {mri.tier_analysis.map((t) => (
          <div key={t.subject} className="rounded-3xl bg-white/60 p-4 sm:p-5">
            <h3 className="mb-3 flex items-center gap-2 font-display text-lg font-extrabold">
              <GraduationCap className="h-4 w-4 text-primary" />
              {nameOfSubject(t.subject)}
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {t.tiers.map((tier) => (
                <div key={tier.tier} className="glass rounded-2xl p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-primary">
                    {PARENT_TIER_LABEL[tier.tier]}
                  </div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="font-display text-2xl font-extrabold tabular-nums">
                      {tier.percentage}%
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {tier.correct}/{Math.max(1, tier.attempted)} correct
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/70">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${tier.percentage}%`,
                        background: "linear-gradient(90deg,#10b981,#34d399)",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {mri.priority_concepts.length > 0 && (
        <div className="mt-6">
          <h3 className="mb-3 flex items-center gap-2 font-display text-lg font-extrabold">
            <Sprout className="h-4 w-4 text-primary" />
            All focus concepts (in order)
          </h3>
          <div className="overflow-hidden rounded-2xl bg-white/70">
            <table className="w-full text-left text-sm">
              <thead className="bg-white/60 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Concept</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Band</th>
                  <th className="px-4 py-3">Accuracy</th>
                  <th className="px-4 py-3">Common mistake</th>
                  <th className="px-4 py-3">Focus level</th>
                </tr>
              </thead>
              <tbody>
                {mri.priority_concepts.map((p) => {
                  const info = getConceptInfo(p.concept, p.subject);
                  const priority = priorityForRank(p.rank, mri.priority_concepts.length);
                  const pStyle = PRIORITY_STYLE[priority];

                  const prevConcept = previousMri?.concept_analysis.find(
                    (c) => c.concept === p.concept && c.subject === p.subject && c.attempted > 0,
                  );
                  const hasTrajectory = !!prevConcept;
                  const prevAccuracy = prevConcept?.accuracy ?? 0;

                  return (
                    <tr
                      key={`${p.subject}-${p.concept}-${p.rank}`}
                      className="border-t border-white/60"
                    >
                      <td className="px-4 py-3 font-semibold">{info.name}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {nameOfSubject(p.subject)}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {p.tier ? PARENT_TIER_LABEL[p.tier] : "—"}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {hasTrajectory ? `${prevAccuracy}% → ${p.accuracy}%` : `${p.accuracy}%`}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {p.topMisconception ? humanizeMisconception(p.topMisconception) : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${pStyle.chip}`}
                        >
                          {pStyle.icon} {priority}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
