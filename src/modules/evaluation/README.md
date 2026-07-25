# Evaluation Engine v2

Evaluates a student across **three independent dimensions** instead of marks
and accuracy alone. Every dimension can succeed or fail on its own; none of
them can break another.

```
                     ┌──────────────────┐
   answered items ──▶│  Score Analysis  │──▶ ScoreAnalysis (always available)
                     └──────────────────┘
                              │
        ┌─────────────────────┼─────────────────────┐
        ▼                     ▼                     ▼
┌───────────────┐   ┌──────────────────┐   ┌──────────────────┐
│ Class         │   │ Board Competency │   │ Concept Analysis │
│ Performance   │   │                  │   │                  │
└───────────────┘   └──────────────────┘   └────────┬─────────┘
                                                    ▼
                                          ┌──────────────────┐
                                          │ Career Engine    │
                                          └──────────────────┘
                              │
                     ┌──────────────────┐
                     │ Report Aggregator│──▶ EvaluationReport
                     └──────────────────┘
```

## Design rules

**Nothing that influences a verdict is hardcoded.** Every threshold, label,
grading band and benchmark lives in `config/`. Retuning a cut-off or adding a
board is a data change.

**Missing data is a first-class state.** Each dimension returns
`Availability<T>` — either `{ status: "available", data }` or
`{ status: "unavailable", reason, detail }`. There are no nulls to guess at
and no invented numbers. A dimension that cannot be computed says why.

**Analysis is pure; I/O happens once.** `context.ts` is the only module that
touches a provider. It resolves all four ports in parallel into a plain
object, then every report build is a pure synchronous function over it.

**The engine owns no data sources.** It declares ports (`ports.ts`); adapters
implement them. The same engine runs in the browser, in a Worker, or in a
batch job.

## The three dimensions

### 1. Class Performance Analysis

For school deployments where ~50 students of the same school, grade, section
and board sit the diagnostic together. Produces student score,
highest/lowest/average/median, rank, percentile, difference from the class
average and difference from the top scorer.

Labels are configured rules evaluated first-match-wins — `Top Performer`,
`Top 1/5/10%`, `Above Average`, `Average`, `Below Average`,
`Bottom 10/5/1%`. Both the primary label and every matching label are
returned, so report templates choose their own emphasis.

Returns `no_class_data` for an individual student, and `insufficient_cohort`
when the class is smaller than `minCohortSize` — ranking a student 1-of-3 and
calling them a Top Performer would mislead a parent.

### 2. Board Competency Analysis

Boards are registry records (`SSC`, `CBSE`, `ICSE`, plus any you register).
Each carries its own grading bands, passing mark and benchmarks.

Default bands: `90–100 A+ · 80–89 A · 65–79 B · 50–64 C · 35–49 D · <35 Fail`.

Board average, board passing %, state average and national average ship as
`null` placeholders and render as "awaiting data". Board passing % is typed
as a `cohort_pass_rate` and shown as context without a difference — comparing
a student's score to a pass *rate* is a category error.

An unknown board returns `no_board_config` rather than grading against a
default.

### 3. Concept-Based Career Intelligence

Recommendations derive from **concept mastery, never marks**. The taxonomy is
`Question → Subject → Chapter → Concept → Skill`, and concept↔career is
many-to-many in both directions.

**The career dataset is intentionally absent.** The scoring pipeline is
complete and tested; it returns `no_career_mappings` until a catalog is
supplied through the port, then works with no code change. Intended shape:

| Concept | Careers |
|---|---|
| Statistics | Data Analyst, Actuary |
| Pattern Recognition | ML Engineer, AI Researcher |
| Cartography | GIS Specialist |
| Historical Analysis | Archaeologist |
| Civics | Policy Analyst |
| Environmental Science | Climate Researcher |

## Usage

```ts
import { evaluate, fromDiagnosticEvaluation } from "@/modules/evaluation";

const report = await evaluate({
  score: fromDiagnosticEvaluation(diagnosticEvaluation),
  query: { board: "cbse", grade: 9, cohortKey: null },
});

report.score.overallPercentage;        // always present
report.classPerformance;               // Availability<…>
report.dimensions;                     // flat status list for renderers
```

With no providers supplied the new dimensions report as unavailable and the
score behaves exactly as before — which is why adopting this engine is
non-breaking.

### School cohorts

Use `evaluateCohort` so a whole class costs **one** set of provider
round-trips regardless of size:

```ts
const { reports } = await evaluateCohort({
  students,                    // 50 ScoreAnalysisInput
  query: { board: "cbse", grade: 9, cohortKey },
  providers: { cohort: cohortProvider },
});
```

Cohort statistics are precomputed once (`O(n log n)`); each student's rank and
percentile is then a binary search (`O(log n)`). Scaling to thousands of
students across many schools is a matter of iterating cohorts, not
multiplying I/O.

### Configuration

```ts
const config = resolveEvaluationConfig(
  schoolOverrides,      // per-tenant
  assessmentOverrides,  // per-sitting
);
```

Resolution is a pure fold over layers, so concurrent multi-school evaluation
cannot leak settings between tenants. Arrays (band ladders) replace wholesale
rather than merging — a half-merged ladder is silently invalid.

## Extending

| Goal | Change |
|---|---|
| Add a board | Register a `BoardConfig`. No code. |
| Retune a label or band | Edit config. No code. |
| Publish benchmarks | Implement `BoardBenchmarkProvider`. |
| Ship career data | Implement `CareerMappingProvider`. |
| Add the concept taxonomy | Implement `ConceptGraphProvider`. |
| Support a new assessment type | Write an adapter beside `adapters/diagnostic.ts`. |
| Add a dimension | New module + one line in the aggregator. |

## Relationship to the existing engine

`src/modules/diagnostic/evaluation.ts` and the Learning MRI are **unchanged**.
This engine consumes their output through `adapters/diagnostic.ts`, so
existing report generation keeps working exactly as it did.
