import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AUDIO_MANIFEST } from "@/data/audio/manifest";
import {
  DIALOGUE_BANK,
  DIALOGUE_CONTENT,
  validateDialogueData,
  type DialogueContentByEvent,
} from "./dialogueBank";
import { selectDialogue } from "./selectDialogue";
import { TEACHER_EVENT_TYPES } from "./types";

type MutableDialogueEntry = {
  id: string;
  text: string;
  audio: string;
  contexts?: string[];
  contextOnly?: boolean;
  available?: boolean;
};

function mutableContent(): Record<string, MutableDialogueEntry[]> {
  return JSON.parse(JSON.stringify(DIALOGUE_CONTENT)) as Record<string, MutableDialogueEntry[]>;
}

describe("Edu teacher dialogue bank", () => {
  it("loads all 60 preserved phrases plus the scoped Writing demonstration", () => {
    expect(DIALOGUE_BANK).toHaveLength(61);
    expect(DIALOGUE_BANK.filter((entry) => entry.clipExists)).toHaveLength(61);
    expect(Object.keys(DIALOGUE_CONTENT)).toEqual([...TEACHER_EVENT_TYPES]);
    expect(DIALOGUE_CONTENT.lesson_started[0]).toMatchObject({
      id: "edu.lesson_started.01",
      audio: "edu-lesson-started-01.mp3",
    });
    expect(DIALOGUE_CONTENT.recovery[1]).toMatchObject({
      id: "edu.recovery.02",
      audio: "edu-recovery-02.mp3",
    });
    expect(DIALOGUE_CONTENT.demonstration.at(-1)).toMatchObject({
      id: "edu.demonstration.writing.01",
      text: "Watch me trace it first.",
      audio: "edu-demonstration-writing-01.mp3",
      contexts: ["writing"],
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
        // G2 (launch fixes): after the third supported try.
        "come_back_later",
        "technical_retry",
        "milestone",
        "lesson_completed",
      ]),
    );
  });

  it("prefers shared Writing- and Math-safe lines without changing Reading selection", () => {
    const state = { recentIds: [], eventCounts: { lesson_started: 1, first_error: 1 } };
    expect(selectDialogue({ type: "lesson_started", context: "writing" }, state)?.id).toBe(
      "edu.lesson_started.01",
    );
    expect(selectDialogue({ type: "first_error", context: "writing" }, state)?.id).toBe(
      "edu.first_error.01",
    );
    expect(selectDialogue({ type: "lesson_started", context: "math" }, state)?.id).toBe(
      "edu.lesson_started.01",
    );
    expect(selectDialogue({ type: "first_error", context: "math" }, state)?.id).toBe(
      "edu.first_error.01",
    );
    expect(selectDialogue({ type: "lesson_started", context: "letter" }, state)?.id).toBe(
      "edu.lesson_started.02",
    );
    expect(
      selectDialogue(
        { type: "demonstration", context: "writing" },
        { recentIds: [], eventCounts: { demonstration: 1 } },
      )?.id,
    ).toBe("edu.demonstration.writing.01");
    expect(
      selectDialogue(
        { type: "demonstration", context: "letter" },
        { recentIds: [], eventCounts: { demonstration: 1 } },
      )?.id,
    ).toBe("edu.demonstration.02");
  });

  it("registers all dialogue in the manifest and resolves every reviewed MP3", () => {
    for (const entry of DIALOGUE_BANK) {
      expect(AUDIO_MANIFEST).toContainEqual({
        id: entry.id,
        text: entry.text,
        file: entry.filename,
        category: "edu_dialogue",
        available: entry.clipExists,
      });
      expect(existsSync(join(process.cwd(), "public", "audio", entry.filename))).toBe(
        entry.clipExists,
      );
    }
    expect(DIALOGUE_BANK.filter((entry) => !entry.clipExists)).toEqual([]);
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

    const invalidContexts = mutableContent();
    invalidContexts.demonstration[0]!.contexts = [];
    expect(() => validateDialogueData(invalidContexts)).toThrow(/invalid contexts/);

    const invalidAvailability = mutableContent();
    (invalidAvailability.demonstration[0] as unknown as Record<string, unknown>).available = "no";
    expect(() => validateDialogueData(invalidAvailability)).toThrow(/non-boolean available flag/);

    const orphanedContextOnly = mutableContent();
    orphanedContextOnly.demonstration[0]!.contextOnly = false;
    expect(() => validateDialogueData(orphanedContextOnly)).toThrow(/contextOnly without contexts/);
  });

  it("accepts the validated content without changing any runtime fields", () => {
    const validated = validateDialogueData(mutableContent()) as DialogueContentByEvent;
    expect(validated).toEqual(DIALOGUE_CONTENT);
  });
});
