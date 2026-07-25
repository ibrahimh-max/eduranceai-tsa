// Evaluation Engine — core primitives shared by every analysis module.
//
// The single most important type here is `Availability<T>`. Every analysis
// dimension can legitimately have no data yet (no cohort uploaded, no board
// benchmarks published, no career dataset). Rather than returning nulls,
// throwing, or inventing numbers, every module returns an `Availability<T>`
// so the caller is forced to handle the "not yet" case explicitly and the
// report renderer can show a real placeholder.
//
// This module is UI-free, AI-free, network-free and fully deterministic.

/** Why a dimension could not be computed. Renderers map these to copy. */
export type UnavailableReason =
  | "no_class_data"
  | "insufficient_cohort"
  | "student_not_in_cohort"
  | "no_board_config"
  | "no_benchmark_data"
  | "no_concept_data"
  | "no_concept_mappings"
  | "no_career_mappings"
  | "insufficient_evidence"
  | "not_configured";

/**
 * A value that may not be computable yet.
 *
 * Deliberately a discriminated union rather than `T | null` so that a
 * missing dimension always carries a machine-readable reason, and so
 * adding a new dimension cannot silently render as a blank card.
 */
export interface AvailableResult<T> {
  readonly status: "available";
  readonly data: T;
}

export interface UnavailableResult {
  readonly status: "unavailable";
  readonly reason: UnavailableReason;
  /** Human-readable context for debugging / admin surfaces. */
  readonly detail?: string;
}

/**
 * Named union members (rather than inline object literals) so that the
 * negative branch of `isAvailable` narrows to `UnavailableResult`, which is
 * payload-independent and therefore assignable across type parameters —
 * that is what lets `mapAvailable` forward an unavailable state unchanged.
 */
export type Availability<T> = AvailableResult<T> | UnavailableResult;

export function available<T>(data: T): Availability<T> {
  return { status: "available", data };
}

export function unavailable<T>(
  reason: UnavailableReason,
  detail?: string,
): Availability<T> {
  return detail === undefined
    ? { status: "unavailable", reason }
    : { status: "unavailable", reason, detail };
}

export function isAvailable<T>(
  value: Availability<T>,
): value is AvailableResult<T> {
  return value.status === "available";
}

/** Read the value or fall back. Never throws. */
export function unwrapOr<T>(value: Availability<T>, fallback: T): T {
  return isAvailable(value) ? value.data : fallback;
}

/** Transform the payload, preserving an `unavailable` state untouched. */
export function mapAvailable<T, U>(
  value: Availability<T>,
  fn: (data: T) => U,
): Availability<U> {
  return isAvailable(value) ? available(fn(value.data)) : value;
}

// ---------- shared identity types ----------

/** Board identifier. Open string so new boards need no code change. */
export type BoardId = string;
export type GradeId = number;
export type SubjectId = string;
export type ChapterId = string;
export type ConceptId = string;
export type SkillId = string;
export type CareerId = string;

/**
 * Identifies the cohort a student was assessed within. All four fields are
 * required for a cohort to be comparable — mixing sections or boards would
 * make rank and percentile meaningless.
 */
export interface CohortKey {
  readonly schoolId: string;
  readonly board: BoardId;
  readonly grade: GradeId;
  readonly section: string;
  /** Distinguishes separate sittings of the same diagnostic. */
  readonly assessmentId: string;
}

/** Stable, order-independent string form of a cohort key (cache/index key). */
export function cohortKeyToString(key: CohortKey): string {
  return [
    key.schoolId,
    key.board,
    String(key.grade),
    key.section,
    key.assessmentId,
  ]
    .map((part) => part.trim().toLowerCase())
    .join("::");
}

/** A normalised 0–100 score. The engine speaks only in percentages. */
export type Percentage = number;

export function clampPercentage(value: number): Percentage {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 100) return 100;
  return value;
}

/** Round to a fixed number of decimals without float drift surprises. */
export function round(value: number, decimals = 0): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
