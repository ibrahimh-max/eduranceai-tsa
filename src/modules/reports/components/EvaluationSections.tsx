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

import { Award, Compass, GraduationCap, Users } from "lucide-react";
import { isAvailable, type EvaluationReport, type Percentage } from "@/modules/evaluation";
import { SectionHeader } from "./SectionHeader";

// The exact copy specified for each not-yet-available dimension.
const CLASS_PLACEHOLDER =
  "Class comparison will become available once multiple students from your class complete the assessment";
const TALENT_PLACEHOLDER =
  "Talent Intelligence will become available once concept-level mastery data is collected";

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
  const board = report.boardCompetency;

  // Grade and its summary wording come from the board configuration, so the
  // UI never decides what 62% "means".
  const grade = isAvailable(board) ? board.data.grade.label : AWAITING;
  const summary = isAvailable(board)
    ? [
        board.data.grade.description,
        board.data.isPassing
          ? `Above the ${board.data.boardName} passing benchmark of ${board.data.passingPercentage}%`
          : `Below the ${board.data.boardName} passing benchmark of ${board.data.passingPercentage}%`,
      ]
        .filter(Boolean)
        .join(" · ")
    : "A performance summary will appear once the board grading scale is configured for this student.";

  return (
    <section>
      <SectionHeader
        icon={<GraduationCap className="h-5 w-5" />}
        title="Academic Performance"
        subtitle="Overall result from the diagnostic."
      />
      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat
            label="Student Score"
            value={pct(score.overallPercentage)}
            hint={`${score.correctAnswers} of ${score.totalQuestions} correct`}
          />
          <Stat
            label="Accuracy"
            value={pct(score.accuracy)}
            hint={`Across ${score.answeredQuestions} attempted`}
          />
          <Stat label="Grade" value={grade} />
        </div>
        <div className="mt-4 rounded-2xl bg-white/60 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Performance Summary
          </p>
          <p className="mt-1 text-sm text-foreground">{summary}</p>
        </div>
      </Card>
    </section>
  );
}

// ---------------------------------------------------------- class performance

function ClassPerformance({ report }: { report: EvaluationReport }) {
  const dimension = report.classPerformance;

  return (
    <section>
      <SectionHeader
        icon={<Users className="h-5 w-5" />}
        title="Class Performance"
        subtitle="How this result compares within the class."
      />
      <Card>
        {isAvailable(dimension) ? (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Stat
                label="Rank"
                value={dimension.data.rank === null ? AWAITING : `${dimension.data.rank}`}
                hint={`of ${dimension.data.classSize}`}
              />
              <Stat label="Percentile" value={pct(dimension.data.percentile)} />
              <Stat label="Class Average" value={pct(dimension.data.averageScore)} />
              <Stat label="Highest Score" value={pct(dimension.data.highestScore)} />
              <Stat label="Lowest Score" value={pct(dimension.data.lowestScore)} />
              <Stat
                label="Difference from Average"
                value={signed(dimension.data.differenceFromAverage)}
                hint={`${signed(dimension.data.differenceFromHighest)} vs highest`}
              />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {/* Labels and their thresholds are engine configuration. */}
              {dimension.data.labels.map((label) => (
                <span
                  key={label.id}
                  className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary"
                >
                  {label.label}
                </span>
              ))}
            </div>
          </>
        ) : (
          <Placeholder message={CLASS_PLACEHOLDER} />
        )}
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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat
              label="Board Grade"
              value={dimension.data.grade.label}
              hint={dimension.data.boardName}
            />
            <Stat
              label="Passing Benchmark"
              value={pct(dimension.data.passingPercentage)}
              hint={`${signed(dimension.data.marginFromPassing)} from passing`}
            />
            {/* Benchmark rows are emitted by the engine, including while
                unpublished, so the layout is stable as data lands. */}
            {dimension.data.benchmarks.map((benchmark) => (
              <Stat
                key={benchmark.id}
                label={benchmark.label}
                value={pct(benchmark.value)}
                hint={
                  benchmark.difference === null
                    ? undefined
                    : `${signed(benchmark.difference)} vs this student`
                }
              />
            ))}
          </div>
        ) : (
          <Placeholder message="Board analysis will become available once a grading scale is configured for this student's board." />
        )}
      </Card>
    </section>
  );
}

// -------------------------------------------------------- talent intelligence

function TalentIntelligence({ report }: { report: EvaluationReport }) {
  const dimension = report.careerIntelligence;

  // Recommendations render only if the engine actually produced them from a
  // published mapping dataset. Nothing is ever invented to fill this space.
  const hasRecommendations = isAvailable(dimension) && dimension.data.recommendations.length > 0;

  return (
    <section>
      <SectionHeader
        icon={<Compass className="h-5 w-5" />}
        title="Talent Intelligence"
        subtitle="Directions suggested by demonstrated concept mastery."
      />
      <Card>
        {hasRecommendations ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {dimension.data.recommendations.map((rec) => (
              <div key={rec.careerId} className="rounded-2xl bg-white/60 p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-display text-lg font-extrabold">{rec.title}</p>
                  <span className="text-xs font-bold text-primary">{rec.affinityScore}%</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Based on {rec.supportingConcepts.map((c) => c.conceptName).join(", ")}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <Placeholder message={TALENT_PLACEHOLDER} />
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
      <ClassPerformance report={report} />
      <BoardAnalysis report={report} />
      <TalentIntelligence report={report} />
    </>
  );
}
