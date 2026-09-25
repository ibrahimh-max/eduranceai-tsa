import { dialogueLinesFor } from "./dialogueBank";
import type { DialogueLine, DialogueSelectionState, TeacherEvent } from "./types";

/** Deterministic rotation with a short global memory. Context-specific lines
 * win, and the latest three lines are avoided whenever the bank permits it. */
export function selectDialogue(
  event: TeacherEvent,
  state: DialogueSelectionState,
): DialogueLine | null {
  const all = dialogueLinesFor(event.type);
  const contextual = event.context
    ? all.filter((entry) => entry.contexts?.includes(event.context!))
    : [];
  const candidates =
    contextual.length > 0
      ? contextual
      : all.filter((entry) => !entry.contexts || entry.contextOnly === false);
  if (candidates.length === 0) return null;

  const recent = new Set(state.recentIds.slice(-3));
  const available = candidates.filter((entry) => !recent.has(entry.id));
  const pool = available.length > 0 ? available : candidates;
  const occurrence = state.eventCounts[event.type] ?? 0;
  return pool[occurrence % pool.length] ?? null;
}
