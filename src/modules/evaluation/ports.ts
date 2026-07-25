// Evaluation Engine — data ports (hexagonal boundary).
//
// The engine never talks to Supabase, HTTP or localStorage. It declares the
// data it needs as interfaces; adapters implement them. That keeps every
// analysis module pure and testable, and lets the same engine run in the
// browser, in a Worker, or in a batch job over a whole district.
//
// All ports are async because real implementations hit a network. Analysis
// itself stays synchronous and pure — I/O happens once, up front, in
// `context.ts`, then N student reports are computed from the resolved data.

import type {
  Availability,
  BoardId,
  CareerId,
  ChapterId,
  CohortKey,
  ConceptId,
  GradeId,
  Percentage,
  SkillId,
  SubjectId,
} from "./types";
import type { ScoreDistribution } from "./math/statistics";
import type { BoardBenchmarks } from "./config/types";

// ---------------------------------------------------------------------------
// 1. Class cohort
// ---------------------------------------------------------------------------

export interface CohortScoreEntry {
  readonly studentId: string;
  readonly score: Percentage;
}

/**
 * A cohort's scores, already reduced to a distribution.
 *
 * Deliberately does NOT carry per-student rows. A report for student X must
 * not require — or be able to leak — the identities and scores of X's
 * classmates. The adapter aggregates server-side; the engine sees only the
 * shape of the distribution.
 */
export interface ClassCohortSnapshot {
  readonly key: CohortKey;
  readonly distribution: ScoreDistribution;
  /** Epoch ms the snapshot was aggregated. Enables cache invalidation. */
  readonly capturedAt: number;
}

export interface ClassCohortProvider {
  /**
   * Aggregate scores for one cohort. Returns `unavailable` when the class
   * has not sat the diagnostic — the individual-student case, which is the
   * norm outside school deployments.
   */
  getCohort(key: CohortKey): Promise<Availability<ClassCohortSnapshot>>;
}

// ---------------------------------------------------------------------------
// 2. Board benchmarks
// ---------------------------------------------------------------------------

export interface BoardBenchmarkQuery {
  readonly board: BoardId;
  readonly grade: GradeId;
  /** Optional narrowing for state-level figures. */
  readonly state?: string;
  /** Optional subject-level benchmarks; omit for overall. */
  readonly subject?: SubjectId;
}

/**
 * Live benchmark values, overriding whatever placeholders the board config
 * carries. Any field may still be null — partial publication is expected
 * (a national average may exist long before a state one does).
 */
export interface BoardBenchmarkProvider {
  getBenchmarks(
    query: BoardBenchmarkQuery,
  ): Promise<Availability<BoardBenchmarks>>;
}

// ---------------------------------------------------------------------------
// 3. Concept / skill graph
// ---------------------------------------------------------------------------

/**
 * One node of the Question → Subject → Chapter → Concept → Skill chain.
 *
 * Concepts carry many skills and skills recur across concepts, so the
 * relationship is many-to-many in both directions.
 */
export interface ConceptNode {
  readonly conceptId: ConceptId;
  readonly name: string;
  readonly subjectId: SubjectId;
  readonly chapterId: ChapterId | null;
  readonly skillIds: readonly SkillId[];
}

export interface SkillNode {
  readonly skillId: SkillId;
  readonly name: string;
  readonly description?: string;
}

/** Binds a served question to its place in the taxonomy. */
export interface QuestionMapping {
  readonly questionId: string;
  readonly subjectId: SubjectId;
  readonly chapterId: ChapterId | null;
  readonly conceptId: ConceptId;
}

/**
 * Resolved taxonomy for one evaluation.
 *
 * Lookups are Maps rather than arrays: concept resolution runs once per
 * answered question, so O(1) matters at cohort scale.
 */
export interface ConceptGraph {
  readonly concepts: ReadonlyMap<ConceptId, ConceptNode>;
  readonly skills: ReadonlyMap<SkillId, SkillNode>;
  /** questionId → mapping. Empty until the question bank is tagged. */
  readonly questionMappings: ReadonlyMap<string, QuestionMapping>;
}

export interface ConceptGraphQuery {
  readonly board: BoardId;
  readonly grade: GradeId;
  /** Restrict to the concepts actually touched by this diagnostic. */
  readonly conceptIds?: readonly ConceptId[];
}

export interface ConceptGraphProvider {
  getGraph(query: ConceptGraphQuery): Promise<Availability<ConceptGraph>>;
}

// ---------------------------------------------------------------------------
// 4. Career mappings
// ---------------------------------------------------------------------------

export interface CareerNode {
  readonly careerId: CareerId;
  readonly title: string;
  readonly description?: string;
  /** e.g. "STEM", "Social Sciences". Free-form for future grouping. */
  readonly clusters?: readonly string[];
}

/**
 * A weighted edge from a concept or a skill to a career.
 *
 * Both directions are many-to-many by construction: one concept links to
 * many careers (Statistics → Data Analyst, Actuary) and one career draws on
 * many concepts (Data Analyst ← Statistics, Pattern Recognition).
 */
export interface CareerLink {
  readonly careerId: CareerId;
  /** Relevance of this source to the career, 0–1. */
  readonly relevance: number;
  readonly rationale?: string;
}

export interface CareerCatalog {
  readonly careers: ReadonlyMap<CareerId, CareerNode>;
  readonly byConcept: ReadonlyMap<ConceptId, readonly CareerLink[]>;
  readonly bySkill: ReadonlyMap<SkillId, readonly CareerLink[]>;
}

export interface CareerCatalogQuery {
  readonly board: BoardId;
  readonly grade: GradeId;
}

export interface CareerMappingProvider {
  getCatalog(query: CareerCatalogQuery): Promise<Availability<CareerCatalog>>;
}

// ---------------------------------------------------------------------------
// Bundle
// ---------------------------------------------------------------------------

/**
 * Every port the engine can consume. All optional — an omitted provider
 * simply makes its dimension report as unavailable, which is how the engine
 * degrades to today's marks-only behaviour without special-casing.
 */
export interface EvaluationProviders {
  readonly cohort?: ClassCohortProvider;
  readonly benchmarks?: BoardBenchmarkProvider;
  readonly conceptGraph?: ConceptGraphProvider;
  readonly careers?: CareerMappingProvider;
}
