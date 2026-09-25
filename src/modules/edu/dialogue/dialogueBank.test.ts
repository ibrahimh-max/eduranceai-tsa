import { describe, expect, it } from "vitest";
import { AUDIO_MANIFEST } from "@/data/audio/manifest";
import {
  DIALOGUE_BANK,
  DIALOGUE_CONTENT,
  validateDialogueData,
  type DialogueContentByEvent,
} from "./dialogueBank";
import { TEACHER_EVENT_TYPES } from "./types";

function mutableContent(): Record<string, Array<{ id: string; text: string; audio: string }>> {
  return JSON.parse(JSON.stringify(DIALOGUE_CONTENT)) as Record<
    string,
    Array<{ id: string; text: string; audio: string }>
  >;
}

describe("Edu teacher dialogue bank", () => {
  it("loads and validates all 60 preserved JSON phrases", () => {
    expect(DIALOGUE_BANK).toHaveLength(60);
    expect(Object.keys(DIALOGUE_CONTENT)).toEqual([...TEACHER_EVENT_TYPES]);
    expect(DIALOGUE_CONTENT.lesson_started[0]).toMatchObject({
      id: "edu.lesson_started.01",
      audio: "edu-lesson-started-01.mp3",
    });
    expect(DIALOGUE_CONTENT.recovery[1]).toMatchObject({
      id: "edu.recovery.02",
      audio: "edu-recovery-02.mp3",
    });
  });

  it("has stable unique ids and filenames for every supported event", () => {
    expect(new Set(DIALOGUE_BANK.map((entry) => entry.id)).size).toBe(DIALOGUE_BANK.length);
    expect(new Set(DIALOGUE_BANK.map((entry) => entry.filename)).size).toBe(DIALOGUE_BANK.length);
    expect(new Set(DIALOGUE_BANK.map((entry) => entry.event))).toEqual(
      new Set([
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
        "technical_retry",
        "milestone",
        "lesson_completed",
      ]),
    );
  });

  it("registers every reviewed line as a generated MP3", () => {
    for (const entry of DIALOGUE_BANK) {
      expect(entry.clipExists).toBe(true);
      expect(AUDIO_MANIFEST).toContainEqual({
        id: entry.id,
        text: entry.text,
        file: entry.filename,
        category: "edu_dialogue",
        available: true,
      });
    }
  });

  it("never frames a technical retry as a student mistake", () => {
    const technicalLines = DIALOGUE_BANK.filter((entry) => entry.event === "technical_retry");
    for (const entry of technicalLines) {
      expect(entry.text.toLowerCase()).not.toMatch(/wrong|incorrect|almost|not right|failed/);
    }
  });

  it("fails clearly on duplicate ids or audio filenames", () => {
    const duplicateId = mutableContent();
    duplicateId.success[1]!.id = duplicateId.success[0]!.id;
    expect(() => validateDialogueData(duplicateId)).toThrow(/duplicate dialogue id/);

    const duplicateAudio = mutableContent();
    duplicateAudio.success[1]!.audio = duplicateAudio.success[0]!.audio;
    expect(() => validateDialogueData(duplicateAudio)).toThrow(/duplicate audio filename/);
  });

  it("rejects empty fields, invalid filenames, missing events, and unknown categories", () => {
    const emptyText = mutableContent();
    emptyText.success[0]!.text = " ";
    expect(() => validateDialogueData(emptyText)).toThrow(/empty spoken text/);

    const invalidAudio = mutableContent();
    invalidAudio.success[0]!.audio = "../wrong.wav";
    expect(() => validateDialogueData(invalidAudio)).toThrow(/invalid audio filename/);

    const missingEvent = mutableContent();
    delete missingEvent.lesson_started;
    expect(() => validateDialogueData(missingEvent)).toThrow(/lesson_started.*at least one/);

    const unknownEvent = mutableContent();
    unknownEvent.surprise = [{ id: "edu.surprise.01", text: "Boo", audio: "boo.mp3" }];
    expect(() => validateDialogueData(unknownEvent)).toThrow(/unknown event category/);
  });

  it("accepts the validated content without changing any runtime fields", () => {
    const validated = validateDialogueData(mutableContent()) as DialogueContentByEvent;
    expect(validated).toEqual(DIALOGUE_CONTENT);
  });
});
