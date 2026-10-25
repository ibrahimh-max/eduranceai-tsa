import rawDialogueData from "../../../data/edu/dialogue.json" with { type: "json" };
import {
  TEACHER_EVENT_TYPES,
  type DialogueLine,
  type DialoguePriority,
  type EduBehaviorState,
  type TeacherEventType,
} from "./types.ts";

export interface DialogueContentEntry {
  id: string;
  text: string;
  audio: string;
  contexts?: readonly string[];
  contextOnly?: boolean;
  available?: boolean;
}

export type DialogueContentByEvent = Record<TeacherEventType, readonly DialogueContentEntry[]>;

const EVENT_SET = new Set<string>(TEACHER_EVENT_TYPES);
const AUDIO_FILENAME = /^[a-z0-9][a-z0-9-]*\.mp3$/;

function invalid(message: string): never {
  throw new Error(`Invalid Edu dialogue data: ${message}`);
}

/** Validates the JSON boundary before content reaches selection or playback.
 * Keeping this local avoids coupling static lesson content to a schema package. */
export function validateDialogueData(value: unknown): DialogueContentByEvent {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    invalid("the root must be an object grouped by teacher event");
  }

  const source = value as Record<string, unknown>;
  for (const key of Object.keys(source)) {
    if (!EVENT_SET.has(key)) invalid(`unknown event category \"${key}\"`);
  }

  const ids = new Set<string>();
  const audioFiles = new Set<string>();
  const validated: Partial<DialogueContentByEvent> = {};

  for (const event of TEACHER_EVENT_TYPES) {
    const entries = source[event];
    if (!Array.isArray(entries) || entries.length === 0) {
      invalid(`event \"${event}\" must contain at least one dialogue entry`);
    }

    validated[event] = entries.map((candidate, index) => {
      if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
        invalid(`${event}[${index}] must be an object`);
      }
      const entry = candidate as Record<string, unknown>;
      const id = typeof entry.id === "string" ? entry.id : "";
      const text = typeof entry.text === "string" ? entry.text : "";
      const audio = typeof entry.audio === "string" ? entry.audio : "";
      const contexts = entry.contexts;
      const contextOnly = entry.contextOnly;
      const available = entry.available;

      if (!id.trim()) invalid(`${event}[${index}] has an empty id`);
      if (!id.startsWith(`edu.${event}.`)) {
        invalid(`${event}[${index}] id \"${id}\" does not match its event`);
      }
      if (ids.has(id)) invalid(`duplicate dialogue id \"${id}\"`);
      if (!text.trim()) invalid(`${id} has empty spoken text`);
      if (!audio.trim()) invalid(`${id} has an empty audio filename`);
      if (!AUDIO_FILENAME.test(audio)) invalid(`${id} has invalid audio filename \"${audio}\"`);
      if (audioFiles.has(audio)) invalid(`duplicate audio filename \"${audio}\"`);
      if (contexts !== undefined) {
        if (
          !Array.isArray(contexts) ||
          contexts.length === 0 ||
          contexts.some((context) => typeof context !== "string" || !context.trim())
        ) {
          invalid(`${id} has invalid contexts`);
        }
        if (new Set(contexts).size !== contexts.length) {
          invalid(`${id} has duplicate contexts`);
        }
      }
      if (available !== undefined && typeof available !== "boolean") {
        invalid(`${id} has a non-boolean available flag`);
      }
      if (contextOnly !== undefined && typeof contextOnly !== "boolean") {
        invalid(`${id} has a non-boolean contextOnly flag`);
      }
      if (contextOnly !== undefined && contexts === undefined) {
        invalid(`${id} has contextOnly without contexts`);
      }

      ids.add(id);
      audioFiles.add(audio);
      return {
        id,
        text,
        audio,
        ...(contexts === undefined ? {} : { contexts: contexts as string[] }),
        ...(contextOnly === undefined ? {} : { contextOnly }),
        ...(available === undefined ? {} : { available }),
      };
    });
  }

  return validated as DialogueContentByEvent;
}

export const DIALOGUE_CONTENT = validateDialogueData(rawDialogueData);

interface DialoguePolicy {
  priority: DialoguePriority;
  behavior: EduBehaviorState;
}

/** Behavioral policy stays in TypeScript; no spoken wording lives here. */
const DIALOGUE_POLICY: Record<TeacherEventType, DialoguePolicy> = {
  lesson_started: { priority: "medium", behavior: "talking" },
  activity_started: { priority: "high", behavior: "talking" },
  skill_transition: { priority: "high", behavior: "pointing" },
  instruction: { priority: "highest", behavior: "pointing" },
  first_success: { priority: "medium", behavior: "encouraging" },
  success: { priority: "low", behavior: "encouraging" },
  streak: { priority: "medium", behavior: "encouraging" },
  first_error: { priority: "high", behavior: "encouraging" },
  repeated_error: { priority: "high", behavior: "helping" },
  hint: { priority: "high", behavior: "helping" },
  demonstration: { priority: "high", behavior: "pointing" },
  recovery: { priority: "high", behavior: "encouraging" },
  // After the third supported try (lessonFlow): warm, and it moves nothing on.
  come_back_later: { priority: "high", behavior: "encouraging" },
  technical_retry: { priority: "highest", behavior: "idle" },
  milestone: { priority: "medium", behavior: "celebrating" },
  lesson_completed: { priority: "high", behavior: "celebrating" },
};

function behaviorFor(event: TeacherEventType, id: string): EduBehaviorState {
  // Preserve the two intentional per-line pose choices from the original bank.
  if (id === "edu.hint.02") return "pointing";
  if (id === "edu.demonstration.03") return "helping";
  return DIALOGUE_POLICY[event].behavior;
}

function contextsFor(event: TeacherEventType, id: string): readonly string[] | undefined {
  if (event !== "skill_transition") return undefined;
  const context = id.slice("edu.skill_transition.".length).split(".")[0];
  return context ? [context] : undefined;
}

export const DIALOGUE_BANK: readonly DialogueLine[] = TEACHER_EVENT_TYPES.flatMap((event) =>
  DIALOGUE_CONTENT[event].map((entry) => ({
    id: entry.id as DialogueLine["id"],
    event,
    text: entry.text,
    filename: entry.audio,
    // Missing reviewed clips use the existing browser-speech fallback until
    // their exact JSON filenames are generated in a separate audio task.
    clipExists: entry.available !== false,
    priority: DIALOGUE_POLICY[event].priority,
    behavior: behaviorFor(event, entry.id),
    contexts: entry.contexts ?? contextsFor(event, entry.id),
    contextOnly: entry.contextOnly,
  })),
);

export function dialogueLinesFor(event: TeacherEventType): readonly DialogueLine[] {
  return DIALOGUE_BANK.filter((entry) => entry.event === event);
}
