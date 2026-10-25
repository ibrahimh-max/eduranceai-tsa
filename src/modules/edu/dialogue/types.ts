export const TEACHER_EVENT_TYPES = [
  "lesson_started",
  "activity_started",
  "skill_transition",
  "instruction",
  "first_success",
  "success",
  "streak",
  "first_error",
  "repeated_error",
  "hint",
  "demonstration",
  "recovery",
  "come_back_later",
  "technical_retry",
  "milestone",
  "lesson_completed",
] as const;

export type TeacherEventType = (typeof TEACHER_EVENT_TYPES)[number];

export type EduBehaviorState =
  | "idle"
  | "talking"
  | "pointing"
  | "listening"
  | "thinking"
  | "encouraging"
  | "helping"
  | "celebrating";

export type DialoguePriority = "low" | "medium" | "high" | "highest";

export interface TeacherEvent {
  type: TeacherEventType;
  /** Optional lesson-owned context such as "letter", "sound", or "word". */
  context?: string;
  /** A personalized sentence (it names the learner) to say instead of the
   *  selected line's own text. It is spoken through the speech synthesiser,
   *  because no prerecorded clip can contain an arbitrary name; the selected
   *  line still supplies the behavior and priority. Ignored unless it is
   *  clean, speakable text. */
  spokenText?: string;
}

export interface DialogueLine {
  id: `edu.${TeacherEventType}.${string}`;
  event: TeacherEventType;
  text: string;
  filename: string;
  clipExists: boolean;
  priority: DialoguePriority;
  behavior: EduBehaviorState;
  contexts?: readonly string[];
  /** False lets a context-preferred line remain eligible for other lessons. */
  contextOnly?: boolean;
}

export interface DialogueSelectionState {
  recentIds: readonly string[];
  eventCounts: Readonly<Partial<Record<TeacherEventType, number>>>;
}

export interface TeacherDialogueSnapshot {
  behavior: EduBehaviorState;
  currentDialogue: DialogueLine | null;
  isSpeaking: boolean;
  recentDialogueIds: readonly string[];
}

export interface TeacherAudioPort {
  play(line: DialogueLine): Promise<void>;
  cancel(): void;
}
