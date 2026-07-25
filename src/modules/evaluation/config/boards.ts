// Evaluation Engine — board registry.
//
// Every board is a data record. Supporting a new board (IB, IGCSE, a state
// board, an international curriculum) means adding an entry here or merging
// one in at runtime via `registerBoard` — no analysis code changes.
//
// Benchmarks ship as `null` on purpose. They are placeholders until real
// board/state/national datasets are published; the board analysis renders
// them as "awaiting data" so report layout is stable from day one and no
// invented number ever reaches a parent.

import type { BoardId } from "../types";
import type { BoardConfig, BoardBenchmarks, GradingBand } from "./types";

/**
 * Default grading bands.
 *
 * 90–100 A+ · 80–89 A · 65–79 B · 50–64 C · 35–49 D · <35 Fail
 *
 * Ordered high → low and covering 0–100 with no gaps, which the board
 * analysis relies on to guarantee every score resolves to exactly one band.
 */
export const DEFAULT_GRADING_BANDS: readonly GradingBand[] = [
  {
    id: "a_plus",
    label: "A+",
    minPercentage: 90,
    maxPercentage: 100,
    isPassing: true,
    description: "Outstanding",
  },
  {
    id: "a",
    label: "A",
    minPercentage: 80,
    maxPercentage: 89,
    isPassing: true,
    description: "Excellent",
  },
  {
    id: "b",
    label: "B",
    minPercentage: 65,
    maxPercentage: 79,
    isPassing: true,
    description: "Good",
  },
  {
    id: "c",
    label: "C",
    minPercentage: 50,
    maxPercentage: 64,
    isPassing: true,
    description: "Satisfactory",
  },
  {
    id: "d",
    label: "D",
    minPercentage: 35,
    maxPercentage: 49,
    isPassing: true,
    description: "Needs improvement",
  },
  {
    id: "fail",
    label: "Fail",
    minPercentage: 0,
    maxPercentage: 34,
    isPassing: false,
    description: "Below passing standard",
  },
] as const;

/** All benchmarks unpublished. The expected starting state for every board. */
export const EMPTY_BENCHMARKS: BoardBenchmarks = {
  boardAveragePercentage: null,
  boardPassPercentage: null,
  stateAveragePercentage: null,
  nationalAveragePercentage: null,
};

const DEFAULT_PASSING_PERCENTAGE = 35;

function makeBoard(
  id: BoardId,
  name: string,
  overrides: Partial<Omit<BoardConfig, "id" | "name">> = {},
): BoardConfig {
  return {
    id,
    name,
    passingPercentage: overrides.passingPercentage ?? DEFAULT_PASSING_PERCENTAGE,
    gradingBands: overrides.gradingBands ?? DEFAULT_GRADING_BANDS,
    benchmarks: overrides.benchmarks ?? EMPTY_BENCHMARKS,
  };
}

/**
 * Boards known at build time. Each starts from the shared defaults and can
 * diverge independently — changing CBSE's bands must never affect SSC.
 */
export const DEFAULT_BOARDS: Readonly<Record<BoardId, BoardConfig>> = {
  ssc: makeBoard("ssc", "SSC"),
  cbse: makeBoard("cbse", "CBSE"),
  icse: makeBoard("icse", "ICSE"),
  // Registered because the app's own `Board` union (src/types) can produce
  // these two. Without entries here those students would get a
  // no_board_config card, which is a configuration gap rather than a real
  // "we don't know your board" state. Bands are the shared defaults until
  // board-specific rules are supplied.
  state: makeBoard("state", "State Board"),
  ib: makeBoard("ib", "IB"),
};

/** Boards are looked up case-insensitively; ids are normalised on the way in. */
export function normalizeBoardId(board: string): BoardId {
  return board.trim().toLowerCase();
}

/**
 * Return a new registry with `board` added or replaced.
 *
 * Pure — callers hold the result rather than mutating shared state, which
 * keeps per-tenant board customisation safe under concurrency.
 */
export function registerBoard(
  registry: Readonly<Record<BoardId, BoardConfig>>,
  board: BoardConfig,
): Readonly<Record<BoardId, BoardConfig>> {
  return { ...registry, [normalizeBoardId(board.id)]: board };
}

export function lookupBoard(
  registry: Readonly<Record<BoardId, BoardConfig>>,
  board: string | null | undefined,
): BoardConfig | null {
  if (!board) return null;
  return registry[normalizeBoardId(board)] ?? null;
}

/** Build a board config from scratch without repeating the shared defaults. */
export { makeBoard };
