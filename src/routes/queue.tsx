import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  Flag,
  GraduationCap,
  Layers,
  Loader2,
  Milestone,
  ShieldAlert,
  Sparkles,
  Star,
} from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { loadMRI, loadLatestMRI, type MRIEnvelope } from "@/modules/diagnostic/mriStorage";
import {
  generatePersonalizedRoadmap,
  type PersonalizedRoadmap,
  type RoadmapPhase,
  type RoadmapStatus,
  type RoadmapSubjectGroup,
  type RoadmapConcept,
} from "@/modules/roadmap";
import { getConceptInfo } from "@/modules/diagnostic/conceptDictionary";
import { roadmapProgress } from "@/modules/roadmap/progress";
import { useSession } from "@/modules/auth/session";
import { isAdminEmail } from "@/modules/auth/adminAccess";

export const Route = createFileRoute("/queue")({
  head: () => ({
    meta: [
      { title: "Personalized Learning Roadmap — Edurance" },
      {
        name: "description",
        content:
          "A step-by-step study plan built from your child's Learning Report.",
      },
    ],
  }),
  component: () => (
    <AuthGuard>
      <RoadmapPage />
    </AuthGuard>
  ),
});

function RoadmapPage() {
  const navigate = useNavigate();
  const [roadmap, setRoadmap] = useState<PersonalizedRoadmap | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let readyTimer: number | undefined;

    const applyEnvelope = (envelope: MRIEnvelope) => {
      if (cancelled) return;
      const generated = generatePersonalizedRoadmap({
        mri: envelope.mri,
        subjectNames: envelope.subjectNames,
      });
      setRoadmap(generated);
      if (!ready) {
        readyTimer = window.setTimeout(() => {
          if (!cancelled) setReady(true);
        }, 400);
      }
    };

    const cached = loadMRI();
    if (cached) applyEnvelope(cached);

    loadLatestMRI({
      onRemote: (remote) => {
        if (remote) applyEnvelope(remote);
      },
    }).then((initial) => {
      if (cancelled) return;
      if (!cached && !initial) {
        void navigate({ to: "/diagnostic" });
        return;
      }
      if (!cached && initial) applyEnvelope(initial);
    });

    return () => {
      cancelled = true;
      if (readyTimer !== undefined) window.clearTimeout(readyTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

  if (!roadmap || !ready) {
    return (
      <AppLayout>
        <GeneratingScreen />
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <RoadmapView roadmap={roadmap} />
    </AppLayout>
  );
}

// ---------- View ----------

function RoadmapView({ roadmap }: { roadmap: PersonalizedRoadmap }) {
  const phasesWithContent = useMemo(
    () => roadmap.phases.filter((p) => p.conceptCount > 0),
    [roadmap],
  );

  const startHere = useMemo(() => {
    // First 3 concepts of the first non-empty phase, ordered by priority.
    const firstPhase = phasesWithContent[0];
    if (!firstPhase) return [] as RoadmapConcept[];
    return [...firstPhase.concepts]
      .sort((a, b) => {
        const ar = a.priorityRank ?? 999;
        const br = b.priorityRank ?? 999;
        return ar - br;
      })
      .slice(0, 3);
  }, [phasesWithContent]);

  return (
    <div className="animate-fade-in flex flex-col gap-6">
      <Header roadmap={roadmap} />
      {startHere.length > 0 && <StartHere concepts={startHere} />}
      <SummaryStrip roadmap={roadmap} />
      {phasesWithContent.length === 0 ? (
        <EmptyRoadmap />
      ) : (
        <PhaseTimeline phases={phasesWithContent} board={roadmap.student.board} />
      )}
      <Footer />
    </div>
  );
}

// ---------- Header ----------

const STATUS_STYLES: Record<
  RoadmapStatus,
  { chip: string; icon: React.ReactNode; label: string }
> = {
  ready: {
    chip: "bg-emerald-100 text-emerald-700",
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
    label: "🟢 Ready to Advance",
  },
  needs_reinforcement: {
    chip: "bg-amber-100 text-amber-800",
    icon: <Milestone className="h-3.5 w-3.5" />,
    label: "🟡 On Track with Gaps",
  },
  needs_foundation: {
    chip: "bg-rose-100 text-rose-700",
    icon: <ShieldAlert className="h-3.5 w-3.5" />,
    label: "🔴 Needs Support",
  },
};

function Header({ roadmap }: { roadmap: PersonalizedRoadmap }) {
  const s = STATUS_STYLES[roadmap.status];
  return (
    <section className="glass floating relative overflow-hidden rounded-[32px] p-6 sm:p-10">
      <div
        className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full opacity-30 blur-3xl"
        style={{ background: "var(--gradient-hero)" }}
      />
      <div className="relative flex flex-col gap-4">
        <div className="inline-flex w-fit items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-primary shadow-sm">
          <Compass className="h-3.5 w-3.5" />
          Personalized Learning Roadmap
        </div>
        <h1 className="max-w-3xl font-display text-3xl font-extrabold leading-tight sm:text-4xl">
          Your child's path forward
        </h1>
        <p className="max-w-2xl text-base text-foreground/75">
          A gentle, step-by-step plan. We start by strengthening the basics,
          then connect concepts, and finally focus on this year's learning.
        </p>
        <div
          className={`inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${s.chip}`}
        >
          {s.icon}
          {s.label}
        </div>
      </div>
    </section>
  );
}

// ---------- Start Here This Week ----------

function StartHere({ concepts }: { concepts: RoadmapConcept[] }) {
  return (
    <section className="glass floating rounded-[28px] p-6 sm:p-8">
      <div className="flex items-start gap-3">
        <span
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-primary-foreground shadow"
          style={{ background: "var(--gradient-button)" }}
        >
          <Star className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
            Start Here This Week
          </div>
          <h2 className="font-display text-2xl font-extrabold leading-tight">
            Your first three focus concepts
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-foreground/75">
            Small, doable steps — a few short sessions this week will make a
            visible difference.
          </p>
        </div>
      </div>
      <ol className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
        {concepts.map((c, i) => {
          const info = getConceptInfo(c.concept, c.subject);
          return (
            <li
              key={`${c.subject}::${c.concept}`}
              className="flex items-start gap-3 rounded-3xl border border-white/60 bg-white/70 p-4 shadow-sm"
            >
              <span
                className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-extrabold text-primary-foreground shadow"
                style={{ background: "var(--gradient-button)" }}
              >
                {i + 1}
              </span>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-primary">
                  {c.subjectLabel}
                </div>
                <div className="font-display text-base font-extrabold leading-snug">
                  {info.name}
                </div>
                <p className="mt-1 text-xs text-foreground/70 leading-relaxed">
                  {info.description}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ---------- Summary ----------

function SummaryStrip({ roadmap }: { roadmap: PersonalizedRoadmap }) {
  const { summary } = roadmap;
  return (
    <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <SummaryTile
        icon={<Layers className="h-5 w-5" />}
        label="Concepts to learn"
        value={String(summary.totalConcepts)}
      />
      <SummaryTile
        icon={<Milestone className="h-5 w-5" />}
        label="Steps"
        value={String(summary.phaseCount)}
      />
      <SummaryTile
        icon={<Clock className="h-5 w-5" />}
        label="Estimated time"
        value={summary.estimatedTotalDurationLabel}
      />
      <SummaryTile
        icon={<GraduationCap className="h-5 w-5" />}
        label="Subjects"
        value={
          summary.subjectsIncluded.length > 0
            ? summary.subjectsIncluded.map((s) => s.label).join(" · ")
            : "—"
        }
      />
    </section>
  );
}

function SummaryTile({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="glass rounded-2xl p-4">
      <div className="flex items-center gap-3">
        <span
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-primary-foreground shadow"
          style={{ background: "var(--gradient-button)" }}
        >
          {icon}
        </span>
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {label}
          </div>
          <div className="truncate font-display text-base font-extrabold">
            {value}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------- Timeline ----------

function PhaseTimeline({ phases, board }: { phases: RoadmapPhase[]; board?: string }) {
  return (
    <section className="flex flex-col gap-4">
      {phases.map((phase, idx) => (
        <PhaseCard
          key={phase.id}
          phase={phase}
          isLast={idx === phases.length - 1}
          board={board}
        />
      ))}
    </section>
  );
}

const PHASE_TITLE: Record<
  RoadmapPhase["id"],
  { title: string; objective: string; icon: React.ReactNode; chip: string; ring: string }
> = {
  foundation: {
    title: "Step 1 · Strengthen the Basics",
    objective:
      "Rebuild confidence on the earlier-grade skills that every future topic depends on.",
    icon: <ShieldAlert className="h-5 w-5" />,
    chip: "bg-amber-100 text-amber-800",
    ring: "linear-gradient(135deg, #f59e0b, #fbbf24)",
  },
  bridge: {
    title: "Step 2 · Fill the Gaps",
    objective:
      "Connect earlier learning to this year's ideas so everything makes sense together.",
    icon: <Milestone className="h-5 w-5" />,
    chip: "bg-sky-100 text-sky-700",
    ring: "linear-gradient(135deg, #0ea5e9, #38bdf8)",
  },
  grade: {
    title: "Step 3 · Master This Year's Learning",
    objective: "Take on the grade-level topics with confidence and depth.",
    icon: <Flag className="h-5 w-5" />,
    chip: "bg-emerald-100 text-emerald-700",
    ring: "linear-gradient(135deg, #10b981, #34d399)",
  },
};

function PhaseCard({
  phase,
  isLast,
  board,
}: {
  phase: RoadmapPhase;
  isLast: boolean;
  board?: string;
}) {
  const meta = PHASE_TITLE[phase.id];
  return (
    <div className="relative">
      {!isLast && (
        <span
          aria-hidden
          className="absolute left-8 top-20 h-[calc(100%-4rem)] w-px bg-gradient-to-b from-primary/40 to-transparent sm:left-10"
        />
      )}
      <article className="glass relative rounded-[28px] p-5 sm:p-7">
        <div className="flex items-start gap-4">
          <span
            className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-white shadow-lg sm:h-16 sm:w-16"
            style={{ background: meta.ring }}
          >
            <span className="flex flex-col items-center leading-none">
              <span className="text-[10px] font-bold uppercase opacity-80">Step</span>
              <span className="font-display text-xl font-extrabold">{phase.order}</span>
            </span>
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${meta.chip}`}
              >
                {meta.icon}
                {phase.id === "foundation"
                  ? "Earlier Grade Basics"
                  : phase.id === "bridge"
                    ? "Connecting Concepts"
                    : "This Year's Learning"}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                <Layers className="h-3 w-3" />
                {phase.conceptCount} {phase.conceptCount === 1 ? "concept" : "concepts"}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                <Clock className="h-3 w-3" />
                {phase.estimatedDurationLabel}
              </span>
            </div>
            <h2 className="mt-2 font-display text-2xl font-extrabold leading-tight sm:text-3xl">
              {meta.title}
            </h2>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-foreground/80">
              {meta.objective}
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {phase.subjects.map((group) => (
            <SubjectGroupCard key={`${phase.id}-${group.subject}`} group={group} board={board} />
          ))}
        </div>
      </article>
    </div>
  );
}

function SubjectGroupCard({ group, board }: { group: RoadmapSubjectGroup; board?: string }) {
  return (
    <div className="rounded-3xl border border-white/60 bg-white/70 p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-primary">
            Subject
          </div>
          <h3 className="mt-0.5 truncate font-display text-lg font-extrabold">
            {group.subjectLabel}
          </h3>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          {group.conceptCount}
        </span>
      </div>
      <ol className="mt-3 flex flex-col gap-2">
        {group.concepts.map((c, i) => (
          <ConceptRow key={`${c.subject}::${c.concept}`} concept={c} order={i + 1} board={board} />
        ))}
      </ol>
    </div>
  );
}

type Priority = "Fix First" | "Work On Soon" | "Keep Practising";

function priorityForAccuracy(c: RoadmapConcept): Priority {
  if (c.source === "foundational_gap" || c.accuracy < 40) return "Fix First";
  if (c.accuracy < 65) return "Work On Soon";
  return "Keep Practising";
}

const PRIORITY_STYLE: Record<Priority, { chip: string; icon: string }> = {
  "Fix First": { chip: "bg-rose-100 text-rose-700", icon: "🔴" },
  "Work On Soon": { chip: "bg-amber-100 text-amber-800", icon: "🟡" },
  "Keep Practising": { chip: "bg-emerald-100 text-emerald-700", icon: "🟢" },
};

function ConceptRow({
  concept,
  order,
  board,
}: {
  concept: RoadmapConcept;
  order: number;
  board?: string;
}) {
  const session = useSession();
  const isAdmin = isAdminEmail(session.user?.email);
  const info = getConceptInfo(concept.concept, concept.subject);
  const priority = priorityForAccuracy(concept);
  const pStyle = PRIORITY_STYLE[priority];
  const hasContent = Boolean(concept.teachingModuleId);
  // Teaching screen is admin-only for now (not ready for real users) — a
  // non-admin sees the exact same row a concept with no content would show:
  // no link, no "coming soon" label, per the same pattern as `/teaching`'s
  // own beforeLoad gate. `understood` stays keyed on content alone so a
  // genuinely earned badge is never hidden by the admin gate.
  const tappable = isAdmin && hasContent;
  const understood =
    hasContent && roadmapProgress.isUnderstood(board, concept.subject, concept.concept);

  const body = (
    <>
      <span
        className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-extrabold shadow ${
          understood ? "bg-emerald-500 text-white" : "text-primary-foreground"
        }`}
        style={understood ? undefined : { background: "var(--gradient-button)" }}
      >
        {understood ? <CheckCircle2 className="h-3.5 w-3.5" /> : order}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-foreground">
          {info.name}
        </div>
        <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground line-clamp-2">
          {info.description}
          {concept.unlockMessage && ` ${concept.unlockMessage}`}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 uppercase tracking-wider ${pStyle.chip}`}
          >
            {pStyle.icon} {priority}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-muted/60 px-1.5 py-0.5 uppercase tracking-wider text-muted-foreground">
            <BookOpen className="h-2.5 w-2.5" />
            {concept.tier === 1
              ? "Earlier Grade Basics"
              : concept.tier === 2
                ? "Connecting Concepts"
                : "This Year's Learning"}
          </span>
        </div>
      </div>
    </>
  );

  if (!tappable) {
    return (
      <li className="flex items-start gap-3 rounded-2xl bg-white/85 px-3 py-2.5 shadow-sm">
        {body}
      </li>
    );
  }

  return (
    <li>
      <Link
        to="/teaching"
        search={{ conceptId: concept.concept, lecture: undefined, subject: undefined }}
        className="flex items-start gap-3 rounded-2xl bg-white/85 px-3 py-2.5 shadow-sm ring-1 ring-transparent transition-all hover:-translate-y-0.5 hover:shadow-md hover:ring-primary/30"
      >
        {body}
      </Link>
    </li>
  );
}

// ---------- Footer ----------

function EmptyRoadmap() {
  return (
    <section className="glass rounded-[28px] p-8 text-center">
      <div
        className="mx-auto grid h-14 w-14 place-items-center rounded-2xl text-primary-foreground shadow"
        style={{ background: "var(--gradient-button)" }}
      >
        <CheckCircle2 className="h-6 w-6" />
      </div>
      <h2 className="mt-3 font-display text-2xl font-extrabold">
        Great news — no gaps to fix!
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Your child is on solid ground across every subject. Keep practising to
        maintain that confidence.
      </p>
    </section>
  );
}

function Footer() {
  return (
    <div className="flex flex-col justify-end gap-3 sm:flex-row">
      <Link
        to="/report"
        className="rounded-2xl bg-white/70 px-6 py-3 text-center text-sm font-bold text-foreground shadow-md"
      >
        Back to Learning Report
      </Link>
      <Link
        to="/dashboard"
        className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
        style={{ background: "var(--gradient-button)" }}
      >
        Back to Dashboard
        <ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  );
}

function GeneratingScreen() {
  return (
    <div className="animate-fade-in grid min-h-[60vh] place-items-center">
      <div className="glass floating flex max-w-lg flex-col items-center gap-4 rounded-[32px] p-8 text-center sm:p-10">
        <div
          className="grid h-16 w-16 place-items-center rounded-3xl text-primary-foreground shadow-lg"
          style={{ background: "var(--gradient-button)" }}
        >
          <Sparkles className="h-7 w-7" />
        </div>
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">
          Building your roadmap…
        </h1>
        <p className="max-w-md text-base text-muted-foreground">
          Ordering the concepts so we strengthen the basics first, then work up
          to this year's learning.
        </p>
        <div className="inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-2 text-sm font-semibold text-primary shadow-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          Personalising your plan…
        </div>
      </div>
    </div>
  );
}
