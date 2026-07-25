// Evaluation Engine — context loading.
//
// The only place in the engine that performs I/O. It resolves every port
// once, in parallel, into a plain data object; all analysis downstream is
// pure and synchronous over that object.
//
// The split matters at scale. Evaluating a 50-student class means loading
// one context and running fifty pure report builds — not fifty round-trips
// for the same cohort, board benchmarks and taxonomy.

import { unavailable } from "./types";
import type { Availability, BoardId, CohortKey, GradeId } from "./types";
import type {
  CareerCatalog,
  ClassCohortSnapshot,
  ConceptGraph,
  EvaluationProviders,
} from "./ports";
import type { BoardBenchmarks, EvaluationEngineConfig } from "./config/types";
import { resolveEvaluationConfig } from "./config/registry";
import type { EvaluationConfigProvider } from "./config/registry";

export interface EvaluationContext {
  readonly config: EvaluationEngineConfig;
  readonly cohort: Availability<ClassCohortSnapshot>;
  readonly benchmarks: Availability<BoardBenchmarks>;
  readonly graph: Availability<ConceptGraph>;
  readonly catalog: Availability<CareerCatalog>;
}

export interface EvaluationContextQuery {
  readonly board: BoardId | null;
  readonly grade: GradeId | null;
  /** Null for an individual student not sitting with a class. */
  readonly cohortKey: CohortKey | null;
  readonly schoolId?: string | null;
  /** Narrows state-level benchmarks when available. */
  readonly state?: string;
}

/**
 * Run a provider call, converting both rejection and absence into an
 * `unavailable` result.
 *
 * A benchmark service being down must degrade that one card, never fail a
 * student's whole report — the other three dimensions are still correct
 * and still worth showing.
 */
async function safely<T>(
  load: () => Promise<Availability<T>>,
  fallback: Availability<T>,
): Promise<Availability<T>> {
  try {
    return await load();
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return unavailable(
      fallback.status === "unavailable" ? fallback.reason : "not_configured",
      `Provider failed: ${detail}`,
    );
  }
}

export async function loadEvaluationContext(
  query: EvaluationContextQuery,
  providers: EvaluationProviders = {},
  configProvider?: EvaluationConfigProvider,
): Promise<EvaluationContext> {
  const config = resolveEvaluationConfig(configProvider?.getOverrides(query.schoolId ?? null));

  const noCohort = unavailable<ClassCohortSnapshot>(
    "no_class_data",
    "No cohort provider configured, or student is not part of a class.",
  );
  const noBenchmarks = unavailable<BoardBenchmarks>(
    "no_benchmark_data",
    "No benchmark provider configured; board placeholders apply.",
  );
  const noGraph = unavailable<ConceptGraph>(
    "no_concept_mappings",
    "No concept graph provider configured.",
  );
  const noCatalog = unavailable<CareerCatalog>(
    "no_career_mappings",
    "No career mapping provider configured.",
  );

  // Parallel: the four ports are independent.
  const [cohort, benchmarks, graph, catalog] = await Promise.all([
    query.cohortKey && providers.cohort
      ? safely(() => providers.cohort!.getCohort(query.cohortKey!), noCohort)
      : Promise.resolve(noCohort),

    query.board && query.grade !== null && providers.benchmarks
      ? safely(
          () =>
            providers.benchmarks!.getBenchmarks({
              board: query.board!,
              grade: query.grade!,
              ...(query.state === undefined ? {} : { state: query.state }),
            }),
          noBenchmarks,
        )
      : Promise.resolve(noBenchmarks),

    query.board && query.grade !== null && providers.conceptGraph
      ? safely(
          () =>
            providers.conceptGraph!.getGraph({
              board: query.board!,
              grade: query.grade!,
            }),
          noGraph,
        )
      : Promise.resolve(noGraph),

    query.board && query.grade !== null && providers.careers
      ? safely(
          () =>
            providers.careers!.getCatalog({
              board: query.board!,
              grade: query.grade!,
            }),
          noCatalog,
        )
      : Promise.resolve(noCatalog),
  ]);

  return { config, cohort, benchmarks, graph, catalog };
}
