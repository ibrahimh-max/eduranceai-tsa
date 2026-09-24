// Guards the manifest against the failure that shipped once already: four of
// the reading registry's seven data files (lowercase, sounds, blends,
// sentences) were never imported here, so 71 items resolved to no clip at
// all. playClip treats an unknown id as "nothing to play" and returns
// without even falling back to speechSynthesis, which is why a sentence
// produced silence and no network request rather than a robotic voice.

import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { AUDIO_MANIFEST, getAudioClip } from "./manifest";
import { getReadingItems } from "@/modules/reading";

const AUDIO_DIR = join(process.cwd(), "public", "audio");
const items = getReadingItems();

describe("audio manifest coverage", () => {
  it("registers a clip for every reading item, whatever stage it belongs to", () => {
    const missing = items.filter((item) => !getAudioClip(item.id)).map((item) => item.id);
    expect(missing).toEqual([]);
  });

  it("covers every stage, including the four that were previously unmapped", () => {
    const stages = new Map<string, number>();
    for (const item of items) {
      if (getAudioClip(item.id)) stages.set(item.type, (stages.get(item.type) ?? 0) + 1);
    }
    expect(stages.get("letter")).toBe(items.filter((i) => i.type === "letter").length);
    expect(stages.get("sound")).toBe(26);
    expect(stages.get("blend")).toBe(15);
    expect(stages.get("sentence")).toBe(4);
  });

  it("speaks each item's own text, so the TTS fallback still says the right thing", () => {
    for (const item of items) {
      expect(getAudioClip(item.id)?.text).toBe(item.spokenText ?? item.label);
    }
  });
});

describe("sentence items", () => {
  const sentences = items.filter((item) => item.type === "sentence");

  it("resolves a clip id and filename for every sentence", () => {
    expect(sentences).toHaveLength(4);
    for (const item of sentences) {
      const clip = getAudioClip(item.id);
      expect(clip).not.toBeNull();
      expect(clip?.file).toBe(`${item.id}.mp3`);
    }
  });

  it("maps the reported failing item to its own clip", () => {
    expect(getAudioClip("sentence-a-pig-is-big")).toEqual({
      id: "sentence-a-pig-is-big",
      text: "A pig is big.",
      file: "sentence-a-pig-is-big.mp3",
      category: "sentence",
    });
  });
});

describe("shared files", () => {
  // Items read aloud identically share one MP3 rather than shipping
  // byte-identical duplicates. The dedupe must never re-point an
  // already-generated file onto a new name.
  it("keeps the shipped letter/word filenames canonical", () => {
    expect(getAudioClip("letter-a")?.file).toBe("letter-a.mp3");
    expect(getAudioClip("word-cat")?.file).toBe("word-cat.mp3");
    expect(getAudioClip("lowercase-a")?.file).toBe("letter-a.mp3");
    expect(getAudioClip("blend-cat")?.file).toBe("word-cat.mp3");
  });

  it("never points an existing clip at a file that isn't generated yet", () => {
    const rePointed = AUDIO_MANIFEST.filter(
      (clip) =>
        existsSync(join(AUDIO_DIR, `${clip.id}.mp3`)) && !existsSync(join(AUDIO_DIR, clip.file)),
    ).map((clip) => `${clip.id} -> ${clip.file}`);
    expect(rePointed).toEqual([]);
  });

  it("every clip whose file is already on disk plays a real file today", () => {
    // Regression guard for the stages that need no generation at all.
    for (const id of ["lowercase-a", "lowercase-z", "blend-cat", "blend-fan"]) {
      expect(existsSync(join(AUDIO_DIR, getAudioClip(id)!.file))).toBe(true);
    }
  });
});
