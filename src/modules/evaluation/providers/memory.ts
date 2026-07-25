// Evaluation Engine — in-memory providers.
//
// Reference implementations for tests, seeding, admin previews and the
// school-upload path (a CSV of 50 scores becomes a cohort without a
// database round-trip). Production adapters implement the same ports
// against Supabase; nothing downstream can tell the difference.

import { available, unavailable, cohortKeyToString } from "../types";
import type { Availability, CohortKey, Percentage } from "../types";
import { buildDistribution } from "../math/statistics";
import type {
  BoardBenchmarkProvider,
  BoardBenchmarkQuery,
  CareerCatalog,
  CareerMappingProvider,
  ClassCohortProvider,
  ClassCohortSnapshot,
  CohortScoreEntry,
  ConceptGraph,
  ConceptGraphProvider,
} from "../ports";
import type { BoardBenchmarks } from "../config/types";

/**
 * Reduce raw cohort scores to a snapshot.
 *
 * Call once per cohort, then reuse the result across every student report
 * in that cohort — the sort happens here, not per student.
 */
export function buildCohortSnapshot(
  key: CohortKey,
  entries: readonly CohortScoreEntry[],
  options?: { capturedAt?: number; decimals?: number },
): ClassCohortSnapshot {
  return {
    key,
    distribution: buildDistribution(
      entries.map((e) => e.score),
      options?.decimals ?? 2,
    ),
    capturedAt: options?.capturedAt ?? Date.now(),
  };
}

export class InMemoryCohortProvider implements ClassCohortProvider {
  private readonly snapshots = new Map<string, ClassCohortSnapshot>();

  constructor(snapshots: readonly ClassCohortSnapshot[] = []) {
    for (const snapshot of snapshots) {
      this.snapshots.set(cohortKeyToString(snapshot.key), snapshot);
    }
  }

  /** Add or replace a cohort. Returns `this` for fluent seeding. */
  set(snapshot: ClassCohortSnapshot): this {
    this.snapshots.set(cohortKeyToString(snapshot.key), snapshot);
    return this;
  }

  /** Convenience: seed straight from raw scores. */
  setScores(key: CohortKey, entries: readonly CohortScoreEntry[]): this {
    return this.set(buildCohortSnapshot(key, entries));
  }

  async getCohort(key: CohortKey): Promise<Availability<ClassCohortSnapshot>> {
    const snapshot = this.snapshots.get(cohortKeyToString(key));
    if (!snapshot) {
      return unavailable(
        "no_class_data",
        `No cohort recorded for ${cohortKeyToString(key)}.`,
      );
    }
    return available(snapshot);
  }
}

export class StaticBenchmarkProvider implements BoardBenchmarkProvider {
  constructor(private readonly benchmarks: BoardBenchmarks) {}

  async getBenchmarks(
    _query: BoardBenchmarkQuery,
  ): Promise<Availability<BoardBenchmarks>> {
    return available(this.benchmarks);
  }
}

export class StaticConceptGraphProvider implements ConceptGraphProvider {
  constructor(private readonly graph: ConceptGraph) {}

  async getGraph(): Promise<Availability<ConceptGraph>> {
    if (this.graph.concepts.size === 0) {
      return unavailable("no_concept_mappings", "Concept graph is empty.");
    }
    return available(this.graph);
  }
}

export class StaticCareerProvider implements CareerMappingProvider {
  constructor(private readonly catalog: CareerCatalog) {}

  async getCatalog(): Promise<Availability<CareerCatalog>> {
    if (this.catalog.careers.size === 0) {
      return unavailable("no_career_mappings", "Career catalog is empty.");
    }
    return available(this.catalog);
  }
}

/** Re-exported so seeding code need not import from `../types`. */
export type { CohortScoreEntry, Percentage };
