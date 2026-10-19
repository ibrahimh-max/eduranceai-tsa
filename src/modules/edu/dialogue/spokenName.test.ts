import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ speak: vi.fn(), playClip: vi.fn(), cancel: vi.fn() }));
vi.mock("@/modules/voiceTutor/speak", () => ({ speak: mocks.speak, cancelSpeech: vi.fn() }));
vi.mock("@/modules/audio/player", () => ({
  playClip: mocks.playClip,
  cancelClipPlayback: mocks.cancel,
}));

import { speakablePersonalText, TeacherDialogueController } from "./teacherController";
import { browserTeacherAudio } from "./useTeacherDialogue";
import type { DialogueLine, TeacherAudioPort } from "./types";

beforeEach(() => {
  mocks.speak.mockReset().mockResolvedValue(undefined);
  mocks.playClip.mockReset().mockResolvedValue(undefined);
});

function recorder() {
  const played: DialogueLine[] = [];
  const audio: TeacherAudioPort = {
    play: vi.fn(async (line) => void played.push(line)),
    cancel: vi.fn(),
  };
  return { audio, played };
}

describe("a personalized sentence is shown; Edu speaks only its recorded voice (S6)", () => {
  it("replaces the words of the selected line but keeps its identity and behavior", async () => {
    const { audio, played } = recorder();
    const controller = new TeacherDialogueController(audio);
    const generic = await new TeacherDialogueController(recorder().audio).handle({
      type: "lesson_started",
      context: "letter",
    });
    await controller.handle({
      type: "lesson_started",
      context: "letter",
      spokenText: "Welcome back, Ayaan.",
    });
    expect(played).toHaveLength(1);
    expect(played[0].text).toBe("Welcome back, Ayaan.");
    // S6: the generic line's recorded clip is kept (Edu's own voice).
    expect(played[0].clipExists).toBe(generic!.clipExists);
    expect(played[0].id).toBe(generic!.id);
    expect(played[0].behavior).toBe(generic!.behavior);
    expect(played[0].priority).toBe(generic!.priority);
  });

  it("never reaches the speech synthesiser: the generic recorded clip plays, the name is on screen", async () => {
    const controller = new TeacherDialogueController(browserTeacherAudio);
    const line = await controller.handle({
      type: "lesson_started",
      context: "letter",
      spokenText: "Hi Ayaan! I'm Edu. Let's learn together.",
    });
    expect(mocks.speak).not.toHaveBeenCalled();
    expect(line?.text).toBe("Hi Ayaan! I'm Edu. Let's learn together.");
    expect(mocks.playClip).toHaveBeenCalledWith(line!.id, { speechFallback: false });
  });

  it("is visible to the bubble and screen readers through the snapshot", async () => {
    const controller = new TeacherDialogueController({
      play: () => new Promise<void>(() => undefined), // stay mid-speech
      cancel: vi.fn(),
    });
    void controller.handle({
      type: "lesson_started",
      context: "letter",
      spokenText: "Welcome back, Ayaan.",
    });
    expect(controller.getSnapshot().currentDialogue?.text).toBe("Welcome back, Ayaan.");
  });

  it("falls back to the recorded clip when there is no personal text", async () => {
    const controller = new TeacherDialogueController(browserTeacherAudio);
    const line = await controller.handle({ type: "lesson_started", context: "letter" });
    expect(line?.text).not.toMatch(/Ayaan/);
    if (line?.clipExists) {
      expect(mocks.playClip).toHaveBeenCalledWith(line.id, { speechFallback: false });
    }
    expect(mocks.speak).not.toHaveBeenCalled();
  });

  it.each([
    undefined,
    null,
    "",
    "   ",
    "Hi undefined!",
    "Welcome back, null.",
    "Hi {name}!",
    "Hi ${name}",
    "Hi [object Object]",
    "Hi 5f3a1c92-7b4e-4c31-9a8d-2e6b4f0a1d77",
    "x".repeat(200),
  ])("ignores unusable personal text %j and speaks the recorded line instead", async (bad) => {
    expect(speakablePersonalText(bad)).toBeNull();
    const { audio, played } = recorder();
    await new TeacherDialogueController(audio).handle({
      type: "lesson_started",
      context: "letter",
      spokenText: bad as string,
    });
    expect(played[0].text).not.toBe(bad);
    expect(played[0].text.length).toBeGreaterThan(0);
  });

  it("does not reject ordinary words that merely contain 'nan' or 'null'", () => {
    expect(speakablePersonalText("Welcome back, Nanami.")).toBe("Welcome back, Nanami.");
    expect(speakablePersonalText("Nice work, Annulla.")).toBe("Nice work, Annulla.");
  });
});
