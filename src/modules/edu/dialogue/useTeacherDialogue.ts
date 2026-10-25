import { useEffect, useRef, useSyncExternalStore } from "react";
import { cancelClipPlayback, playClip } from "@/modules/audio/player";
import { playAudioFile } from "@/modules/audio/playFile";
import { getAudioClip } from "@/data/audio/manifest";
import { speakPreferringVoice } from "@/modules/voiceTutor/speak";
import { fetchNameClip } from "@/lib/nameClip.functions";
import { NAME_PREFIX_CLIP, browserNameClipCache, sayLearnerName } from "./nameVoice";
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
  /** The learner's name is the one thing a recorded clip cannot hold: a clip
   *  made for it (server), else the browser voice, else text only. */
  sayName: async (name: string, returning: boolean): Promise<void> => {
    await sayLearnerName(name, returning, {
      fetchClip: (n) => fetchNameClip({ data: { name: n } }),
      playSrc: (src) => playAudioFile(src, { channel: "voice" }),
      playPrefix: async (isReturning) => {
        const id = isReturning ? NAME_PREFIX_CLIP.returning : NAME_PREFIX_CLIP.new;
        const clip = getAudioClip(id);
        if (!clip || clip.available === false) return false;
        return playAudioFile(`/audio/${clip.file}`, { channel: "voice" });
      },
      speak: (text) => speakPreferringVoice(text, "en-IN"),
      cache: browserNameClipCache,
    });
  },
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
