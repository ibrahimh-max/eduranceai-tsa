import type { TeacherEvent } from "./types";

/** Maps Reading outcomes onto teacher events only. It never selects content,
 * scores mastery, advances an item, or changes retry semantics. */
export class ReadingTeacherEventMapper {
  private successes = 0;
  private consecutiveSuccesses = 0;
  private genuineErrors = 0;
  private awaitingRecovery = false;

  success(context?: string): TeacherEvent {
    this.successes += 1;
    this.consecutiveSuccesses += 1;
    if (this.awaitingRecovery) {
      this.awaitingRecovery = false;
      return { type: "recovery", context };
    }
    if (this.successes === 1) return { type: "first_success", context };
    if (this.consecutiveSuccesses % 3 === 0) return { type: "streak", context };
    return { type: "success", context };
  }

  genuineError(attemptNumber: number, context?: string): TeacherEvent {
    this.genuineErrors += 1;
    this.consecutiveSuccesses = 0;
    if (attemptNumber > 1) {
      this.awaitingRecovery = true;
      return { type: "repeated_error", context };
    }
    return { type: "first_error", context };
  }

  /** Technical failures deliberately do not touch genuine-error, success,
   * streak, or recovery counters. */
  technicalRetry(context?: string): TeacherEvent {
    return { type: "technical_retry", context };
  }
}
