import type { TeacherEvent } from "./types";

/** Maps Writing presentation outcomes onto the shared teacher vocabulary.
 * It does not grade traces, count attempts, persist evidence, or advance the
 * sequence; the Writing route remains the owner of all learning behavior. */
export class WritingTeacherEventMapper {
  private successes = 0;
  private consecutiveSuccesses = 0;

  success(assisted: boolean, context = "writing"): TeacherEvent {
    this.successes += 1;
    this.consecutiveSuccesses += 1;
    if (assisted) return { type: "recovery", context };
    if (this.successes === 1) return { type: "first_success", context };
    if (this.consecutiveSuccesses % 3 === 0) return { type: "streak", context };
    return { type: "success", context };
  }

  genuineError(attemptNumber: number, context = "writing"): TeacherEvent {
    this.consecutiveSuccesses = 0;
    return { type: attemptNumber > 1 ? "repeated_error" : "first_error", context };
  }

  demonstration(context = "writing"): TeacherEvent {
    return { type: "demonstration", context };
  }

  technicalRetry(context = "writing"): TeacherEvent {
    return { type: "technical_retry", context };
  }
}
