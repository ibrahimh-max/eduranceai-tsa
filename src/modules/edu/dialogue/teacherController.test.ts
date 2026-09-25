import { describe, expect, it, vi } from "vitest";
import { ReadingTeacherEventMapper } from "./readingEvents";
import { TeacherDialogueController } from "./teacherController";
import type { DialogueLine, TeacherAudioPort } from "./types";
import { WritingTeacherEventMapper } from "./writingEvents";

function immediateAudio() {
  const played: DialogueLine[] = [];
  const audio: TeacherAudioPort = {
    play: vi.fn(async (entry) => {
      played.push(entry);
    }),
    cancel: vi.fn(),
  };
  return { audio, played };
}

function deferredAudio() {
  const played: DialogueLine[] = [];
  let active = 0;
  let maxActive = 0;
  let settle: (() => void) | null = null;
  const audio: TeacherAudioPort = {
    play: vi.fn(
      (entry) =>
        new Promise<void>((resolve) => {
          played.push(entry);
          active += 1;
          maxActive = Math.max(maxActive, active);
          settle = () => {
            active -= 1;
            settle = null;
            resolve();
          };
        }),
    ),
    cancel: vi.fn(() => settle?.()),
  };
  return { audio, played, getMaxActive: () => maxActive, finish: () => settle?.() };
}

describe("TeacherDialogueController", () => {
  it("can greet only when a lesson event is dispatched (there is no timer-driven speech)", async () => {
    vi.useFakeTimers();
    const { audio, played } = immediateAudio();
    const controller = new TeacherDialogueController(audio);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(played).toHaveLength(0);
    await controller.handle({ type: "lesson_started" });
    expect(played[0]?.event).toBe("lesson_started");
    vi.useRealTimers();
  });

  it("does not repeat a phrase immediately and rotates beyond two variants", async () => {
    const { audio, played } = immediateAudio();
    const controller = new TeacherDialogueController(audio);
    for (let i = 0; i < 4; i += 1) await controller.handle({ type: "first_error" });
    expect(played[0]?.id).not.toBe(played[1]?.id);
    expect(new Set(played.slice(0, 3).map((entry) => entry.id)).size).toBe(3);
    expect(played.map((entry) => entry.id)).toEqual([
      "edu.first_error.02",
      "edu.first_error.01",
      "edu.first_error.03",
      "edu.first_error.02",
    ]);
  });

  it("keeps routine success quiet and voices only every third one", async () => {
    const { audio, played } = immediateAudio();
    const controller = new TeacherDialogueController(audio);
    for (let i = 0; i < 8; i += 1) await controller.handle({ type: "success" });
    expect(played).toHaveLength(2);
    expect(played.every((entry) => entry.event === "success")).toBe(true);
  });

  it("cancels obsolete speech, never overlaps clips, and honors higher priority", async () => {
    const deferred = deferredAudio();
    const controller = new TeacherDialogueController(deferred.audio);
    const greeting = controller.handle({ type: "lesson_started" });
    await Promise.resolve();
    expect(controller.getSnapshot().isSpeaking).toBe(true);
    const retry = controller.handle({ type: "technical_retry" });
    await Promise.resolve();
    expect(deferred.audio.cancel).toHaveBeenCalled();
    expect(deferred.getMaxActive()).toBe(1);
    expect(controller.getSnapshot().currentDialogue?.event).toBe("technical_retry");
    deferred.finish();
    await Promise.all([greeting, retry]);
    expect(controller.getSnapshot().behavior).toBe("idle");
  });

  it("microphone listening cancels speech and suppresses non-technical chatter", async () => {
    const deferred = deferredAudio();
    const controller = new TeacherDialogueController(deferred.audio);
    const greeting = controller.handle({ type: "lesson_started" });
    await Promise.resolve();
    controller.setInputBehavior("listening");
    expect(controller.getSnapshot()).toMatchObject({ behavior: "listening", isSpeaking: false });
    expect(await controller.handle({ type: "first_success" })).toBeNull();
    expect(deferred.played).toHaveLength(1);
    await greeting;
  });

  it("exposes talking, helping, celebrating, listening, thinking, and idle semantics", async () => {
    const deferred = deferredAudio();
    const controller = new TeacherDialogueController(deferred.audio);
    const help = controller.handle({ type: "repeated_error" });
    await Promise.resolve();
    expect(controller.getSnapshot().behavior).toBe("helping");
    deferred.finish();
    await help;
    const milestone = controller.handle({ type: "milestone" });
    await Promise.resolve();
    expect(controller.getSnapshot().behavior).toBe("celebrating");
    deferred.finish();
    await milestone;
    controller.setInputBehavior("listening");
    expect(controller.getSnapshot().behavior).toBe("listening");
    controller.setInputBehavior("thinking");
    expect(controller.getSnapshot().behavior).toBe("thinking");
    controller.setInputBehavior("idle");
    expect(controller.getSnapshot().behavior).toBe("idle");
  });
});

describe("ReadingTeacherEventMapper", () => {
  it("maps first success, streaks, genuine errors, and recovery without changing progression", () => {
    const mapper = new ReadingTeacherEventMapper();
    expect(mapper.success().type).toBe("first_success");
    expect(mapper.success().type).toBe("success");
    expect(mapper.success().type).toBe("streak");
    expect(mapper.genuineError(1).type).toBe("first_error");
    expect(mapper.genuineError(2).type).toBe("repeated_error");
    expect(mapper.success().type).toBe("recovery");
  });

  it("keeps technical failures neutral and does not consume a genuine-error retry", () => {
    const mapper = new ReadingTeacherEventMapper();
    expect(mapper.technicalRetry().type).toBe("technical_retry");
    expect(mapper.technicalRetry().type).toBe("technical_retry");
    expect(mapper.genuineError(1).type).toBe("first_error");
  });
});

describe("WritingTeacherEventMapper", () => {
  it("maps successes, genuine trace errors, help recovery, and demonstrations", () => {
    const mapper = new WritingTeacherEventMapper();
    expect(mapper.demonstration()).toEqual({ type: "demonstration", context: "writing" });
    expect(mapper.success(false)).toEqual({ type: "first_success", context: "writing" });
    expect(mapper.success(false)).toEqual({ type: "success", context: "writing" });
    expect(mapper.success(false)).toEqual({ type: "streak", context: "writing" });
    expect(mapper.genuineError(1)).toEqual({ type: "first_error", context: "writing" });
    expect(mapper.genuineError(2)).toEqual({ type: "repeated_error", context: "writing" });
    expect(mapper.success(true)).toEqual({ type: "recovery", context: "writing" });
  });

  it("keeps invalid measurements neutral and outside genuine-error counting", () => {
    const mapper = new WritingTeacherEventMapper();
    expect(mapper.technicalRetry()).toEqual({ type: "technical_retry", context: "writing" });
    expect(mapper.genuineError(1)).toEqual({ type: "first_error", context: "writing" });
  });
});
