import { selectDialogue } from "./selectDialogue";
import type {
  DialogueLine,
  DialoguePriority,
  EduBehaviorState,
  TeacherAudioPort,
  TeacherDialogueSnapshot,
  TeacherEvent,
  TeacherEventType,
} from "./types";

const PRIORITY: Record<DialoguePriority, number> = { low: 10, medium: 20, high: 30, highest: 40 };
const OBSOLETES_PRIOR_SPEECH = new Set<TeacherEventType>([
  "activity_started",
  "skill_transition",
  "instruction",
  "technical_retry",
]);

/** Only plain, finished sentences may replace a recorded line: nothing
 *  empty, and nothing that still looks like a template slot or a stringified
 *  null/undefined/identifier. Anything else falls back to the recorded line. */
export function speakablePersonalText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (text.length === 0 || text.length > 160) return null;
  if (/\b(undefined|null|NaN)\b|\{|\}|\$|<|>|\[object/i.test(text)) return null;
  if (/[0-9a-f]{8}-[0-9a-f]{4}-/i.test(text)) return null; // a raw uuid
  return text;
}

export class TeacherDialogueController {
  private snapshot: TeacherDialogueSnapshot = {
    behavior: "idle",
    currentDialogue: null,
    isSpeaking: false,
    recentDialogueIds: [],
  };
  private eventCounts: Partial<Record<TeacherEventType, number>> = {};
  private routineSuccessCount = 0;
  private generation = 0;
  private inputBehavior: "idle" | "listening" | "thinking" = "idle";
  private listeners = new Set<() => void>();

  constructor(private readonly audio: TeacherAudioPort) {}

  getSnapshot = (): TeacherDialogueSnapshot => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private publish(patch: Partial<TeacherDialogueSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.listeners) listener();
  }

  /** Ordinary success is deliberately sparse: only every third routine
   * success is voiced. First success, streaks, recovery, and milestones are
   * separate meaningful events and are not throttled here. */
  private shouldSpeak(event: TeacherEvent): boolean {
    if (event.type !== "success") return true;
    this.routineSuccessCount += 1;
    return this.routineSuccessCount % 3 === 0;
  }

  async handle(event: TeacherEvent): Promise<DialogueLine | null> {
    this.eventCounts[event.type] = (this.eventCounts[event.type] ?? 0) + 1;
    if (!this.shouldSpeak(event)) return null;
    if (this.inputBehavior === "listening" && event.type !== "technical_retry") return null;

    const chosen = selectDialogue(event, {
      recentIds: this.snapshot.recentDialogueIds,
      eventCounts: this.eventCounts,
    });
    if (!chosen) return null;
    // A personalized sentence (the child's name) replaces the words shown on
    // screen but keeps everything else about the line, INCLUDING its recorded
    // clip: Edu says the generic line in its own voice ("Hi! I'm glad you're
    // here...") while the bubble shows the name. No clip can contain a name,
    // and the browser's robotic voice is never used for Edu.
    const personal = speakablePersonalText(event.spokenText);
    const selected: DialogueLine = personal ? { ...chosen, text: personal } : chosen;

    const current = this.snapshot.currentDialogue;
    if (
      this.snapshot.isSpeaking &&
      current &&
      !OBSOLETES_PRIOR_SPEECH.has(event.type) &&
      PRIORITY[selected.priority] <= PRIORITY[current.priority]
    ) {
      return null;
    }

    this.audio.cancel();
    const generation = ++this.generation;
    this.inputBehavior = "idle";
    const recentDialogueIds = [...this.snapshot.recentDialogueIds, selected.id].slice(-6);
    this.publish({
      behavior: selected.behavior,
      currentDialogue: selected,
      isSpeaking: true,
      recentDialogueIds,
    });

    // The greeting says the learner's name first ("Welcome back," + name),
    // then the recorded line. Cancelling stops both.
    if (event.spokenName && event.type === "lesson_started" && this.audio.sayName) {
      await this.audio.sayName(event.spokenName, event.returningLearner ?? false);
      if (generation !== this.generation) return selected;
    }
    await this.audio.play(selected);
    if (generation === this.generation) {
      this.publish({ behavior: "idle", currentDialogue: null, isSpeaking: false });
    }
    return selected;
  }

  /** Microphone and evaluation are lesson facts, not dialogue events. They
   * expose semantic behavior and always stop obsolete teacher speech. */
  setInputBehavior(behavior: "idle" | "listening" | "thinking") {
    if (behavior === this.inputBehavior && !this.snapshot.isSpeaking) return;
    this.inputBehavior = behavior;
    if (behavior === "listening") {
      this.audio.cancel();
      this.generation += 1;
      this.publish({ behavior: "listening", currentDialogue: null, isSpeaking: false });
      return;
    }
    if (!this.snapshot.isSpeaking) this.publish({ behavior, currentDialogue: null });
  }

  cancel(nextBehavior: EduBehaviorState = "idle") {
    this.audio.cancel();
    this.generation += 1;
    this.inputBehavior = nextBehavior === "listening" ? "listening" : "idle";
    this.publish({ behavior: nextBehavior, currentDialogue: null, isSpeaking: false });
  }

  destroy() {
    this.cancel();
    this.listeners.clear();
  }
}
