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
    // The only deliberate exceptions are the letter-name clips for A, J, K and
    // Z (both cases of each), which are respelled — see the tests below.
    const respelled = new Set([
      "letter-a",
      "lowercase-a",
      "letter-j",
      "lowercase-j",
      "letter-k",
      "lowercase-k",
      "letter-z",
      "lowercase-z",
    ]);
    for (const item of items.filter((i) => !respelled.has(i.id))) {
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

describe("letter A is spoken as its name, and nothing else changed", () => {
  const letters = items.filter((i) => i.type === "letter" && i.id.startsWith("letter-"));

  it("says the letter's name via the approved 'Eigh' respelling — not the bare article 'A', not 'ay'", () => {
    expect(getAudioClip("letter-a")?.text).toBe("Eigh");
    expect(getAudioClip("lowercase-a")?.text).toBe("Eigh");
    expect(getAudioClip("letter-a")?.text).not.toBe("A");
    expect(getAudioClip("letter-a")?.text).not.toBe("ay");
  });

  it("keeps the shared file, so lowercase a still plays the same clip", () => {
    expect(getAudioClip("letter-a")?.file).toBe("letter-a.mp3");
    expect(getAudioClip("lowercase-a")?.file).toBe("letter-a.mp3");
    expect(existsSync(join(AUDIO_DIR, "letter-a.mp3"))).toBe(true);
  });

  it("leaves every other letter exactly as it was: bare label, own file", () => {
    const others = letters.filter(
      (i) => !["letter-a", "letter-j", "letter-k", "letter-z"].includes(i.id),
    );
    expect(others).toHaveLength(22);
    for (const item of others) {
      const clip = getAudioClip(item.id);
      expect(clip?.text, item.id).toBe(item.label);
      expect(clip?.file, item.id).toBe(`${item.id}.mp3`);
    }
  });

  it("leaves the other lowercase letters alone", () => {
    for (const item of items.filter(
      (i) =>
        i.id.startsWith("lowercase-") &&
        !["lowercase-a", "lowercase-j", "lowercase-k", "lowercase-z"].includes(i.id),
    )) {
      expect(getAudioClip(item.id)?.text, item.id).toBe(item.spokenText ?? item.label);
    }
  });

  it("keeps A's phonics sound a separate clip that is not affected", () => {
    expect(getAudioClip("sound-a")?.text).toBe("ah");
    expect(getAudioClip("sound-a")?.file).toBe("sound-a.mp3");
    expect(getAudioClip("sound-a")?.file).not.toBe(getAudioClip("letter-a")?.file);
  });

  it("does not touch what scoring and matching read: A's item data is unchanged", () => {
    const a = items.find((i) => i.id === "letter-a")!;
    expect(a.label).toBe("A");
    expect(a.spokenText).toBeUndefined();
    // Still an exact list: the audio respelling ("Eigh") never changed scoring.
    // "ey" was added deliberately by S4 in data/speech/spokenForms.ts.
    expect(a.acceptedTranscripts).toEqual(["a", "ay", "eh", "ey"]);
    expect(items.find((i) => i.id === "lowercase-a")!.label).toBe("a");
  });
});

describe("J and K are spoken as 'jay' and 'kay'", () => {
  it("Z is respelled to its name too, both cases sharing one clip", () => {
    expect(getAudioClip("letter-z")?.text).toBe("Zed");
    expect(getAudioClip("lowercase-z")?.text).toBe("Zed");
    expect(getAudioClip("lowercase-z")?.file).toBe(getAudioClip("letter-z")?.file);
    expect(existsSync(join(AUDIO_DIR, "letter-z.mp3"))).toBe(true);
  });

  it("respells both cases and keeps the shared files", () => {
    for (const [id, text, file] of [
      ["letter-j", "Jay", "letter-j.mp3"],
      ["lowercase-j", "Jay", "letter-j.mp3"],
      ["letter-k", "Kay", "letter-k.mp3"],
      ["lowercase-k", "Kay", "letter-k.mp3"],
    ] as const) {
      expect(getAudioClip(id)?.text, id).toBe(text);
      expect(getAudioClip(id)?.file, id).toBe(file);
      expect(existsSync(join(AUDIO_DIR, file))).toBe(true);
    }
  });

  it("leaves the J and K phonics sounds alone", () => {
    expect(getAudioClip("sound-j")?.text).toBe("juh");
    expect(getAudioClip("sound-j")?.file).toBe("sound-j.mp3");
    expect(getAudioClip("sound-k")?.text).toBe("kuh");
  });
});
