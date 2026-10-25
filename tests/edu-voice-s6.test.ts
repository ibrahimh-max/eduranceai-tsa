import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Every recorded clip "fails to load": the harshest case, where the old player
// fell back to the browser voice.
vi.mock("@/modules/audio/playFile", () => ({
  playAudioFile: vi.fn(async () => false),
  cancelAudioChannel: vi.fn(),
}));

import { TeacherDialogueController } from "../src/modules/edu/dialogue/teacherController";
import { browserTeacherAudio } from "../src/modules/edu/dialogue/useTeacherDialogue";
import { TEACHER_EVENT_TYPES } from "../src/modules/edu/dialogue/types";
import { DIALOGUE_BANK } from "../src/modules/edu/dialogue/dialogueBank";
import { playClip } from "../src/modules/audio/player";

const synth = { speak: vi.fn(), cancel: vi.fn(), getVoices: () => [] };
beforeEach(() => {
  synth.speak.mockReset();
  synth.cancel.mockReset();
  (globalThis as any).window = {
    speechSynthesis: synth,
    setTimeout,
    clearTimeout,
  };
  (globalThis as any).SpeechSynthesisUtterance = class {
    constructor(public text: string) {}
    addEventListener() {}
  };
});
afterEach(() => {
  delete (globalThis as any).window;
  delete (globalThis as any).SpeechSynthesisUtterance;
});

describe("S6: no speechSynthesis call can be reached from the Edu dialogue path", () => {
  it("every event type, with and without a child's name, with every clip failing", async () => {
    for (const type of TEACHER_EVENT_TYPES) {
      for (const spokenText of [undefined, "Hi Ayaan! I'm Edu. Let's learn together."]) {
        const controller = new TeacherDialogueController(browserTeacherAudio);
        await controller.handle({ type, context: "letter", spokenText });
        await controller.handle({ type, context: "writing", spokenText });
        await controller.handle({ type, context: "math", spokenText });
      }
    }
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it("a dialogue line with no recorded clip is not spoken at all (still shown)", async () => {
    const clipless = DIALOGUE_BANK.filter((l) => !l.clipExists);
    expect(clipless.length).toBeGreaterThan(0); // e.g. edu.demonstration.writing.01
    for (const line of clipless) await browserTeacherAudio.play(line);
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it("the name is shown on screen while the generic recorded line plays", async () => {
    const controller = new TeacherDialogueController({
      play: () => new Promise<void>(() => undefined),
      cancel: vi.fn(),
    });
    void controller.handle({
      type: "lesson_started",
      context: "letter",
      spokenText: "Hi Ayaan! I'm Edu. Let's learn together.",
    });
    const shown = controller.getSnapshot().currentDialogue!;
    expect(shown.text).toBe("Hi Ayaan! I'm Edu. Let's learn together.");
    expect(shown.clipExists).toBe(true);
    expect(shown.id).toMatch(/^edu\.lesson_started\./);
  });

  it("the Edu dialogue modules do not even import the speech module", () => {
    // G4 (launch fixes): the learner's NAME is the one exception (a recorded
    // clip cannot hold it): useTeacherDialogue's sayName may use the browser
    // voice, through speakPreferringVoice only. Dialogue lines never do.
    const controller = readFileSync("src/modules/edu/dialogue/teacherController.ts", "utf8");
    expect(controller).not.toMatch(/voiceTutor\/speak|speechSynthesis/);
    const adapter = readFileSync("src/modules/edu/dialogue/useTeacherDialogue.ts", "utf8");
    expect(adapter).not.toMatch(/speechSynthesis|speak\(|speakWithFallback/);
    expect(adapter.match(/speakPreferringVoice/g)).toHaveLength(2); // the import and sayName
    const sayName = adapter.slice(adapter.indexOf("sayName:"));
    expect(sayName).toContain("speakPreferringVoice");
    const play = adapter.slice(adapter.indexOf("play:"), adapter.indexOf("sayName:"));
    expect(play).not.toMatch(/speak/i);
  });

  it("item audio (letters, numbers) keeps its fallback; only Edu opts out", async () => {
    await playClip("letter-a", { speechFallback: false });
    expect(synth.speak).not.toHaveBeenCalled();
    // The fake synthesiser never "ends", so do not await the fallback.
    void playClip("letter-a");
    await new Promise((r) => setTimeout(r, 30)); // speak() defers by a tick
    expect(synth.speak).toHaveBeenCalledTimes(1);
  });
});
