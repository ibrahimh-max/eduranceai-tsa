// The Student Dashboard — the learner's home, and the bridge between the
// brand world and the learner scenes.
//
// This route only GATHERS data and hands it to buildDashboardPlan; every
// editorial and hierarchy decision lives in modules/dashboard/plan.ts, and
// every pixel in modules/dashboard/DashboardView.tsx.
//
// Everything read here is cheap and already used elsewhere in the app:
//   * the Learning MRI cache + remote reconcile (as before)
//   * the pulse schedule (as before)
//   * the three per-subject completion stores, which are plain localStorage
//     reads reconciled against their existing `*_item_progress` tables via
//     fetch helpers that never throw and return [] on any failure
//
// Deliberately NOT read here: loadChildLearningSnapshot / buildLearningRoadmap
// / buildParentSummary. Those page every `learning_attempts` row, take four or
// more round trips and throw rather than degrade, so they stay on the routes
// that own them (/roadmap, /parent) behind their own loading states. The
// "Next Up" link in the secondary list leads there.

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { useEffect, useMemo, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { useSession } from "@/modules/auth/session";
import { loadLatestMRI, type MRIEnvelope } from "@/modules/diagnostic/mriStorage";
import { loadPulseSchedule, computePulseDueStatus } from "@/modules/pulse/scheduling";
import { getConceptInfo } from "@/modules/diagnostic/conceptDictionary";
import { isDiagnosticEligibleStage } from "@/modules/students/learningPlacement";
import { DIAGNOSTIC_DURATION_SEC } from "@/modules/diagnostic/engineV2";
import { getReadingItems, type ReadingItem, type ReadingItemType } from "@/modules/reading";
import { readingProgress } from "@/modules/reading/progress";
import { fetchReadingProgress } from "@/modules/reading/progressService";
import { getWritingItems } from "@/modules/writing";
import { writingProgress } from "@/modules/writing/progress";
import { fetchWritingProgress } from "@/modules/writing/progressService";
import { getMathItems } from "@/modules/math";
import { mathProgress } from "@/modules/math/progress";
import { fetchMathProgress } from "@/modules/math/progressService";
import { buildDashboardPlan, type SubjectProgress } from "@/modules/dashboard/plan";
import { DashboardView } from "@/modules/dashboard/DashboardView";
import { dueReviews } from "@/modules/lessonFlow";

/** The next few unfinished labels, in curriculum order (no repeats). */
function nextLabels(items: Array<{ id: string; label: string }>, completedIds: string[], count = 4) {
  const done = new Set(completedIds);
  const labels: string[] = [];
  for (const item of items) {
    if (labels.length >= count) break;
    if (!done.has(item.id) && !labels.includes(item.label)) labels.push(item.label);
  }
  return labels;
}

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Edurance" },
      {
        name: "description",
        content: "Your learning home — pick up where you left off and jump back into learning.",
      },
    ],
  }),
  component: () => (
    <AuthGuard>
      <Dashboard />
    </AuthGuard>
  ),
});

/** Completion counts for one subject, plus the next unfinished item's label.
 *  `items` is the fixed registry order, so "next" is simply the first item
 *  with no completion record — no invented ordering. */
function subjectProgress(
  items: Array<{ id: string; label: string }>,
  completedIds: string[],
): SubjectProgress {
  const done = new Set(completedIds);
  const next = items.find((item) => !done.has(item.id));
  return {
    completed: items.filter((item) => done.has(item.id)).length,
    total: items.length,
    nextLabel: next?.label ?? null,
  };
}

const READING_STAGE_NOUN: Record<ReadingItemType, string> = {
  letter: "letters",
  number: "numbers",
  sound: "sounds",
  blend: "blends",
  word: "words",
  sentence: "sentences",
};

/** Reading is counted within its current stage ("3 of 52 letters"), the same
 *  way the Reading scene's own lesson summary counts it. The whole registry
 *  (122 items across six stages) would be a meaningless total for a child. */
function readingProgressFor(items: ReadingItem[], completedIds: string[]): SubjectProgress {
  const done = new Set(completedIds);
  const next = items.find((item) => !done.has(item.id));
  const stage = (next ?? items[items.length - 1])?.type;
  if (!stage) return { completed: 0, total: 0, nextLabel: null };
  const stageItems = items.filter((item) => item.type === stage);
  return {
    completed: stageItems.filter((item) => done.has(item.id)).length,
    total: stageItems.length,
    nextLabel: next?.label ?? null,
    unit: READING_STAGE_NOUN[stage],
  };
}

export function Dashboard() {
  const navigate = useNavigate();
  const s = useSession();
  const [mri, setMri] = useState<MRIEnvelope | null>(null);
  const [pulseDue, setPulseDue] = useState(false);
  // Bumped once the remote completion records have been folded into the local
  // stores, so the counts re-render with cross-device progress.
  const [progressVersion, setProgressVersion] = useState(0);

  const ready = Boolean(s.user) && !s.hydrating && s.onboardingComplete;

  useEffect(() => {
    if (!s.user) {
      navigate({ to: "/welcome", replace: true });
      return;
    }
    if (s.hydrating) return;
    if (!s.onboardingComplete) navigate({ to: "/onboarding/board", replace: true });
  }, [navigate, s.user, s.hydrating, s.onboardingComplete]);

  useEffect(() => {
    let alive = true;
    if (!ready) return;
    loadLatestMRI({
      onRemote: (env) => {
        if (alive) setMri(env);
      },
    }).then((env) => {
      if (alive) setMri(env);
    });
    return () => {
      alive = false;
    };
  }, [ready]);

  useEffect(() => {
    let alive = true;
    if (!ready) return;
    const check = (schedule: Awaited<ReturnType<typeof loadPulseSchedule>>) => {
      if (alive) setPulseDue(computePulseDueStatus(schedule).due);
    };
    loadPulseSchedule({ onRemote: check }).then(check);
    return () => {
      alive = false;
    };
  }, [ready]);

  // Reconcile the local completion caches with their Supabase mirrors. Each
  // fetch resolves to [] instead of throwing, so a signed-out or unmigrated
  // state simply leaves the local counts in place.
  useEffect(() => {
    let alive = true;
    if (!ready) return;
    void Promise.all([fetchReadingProgress(), fetchWritingProgress(), fetchMathProgress()]).then(
      ([reading, writing, math]) => {
        if (!alive) return;
        readingProgress.hydrateFromRemote(reading);
        writingProgress.hydrateFromRemote(writing);
        mathProgress.hydrateFromRemote(math);
        setProgressVersion((v) => v + 1);
      },
    );
    return () => {
      alive = false;
    };
  }, [ready]);

  const profile = s.onboarding.profile;

  const plan = useMemo(() => {
    if (!profile) return null;
    const diagnosticEligible =
      isDiagnosticEligibleStage(profile.learningStage) &&
      profile.grade !== null &&
      profile.board !== null;
    const envelope = diagnosticEligible ? mri : null;
    const priority = envelope?.mri.priority_concepts ?? [];
    const top = priority[0];
    return buildDashboardPlan({
      name: profile.name,
      stage: profile.learningStage,
      level: profile.learningLevel,
      hour: new Date().getHours(),
      hasDiagnostic: Boolean(envelope),
      topPriorityConcept: top ? getConceptInfo(top.concept, top.subject).name : null,
      priorityConceptCount: priority.length,
      diagnosticScore: envelope?.mri.overall_performance?.overallScore ?? null,
      // Same derivation the diagnostic page uses for its own "N minutes".
      diagnosticMinutes: Math.round(DIAGNOSTIC_DURATION_SEC / 60),
      reading: readingProgressFor(getReadingItems(), readingProgress.listCompletedIds()),
      writing: subjectProgress(getWritingItems(), writingProgress.listCompletedIds()),
      numbers: subjectProgress(getMathItems(), mathProgress.listCompletedIds()),
      pulseDue,
      dueReviews:
        dueReviews("reading").length + dueReviews("math").length + dueReviews("writing").length,
      nextLetters: nextLabels(getReadingItems(), readingProgress.listCompletedIds()),
      nextNumbers: nextLabels(getMathItems(), mathProgress.listCompletedIds()),
    });
    // progressVersion is a cache-invalidation signal: the completion stores it
    // tracks are read imperatively above, not passed in as values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, mri, pulseDue, progressVersion]);

  if (!ready || !profile || !plan) return null;

  return (
    <AppLayout>
      <DashboardView plan={plan} />
    </AppLayout>
  );
}
