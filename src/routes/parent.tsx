// Parent Dashboard — a read-only window onto the canonical learning systems.
//
// This route computes nothing. Every number and label it renders comes from
// modules/parent/summary.ts, modules/parent/weeklyReview.ts,
// modules/parent/insights.ts and modules/parent/teacherUpdate.ts, each a
// pure translation of the Child Mastery Model, Student Learning History,
// Confusion Detection and Spaced Repetition. If a value is wrong, it is
// wrong in a canonical module — never patch it here.
//
// Section order top to bottom is deliberate — three timescales, shortest
// first: this week's activity (ParentSummaryView) -> this week's reviews
// (WeeklyReviewView) -> the last 4 weeks (ParentInsightsView).

import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, Loader2, Printer, Send } from "lucide-react";
import { AuthGuard } from "@/modules/auth/AuthGuard";
import { AppLayout } from "@/components/AppLayout";
import { useSession } from "@/modules/auth/session";
import { firstNameOf } from "@/modules/shared/studentName";
import { loadChildLearningSnapshot } from "@/modules/mastery/repository";
import {
  buildParentSummary,
  teacherExportFrom,
  type ParentSummary,
} from "@/modules/parent/summary";
import { buildParentInsights, type ParentInsights } from "@/modules/parent/insights";
import { buildWeeklyReview, type WeeklyReview } from "@/modules/parent/weeklyReview";
import { buildTeacherUpdate, type TeacherUpdate } from "@/modules/parent/teacherUpdate";
import { loadLastTeacherShareAt, recordTeacherShareNow } from "@/modules/parent/shareTracking";
import { ParentSummaryView } from "@/modules/parent/ParentSummaryView";
import { WeeklyReviewView } from "@/modules/parent/WeeklyReviewView";
import { ParentInsightsView } from "@/modules/parent/ParentInsightsView";
import { TeacherShareSheet } from "@/modules/parent/TeacherShareSheet";

export const Route = createFileRoute("/parent")({
  head: () => ({
    meta: [
      { title: "How they're doing — Edurance" },
      {
        name: "description",
        content:
          "A warm, plain-language summary of your child's week — what they practised, where they stand and what Edurance is helping with.",
      },
    ],
  }),
  component: () => (
    <AuthGuard>
      <ParentDashboard />
    </AuthGuard>
  ),
});

type LoadState =
  | { status: "loading" }
  | {
      status: "ready";
      summary: ParentSummary;
      weeklyReview: WeeklyReview;
      insights: ParentInsights;
      teacherUpdate: TeacherUpdate;
    }
  | { status: "error" };

/** Which print-scope content is currently mounted. Only one of the two
 *  TeacherShareSheet variants may exist in the DOM at a time — both use
 *  the same print-scope id, so mounting both together would print both
 *  stacked on top of each other. `token` forces the print effect to fire
 *  again even when the parent clicks the same button twice in a row. */
type PrintRequest = { mode: "snapshot" | "update"; token: number };

function ParentDashboard() {
  const session = useSession();
  // Lowercase fallback: this name is always used mid-sentence.
  const childName = firstNameOf(session.onboarding.profile?.name, "your child");
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [printRequest, setPrintRequest] = useState<PrintRequest | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [{ model, history }, lastSharedAt] = await Promise.all([
          loadChildLearningSnapshot(),
          loadLastTeacherShareAt(),
        ]);
        if (!active) return;
        // The model's own clock, so none of these projections can straddle
        // two instants.
        const summary = buildParentSummary({ model, history, asOf: model.generatedAt });
        setState({
          status: "ready",
          summary,
          weeklyReview: buildWeeklyReview({ model, history, asOf: model.generatedAt }),
          insights: buildParentInsights({ model, history, asOf: model.generatedAt }),
          teacherUpdate: buildTeacherUpdate({
            model,
            history,
            summary,
            asOf: model.generatedAt,
            lastSharedAt,
          }),
        });
      } catch {
        // A read that cannot be trusted shows nothing rather than a guess.
        if (active) setState({ status: "error" });
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Fires after React commits the DOM for the requested print scope — the
  // right sheet is guaranteed mounted by the time print() is called.
  useEffect(() => {
    if (printRequest) window.print();
  }, [printRequest]);

  const shareSnapshot = () => {
    setPrintRequest((prev) => ({ mode: "snapshot", token: (prev?.token ?? 0) + 1 }));
  };

  const shareUpdate = () => {
    // Marks "now" as the new last-shared-at for NEXT time — this print
    // still reflects changes since the PREVIOUS marker (state.teacherUpdate
    // was already built from it before this click).
    recordTeacherShareNow();
    setPrintRequest((prev) => ({ mode: "update", token: (prev?.token ?? 0) + 1 }));
  };

  return (
    <AppLayout>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 pb-10">
        {state.status === "loading" && (
          <div
            className="glass flex items-center justify-center gap-3 rounded-3xl p-10 text-sm font-semibold text-muted-foreground"
            role="status"
          >
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Getting this week together…
          </div>
        )}

        {state.status === "error" && (
          <section className="glass rounded-3xl p-6">
            <h1 className="text-lg font-bold text-foreground">We couldn&rsquo;t load this yet</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Nothing is wrong with {childName}&rsquo;s learning — we just couldn&rsquo;t reach
              their progress right now. Please try again in a moment.
            </p>
          </section>
        )}

        {state.status === "ready" && (
          <>
            <ParentSummaryView summary={state.summary} childName={childName} />
            <WeeklyReviewView review={state.weeklyReview} />
            <ParentInsightsView insights={state.insights} childName={childName} />

            {/* Present in the DOM but only visible to the printer — the
                parent already sees this content on screen above. Only one
                of the two variants is ever mounted (see printRequest). */}
            {printRequest?.mode === "snapshot" && (
              <TeacherShareSheet
                teacherExport={teacherExportFrom(state.summary)}
                childName={childName}
              />
            )}
            {printRequest?.mode === "update" && (
              <TeacherShareSheet
                teacherExport={state.teacherUpdate.export}
                childName={childName}
                since={state.teacherUpdate.since}
              />
            )}
          </>
        )}

        <div className="flex flex-col justify-end gap-3 sm:flex-row">
          {state.status === "ready" && (
            <>
              <button
                type="button"
                onClick={shareSnapshot}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white/80 px-6 py-3 text-sm font-bold text-foreground shadow-md transition-transform hover:scale-[1.02]"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                Share with Teacher
              </button>
              <button
                type="button"
                onClick={shareUpdate}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white/80 px-6 py-3 text-sm font-bold text-foreground shadow-md transition-transform hover:scale-[1.02]"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                Share Update
              </button>
            </>
          )}
          <Link
            to="/dashboard"
            className="inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-primary-foreground shadow-lg transition-transform hover:scale-[1.02]"
            style={{ background: "var(--gradient-button)" }}
          >
            Back to Dashboard
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </AppLayout>
  );
}
