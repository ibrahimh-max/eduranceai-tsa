// Question Repository — data access layer for the Diagnostic Engine.
//
// The engine and renderer never touch a database, an API, or a file.
// They depend on the `QuestionRepository` interface below. Tomorrow the
// concrete implementation can be swapped for Supabase, a REST API, or an
// AI-generated source without touching engine or UI code.
//
// This file contains ZERO content — no questions, no placeholders, no
// hardcoded subjects. Only the contract, a filter pipeline, and a
// null-object implementation that returns empty results.

import type {
  BloomLevel,
  Difficulty,
  DiagnosticBoard,
  DiagnosticGrade,
  DiagnosticQuestion,
  DiagnosticQuestionType,
  DiagnosticSubject,
  DiagnosticSubjectId,
  DiagnosticTier,
  QuestionBank,
} from "./bank";

// ---------- query contract ----------
/** Full future query surface. All fields are optional so the same
 *  repository can serve the diagnostic screen (board + grade), the
 *  admin console (concept-level filters), or an adaptive engine
 *  (tier + bloom + difficulty) without a new method. */
export interface QuestionQuery {
  board?: DiagnosticBoard;
  grade?: DiagnosticGrade;
  subject?: DiagnosticSubjectId;
  tier?: DiagnosticTier;
  question_type?: DiagnosticQuestionType;
  concept?: string;
  difficulty?: Difficulty;
  bloom_level?: BloomLevel;
  /** Multi-value convenience filters. */
  subjects?: DiagnosticSubjectId[];
  tiers?: DiagnosticTier[];
}

export type QuestionSort =
  | "natural"
  | "tier_asc"
  | "difficulty_asc"
  | "difficulty_desc"
  | "bloom_asc";

export interface RepositoryOptions {
  sort?: QuestionSort;
  /** Hard cap; applied after filter + sort. */
  limit?: number;
}

export type LoadStatus = "idle" | "loading" | "ready" | "empty" | "error";

/** Envelope returned by the repository. The UI can render loading /
 *  empty / error states off `status` without inspecting `questions`. */
export interface QuestionBankResult {
  status: LoadStatus;
  subjects: DiagnosticSubject[];
  questions: DiagnosticQuestion[];
  error?: string;
  /** True when the source is definitively empty (no questions available)
   *  vs merely still loading — used to show "Question Bank Not Available". */
  isEmpty: boolean;
}

// ---------- repository contract ----------
export interface QuestionRepository {
  readonly name: string;
  /** Fetch subjects available for the given board + grade. */
  listSubjects(query: QuestionQuery): Promise<DiagnosticSubject[]>;
  /** Fetch questions matching the query. */
  listQuestions(
    query: QuestionQuery,
    options?: RepositoryOptions,
  ): Promise<DiagnosticQuestion[]>;
  /** Convenience: subjects + questions in a single envelope. */
  load(
    query: QuestionQuery,
    options?: RepositoryOptions,
  ): Promise<QuestionBankResult>;
}

// ---------- filter + sort primitives ----------
const BLOOM_RANK: Record<BloomLevel, number> = {
  remember: 0,
  understand: 1,
  apply: 2,
  analyze: 3,
  evaluate: 4,
  create: 5,
};

const DIFFICULTY_RANK: Record<Difficulty, number> = {
  easy: 0,
  medium: 1,
  hard: 2,
};

export function filterQuestions(
  questions: DiagnosticQuestion[],
  q: QuestionQuery,
): DiagnosticQuestion[] {
  return questions.filter((row) => {
    if (q.board && row.board !== q.board) return false;
    if (q.grade != null && row.grade !== q.grade) return false;
    if (q.subject && row.subject !== q.subject) return false;
    if (q.subjects && q.subjects.length > 0 && !q.subjects.includes(row.subject))
      return false;
    if (q.tier != null && row.tier !== q.tier) return false;
    if (q.tiers && q.tiers.length > 0 && !q.tiers.includes(row.tier))
      return false;
    if (q.question_type && row.question_type !== q.question_type) return false;
    if (q.concept && row.concept !== q.concept) return false;
    if (q.difficulty && row.difficulty !== q.difficulty) return false;
    if (q.bloom_level && row.bloom_level !== q.bloom_level) return false;
    return true;
  });
}

export function sortQuestions(
  questions: DiagnosticQuestion[],
  sort: QuestionSort = "natural",
): DiagnosticQuestion[] {
  if (sort === "natural") return questions;
  const copy = [...questions];
  switch (sort) {
    case "tier_asc":
      copy.sort((a, b) => a.tier - b.tier);
      break;
    case "difficulty_asc":
      copy.sort(
        (a, b) => DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[b.difficulty],
      );
      break;
    case "difficulty_desc":
      copy.sort(
        (a, b) => DIFFICULTY_RANK[b.difficulty] - DIFFICULTY_RANK[a.difficulty],
      );
      break;
    case "bloom_asc":
      copy.sort(
        (a, b) => BLOOM_RANK[a.bloom_level] - BLOOM_RANK[b.bloom_level],
      );
      break;
  }
  return copy;
}

export function applyOptions(
  questions: DiagnosticQuestion[],
  options?: RepositoryOptions,
): DiagnosticQuestion[] {
  let out = sortQuestions(questions, options?.sort ?? "natural");
  if (options?.limit != null && options.limit >= 0) {
    out = out.slice(0, options.limit);
  }
  return out;
}

// ---------- base class (adapters extend this) ----------
/** Shared boilerplate for concrete adapters. A subclass only implements
 *  `fetchAll(query)`; filter, sort, limit and envelope construction are
 *  handled here so every backend behaves identically to the engine. */
export abstract class BaseQuestionRepository implements QuestionRepository {
  abstract readonly name: string;

  protected abstract fetchAll(query: QuestionQuery): Promise<QuestionBank>;

  async listSubjects(query: QuestionQuery): Promise<DiagnosticSubject[]> {
    const bank = await this.fetchAll(query);
    return bank.subjects;
  }

  async listQuestions(
    query: QuestionQuery,
    options?: RepositoryOptions,
  ): Promise<DiagnosticQuestion[]> {
    const bank = await this.fetchAll(query);
    return applyOptions(filterQuestions(bank.questions, query), options);
  }

  async load(
    query: QuestionQuery,
    options?: RepositoryOptions,
  ): Promise<QuestionBankResult> {
    try {
      const bank = await this.fetchAll(query);
      const questions = applyOptions(
        filterQuestions(bank.questions, query),
        options,
      );
      const isEmpty = questions.length === 0;
      return {
        status: isEmpty ? "empty" : "ready",
        subjects: bank.subjects,
        questions,
        isEmpty,
      };
    } catch (err) {
      return {
        status: "error",
        subjects: [],
        questions: [],
        isEmpty: true,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}

// ---------- null-object adapter ----------
/** The current adapter — returns an empty bank so the UI renders its
 *  "Question Bank Not Available" state. Swap this out for a Supabase /
 *  REST / AI adapter later without touching the engine or the UI. */
export class EmptyQuestionRepository extends BaseQuestionRepository {
  readonly name = "empty";
  protected async fetchAll(_query: QuestionQuery): Promise<QuestionBank> {
    return { subjects: [], questions: [] };
  }
}

// ---------- dependency injection ----------
let activeRepository: QuestionRepository = new EmptyQuestionRepository();

/** Swap the active repository at app boot (or in tests). Everything
 *  downstream — engine, hooks, UI — reads from `getQuestionRepository()`. */
export function setQuestionRepository(repo: QuestionRepository): void {
  activeRepository = repo;
}

export function getQuestionRepository(): QuestionRepository {
  return activeRepository;
}

// ---------- initial "loading" envelope ----------
export const INITIAL_RESULT: QuestionBankResult = {
  status: "idle",
  subjects: [],
  questions: [],
  isEmpty: false,
};

export const LOADING_RESULT: QuestionBankResult = {
  status: "loading",
  subjects: [],
  questions: [],
  isEmpty: false,
};
