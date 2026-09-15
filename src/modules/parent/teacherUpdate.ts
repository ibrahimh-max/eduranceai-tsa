// Parent-Teacher Update System — turns the existing point-in-time
// TeacherShareSheet into a genuine update: what's changed since the last
// time a parent shared, not a fresh restate of current state every time.
//
// ARCHITECTURAL CONTRACT — same as summary.ts/insights.ts: a PURE
// CONSUMER. The only new state anywhere in this feature is the
// last-shared-at marker itself (modules/parent/shareTracking.ts); every
// "what's changed" value here is a translation of things that already
// exist:
//
//   - Confusion Detection   (modules/adaptive/confusion.ts) -> model.signals.recentlyResolvedConfusions,
//                            filtered by the last-share timestamp, not re-derived
//   - Mastery-band movement (modules/parent/insights.ts's bandMovementsInWindow) -> re-windowed to
//                            [lastSharedAt, asOf] instead of the 4-week default
//   - The full snapshot     (modules/parent/summary.ts's teacherExportFrom) -> unchanged, used verbatim
//                            when there is no prior share to compare against

import type { ChildMasteryModel } from "../mastery/types";
import type { LearningHistoryEntry } from "../mastery/learningHistory";
import { bandMovementsInWindow, resolvedPatternMessage, type BandMovement } from "./insights";
import { teacherExportFrom, type ParentSummary, type TeacherExport } from "./summary";

export interface ResolvedPattern {
  message: string;
}

export interface TeacherUpdateSince {
  sinceMs: number;
  resolvedConfusions: ResolvedPattern[];
  bandMovements: BandMovement[];
  hasChanges: boolean;
}

export interface TeacherUpdate {
  generatedAt: string;
  /** Null when there is no prior share to compare against — the caller
   *  must render the plain snapshot with no "changes" framing, per the
   *  brief's explicit "don't imply history that doesn't exist" rule. */
  since: TeacherUpdateSince | null;
  /** The same full snapshot the one-off export already shows — always
   *  present, so the sheet never depends on `since` existing. */
  export: TeacherExport;
}

export interface TeacherUpdateInput {
  model: ChildMasteryModel;
  history: readonly LearningHistoryEntry[];
  summary: ParentSummary;
  /** Explicit clock keeps the projection reproducible, as elsewhere. */
  asOf: string;
  /** From modules/parent/shareTracking.ts — null on a first share. */
  lastSharedAt: number | null;
}

export function buildTeacherUpdate(input: TeacherUpdateInput): TeacherUpdate {
  const asOfMs = Date.parse(input.asOf);
  if (!Number.isFinite(asOfMs)) throw new Error("Teacher update asOf must be a valid timestamp");
  const teacherExport = teacherExportFrom(input.summary);

  // No prior share (or a clock anomaly putting it in the future) — the
  // full snapshot, exactly as the existing one-off export shows it.
  if (input.lastSharedAt === null || input.lastSharedAt >= asOfMs) {
    return { generatedAt: input.asOf, since: null, export: teacherExport };
  }

  const sinceMs = input.lastSharedAt;

  // Confusion Detection already decided which confusions are resolved and
  // when — this only filters that existing list to "since the last share".
  const resolvedConfusions: ResolvedPattern[] = input.model.signals.recentlyResolvedConfusions
    .filter((signal) => signal.resolvedAt !== null && Date.parse(signal.resolvedAt) >= sinceMs)
    .map((signal): ResolvedPattern => ({ message: resolvedPatternMessage(signal.skillIds) }));

  const bandMovements = bandMovementsInWindow(input.history, input.model, sinceMs, asOfMs);

  return {
    generatedAt: input.asOf,
    since: {
      sinceMs,
      resolvedConfusions,
      bandMovements,
      hasChanges: resolvedConfusions.length > 0 || bandMovements.length > 0,
    },
    export: teacherExport,
  };
}
