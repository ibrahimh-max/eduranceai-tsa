// Diagnostic Submit Validation — server function that gates report
// generation on genuine engagement time. Runs on the server (Cloudflare
// Worker), not in the browser, so the reject/accept decision can't be
// skipped the way a client-side `if` check trivially could be.
//
// This module does NOT score the diagnostic and does NOT touch a
// database — it is a pure timing computation, same shape as the LLM
// server functions (`lesson.functions.ts`, `doubt.functions.ts`).

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const AnswerTimingSchema = z.object({
  questionId: z.string(),
  /** Wall-clock ms at which this answer was (last) recorded client-side. */
  answeredAt: z.number(),
});

const InputSchema = z.object({
  /** Wall-clock ms at which the attempt began. Anchors the first delta. */
  startedAt: z.number(),
  totalQuestions: z.number().int().nonnegative(),
  answers: z.array(AnswerTimingSchema),
  /** "pulse" scales the minimum active-time gate down (2 min for a
   *  10-question set vs the full diagnostic's 8 min) — same gate, same
   *  formula, just a different attempt size. Defaults to "diagnostic" so
   *  every existing caller is unaffected. */
  attemptType: z.enum(["diagnostic", "pulse"]).default("diagnostic"),
});

export type DiagnosticAttemptStatus = "completed" | "suspect" | "invalid_speed_run";
export type ValidationAttemptType = "diagnostic" | "pulse";

export interface DiagnosticValidationResult {
  valid: boolean;
  status: DiagnosticAttemptStatus;
  reason?: "speed_run";
  /** Summed, per-question-capped active engagement time in ms — never raw
   *  wall-clock (end - start), so a resumed session's idle gap can't count
   *  as time spent working on the test. */
  activeMs: number;
  suspectCount: number;
  answeredCount: number;
  totalQuestions: number;
}

// A real attempt needs at least this much active engagement. Scaled by
// attempt size — a 10-question pulse can't reasonably demand the full
// diagnostic's 8 minutes, but the principle (genuine engagement, not a
// click-through) is identical, so the pulse gate is scaled by the same
// ~48s/question rate as the diagnostic's 8min/40q, rounded to a clean 2min.
const MIN_ACTIVE_MS: Record<ValidationAttemptType, number> = {
  diagnostic: 8 * 60 * 1000, // 8 minutes / 40 questions
  pulse: 2 * 60 * 1000, // 2 minutes / 10 questions
};

// A single question answered faster than this is flagged suspect —
// logged, never rejected on its own (a student can legitimately know a
// fact cold).
const SUSPECT_DELTA_MS = 10 * 1000; // 10 seconds

// Ceiling applied to any one question's delta *before* summing into
// active time. Caps an idle gap (tab closed, session resumed hours
// later) so it can't masquerade as genuine engagement, without needing a
// separate heartbeat/visibility mechanism.
const MAX_ACTIVE_MS_PER_QUESTION = 3 * 60 * 1000; // 3 minutes

// Share of answered questions flagged suspect above which an
// otherwise-long attempt still gets marked for review — catches
// idle-then-rapid-fire click-throughs that clear the total-time bar.
const SUSPECT_SHARE_THRESHOLD = 0.5;

export const validateDiagnosticAttempt = createServerFn({ method: "POST" })
  .validator((d: unknown) => InputSchema.parse(d))
  .handler(async ({ data }): Promise<DiagnosticValidationResult> => {
    // Order by when each answer was actually locked in — free back/forward
    // navigation means that isn't guaranteed to match question order.
    const answered = [...data.answers].sort((a, b) => a.answeredAt - b.answeredAt);

    let cursor = data.startedAt;
    let activeMs = 0;
    let suspectCount = 0;
    for (const a of answered) {
      const rawDelta = Math.max(0, a.answeredAt - cursor);
      if (rawDelta < SUSPECT_DELTA_MS) suspectCount += 1;
      activeMs += Math.min(rawDelta, MAX_ACTIVE_MS_PER_QUESTION);
      cursor = a.answeredAt;
    }

    const answeredCount = answered.length;

    if (activeMs < MIN_ACTIVE_MS[data.attemptType]) {
      return {
        valid: false,
        status: "invalid_speed_run",
        reason: "speed_run",
        activeMs,
        suspectCount,
        answeredCount,
        totalQuestions: data.totalQuestions,
      };
    }

    const suspectShare = answeredCount > 0 ? suspectCount / answeredCount : 0;
    const status: DiagnosticAttemptStatus =
      suspectShare > SUSPECT_SHARE_THRESHOLD ? "suspect" : "completed";

    return {
      valid: true,
      status,
      activeMs,
      suspectCount,
      answeredCount,
      totalQuestions: data.totalQuestions,
    };
  });
