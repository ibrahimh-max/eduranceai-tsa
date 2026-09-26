import type { TeacherEvent } from "./types";

/** Converts already-decided Math outcomes into the shared teacher vocabulary.
 * It never scores, persists, selects, or advances Math activities. */
export class MathTeacherEventMapper {
  private successes = 0;
  private consecutiveSuccesses = 0;
  private awaitingRecovery = false;

  success(completedCount: number, context = "math"): TeacherEvent {
    this.successes += 1;
    this.consecutiveSuccesses += 1;
    if (this.awaitingRecovery) {
      this.awaitingRecovery = false;
      return { type: "recovery", context };
    }
    if (this.successes === 1) return { type: "first_success", context };
    if (completedCount > 0 && completedCount % 10 === 0) {
      return { type: "milestone", context };
    }
    if (this.consecutiveSuccesses % 3 === 0) return { type: "streak", context };
    return { type: "success", context };
  }

  genuineError(attemptNumber: number, context = "math"): TeacherEvent {
    this.consecutiveSuccesses = 0;
    if (attemptNumber > 1) {
      this.awaitingRecovery = true;
      return { type: "repeated_error", context };
    }
    return { type: "first_error", context };
  }

  technicalRetry(context = "math"): TeacherEvent {
    return { type: "technical_retry", context };
  }
}
