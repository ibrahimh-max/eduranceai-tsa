import { useEffect, useRef, useSyncExternalStore } from "react";
import { cancelClipPlayback, playClip } from "@/modules/audio/player";
import { speak } from "@/modules/voiceTutor/speak";
import { TeacherDialogueController } from "./teacherController";
import type { DialogueLine } from "./types";

const browserTeacherAudio = {
  play: (entry: DialogueLine) => (entry.clipExists ? playClip(entry.id) : speak(entry.text)),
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
