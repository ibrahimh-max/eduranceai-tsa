// Evaluation Engine report sections.
//
// STRICT RULE FOR THIS FILE: it renders only what the engine returns.
//
// No thresholds, no grade boundaries, no pass marks, no comparison logic and
// no derived verdicts live here. Every number and every label — including
// grade letters, their descriptions, and the passing benchmark — is read
// from the `EvaluationReport`. If a value should change, it changes in the
// engine's configuration, not in this component.
//
// Each dimension is independent: any of them may be unavailable, and an
// unavailable dimension renders a placeholder rather than being hidden, so
// parents see a stable report layout that fills in over time.

import { Award, GraduationCap } from "lucide-react";
import { isAvailable, type EvaluationReport, type Percentage } from "@/modules/evaluation";
import { SectionHeader } from "./SectionHeader";

// ---------------------------------------------------------------- primitives

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-3xl bg-white/70 p-5 shadow-sm backdrop-blur-sm sm:p-6">{children}</div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl bg-white/60 p-4">
      <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-2xl font-extrabold text-foreground">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Placeholder body. Used whenever the engine reports a dimension unavailable. */
function Placeholder({ message }: { message: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-muted-foreground/30 bg-white/40 p-5 text-center">
      <p className="text-sm text-muted-foreground">{message}</p>
    </div>
  );
}

const AWAITING = "Awaiting data";

/** Percentages are formatted here; they are never rounded or adjusted. */
function pct(value: Percentage | null | undefined): string {
  return value === null || value === undefined ? AWAITING : `${value}%`;
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}

// ------------------------------------------------------- academic performance

function AcademicPerformance({ report }: { report: EvaluationReport }) {
  const { score } = report;

  return (
    <section>
      <SectionHeader
        icon={<GraduationCap className="h-5 w-5" />}
        title="Academic Performance"
        subtitle="Overall result from the diagnostic."
      />
      <Card>
        <div className="max-w-xs">
          <Stat
            label="Student Score"
            value={pct(score.overallPercentage)}
            hint={`${score.correctAnswers} of ${score.totalQuestions} correct`}
          />
        </div>
      </Card>
    </section>
  );
}

// ------------------------------------------------------------- board analysis

function BoardAnalysis({ report }: { report: EvaluationReport }) {
  const dimension = report.boardCompetency;

  return (
    <section>
      <SectionHeader
        icon={<Award className="h-5 w-5" />}
        title="Board Analysis"
        subtitle="This result against the examination board's own scale."
      />
      <Card>
        {isAvailable(dimension) ? (
          <div className="max-w-xs">
            <Stat
              label="Passing Benchmark"
              value={pct(dimension.data.passingPercentage)}
              hint={`${dimension.data.boardName} · ${signed(dimension.data.marginFromPassing)} from passing`}
            />
          </div>
        ) : (
          <Placeholder message="Board analysis will become available once a grading scale is configured for this student's board." />
        )}
      </Card>
    </section>
  );
}

// ---------------------------------------------------------------------- root

/**
 * All Evaluation Engine sections.
 *
 * Renders nothing when the engine produced no report at all, so the existing
 * MRI report degrades to exactly its previous appearance rather than showing
 * broken cards.
 */
export function EvaluationSections({ report }: { report: EvaluationReport | null }) {
  if (!report) return null;

  return (
    <>
      <AcademicPerformance report={report} />
      <BoardAnalysis report={report} />
    </>
  );
}
