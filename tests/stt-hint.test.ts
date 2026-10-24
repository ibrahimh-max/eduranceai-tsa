import { describe, expect, it } from "vitest";
import { MAX_HINT_CHARS, STT_HINT_TEMPLATES, sttHintFor } from "../src/modules/voiceTutor/sttHint";

describe("M2: Whisper hint per item type", () => {
  it("letters, numbers and short words get a hint naming the expected answer", () => {
    expect(sttHintFor("letter", "A")).toBe("A. B. C. The letter A.");
    expect(sttHintFor("letter", "k")).toBe("A. B. C. The letter K.");
    expect(sttHintFor("number", "7")).toBe("1. 2. 3. The number 7.");
    expect(sttHintFor("math-number", "13")).toBe("1. 2. 3. The number 13.");
    expect(sttHintFor("word", "Cat")).toBe("Cat. Dog. Sun. The word cat.");
  });
  it("sounds, blends and sentences send no hint (it would dictate the answer)", () => {
    expect(STT_HINT_TEMPLATES.sound).toBeNull();
    expect(sttHintFor("sound", "ah")).toBeUndefined();
    expect(sttHintFor("blend", "cat")).toBeUndefined();
    expect(sttHintFor("sentence", "I see a cat")).toBeUndefined();
  });
  it("an empty answer sends no hint; a long one is capped", () => {
    expect(sttHintFor("letter", "  ")).toBeUndefined();
    expect(sttHintFor("word", "x".repeat(500))!.length).toBeLessThanOrEqual(MAX_HINT_CHARS);
  });
  it("each hint depends only on its own item (no shared state between calls)", () => {
    const a1 = sttHintFor("letter", "A");
    const b = sttHintFor("letter", "B");
    const a2 = sttHintFor("letter", "A");
    expect(a1).toBe(a2);
    expect(b).toBe("A. B. C. The letter B.");
    expect(b).not.toContain("letter A");
  });
});
