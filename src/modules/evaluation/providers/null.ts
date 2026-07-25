// Evaluation Engine — null providers.
//
// The default wiring. Every port reports its dimension as unavailable with
// a precise reason, which is exactly the correct behaviour before the
// cohort, benchmark, taxonomy and career datasets exist.
//
// This is what keeps the redesign non-breaking: with no providers supplied,
// the engine produces a report whose new dimensions are honest placeholders
// while score analysis works exactly as before.

import { unavailable } from "../types";
import type {
  BoardBenchmarkProvider,
  CareerCatalog,
  CareerMappingProvider,
  ClassCohortProvider,
  ConceptGraph,
  ConceptGraphProvider,
  EvaluationProviders,
} from "../ports";

export const EMPTY_CONCEPT_GRAPH: ConceptGraph = {
  concepts: new Map(),
  skills: new Map(),
  questionMappings: new Map(),
};

export const EMPTY_CAREER_CATALOG: CareerCatalog = {
  careers: new Map(),
  byConcept: new Map(),
  bySkill: new Map(),
};

export const NULL_COHORT_PROVIDER: ClassCohortProvider = {
  getCohort: async () =>
    unavailable("no_class_data", "No cohort provider is configured."),
};

export const NULL_BENCHMARK_PROVIDER: BoardBenchmarkProvider = {
  getBenchmarks: async () =>
    unavailable(
      "no_benchmark_data",
      "No benchmark provider is configured; board config placeholders apply.",
    ),
};

export const NULL_CONCEPT_GRAPH_PROVIDER: ConceptGraphProvider = {
  getGraph: async () =>
    unavailable(
      "no_concept_mappings",
      "Question → Subject → Chapter → Concept → Skill mappings are not published yet.",
    ),
};

export const NULL_CAREER_PROVIDER: CareerMappingProvider = {
  getCatalog: async () =>
    unavailable(
      "no_career_mappings",
      "Career mapping dataset is not published yet.",
    ),
};

/** All ports null. Safe to pass anywhere a provider bundle is expected. */
export const NULL_PROVIDERS: EvaluationProviders = {
  cohort: NULL_COHORT_PROVIDER,
  benchmarks: NULL_BENCHMARK_PROVIDER,
  conceptGraph: NULL_CONCEPT_GRAPH_PROVIDER,
  careers: NULL_CAREER_PROVIDER,
};
