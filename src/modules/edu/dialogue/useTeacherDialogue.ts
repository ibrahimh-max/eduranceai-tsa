import { useEffect, useRef, useSyncExternalStore } from "react";
import { cancelClipPlayback, playClip } from "@/modules/audio/player";
import { TeacherDialogueController } from "./teacherController";
import type { DialogueLine } from "./types";

/** The browser playback adapter. Edu only ever speaks in its recorded voice:
 *  a line with a recorded clip plays that clip (and stays silent if the file
 *  fails), a line without one is not spoken at all (its words are still on
 *  screen). The browser's speech synthesiser is never used for Edu, so Edu
 *  never switches voice. Exported so the final hop is testable. */
export const browserTeacherAudio = {
  play: (entry: DialogueLine): Promise<void> =>
    entry.clipExists ? playClip(entry.id, { speechFallback: false }) : Promise.resolve(),
  cancel: cancelClipPlayback,
};

export function useTeacherDialogue() {
  const controllerRef = useRef<TeacherDialogueController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new TeacherDialogueController(browserTeacherAudio);
  }
  const controller = controllerRef.current;
  const snapshot = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
  useEffect(() => () => controller.destroy(), [controller]);
  return { controller, snapshot };
}
