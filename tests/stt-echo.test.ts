import { describe, expect, it } from "vitest";
import { detectEcho, echoBlocks } from "../src/modules/voiceTutor/heardCheck";
import { evaluateSpeech } from "../src/modules/reading/speechEvidence";
import { evaluateMathSpeech } from "../src/modules/math/speechEvidence";
import { getReadingItemById } from "../src/modules/reading";
import { getMathItems } from "../src/modules/math";
import { sttHintFor } from "../src/modules/voiceTutor/sttHint";
import { activeSttConfig, sttConfigByName } from "../src/modules/voiceTutor/sttConfig";

const letter = (l: string) => getReadingItemById(`letter-${l.toLowerCase()}`)!;
// The confident numbers preview telemetry showed on these repeats: confidence
// alone cannot catch them.
const CONFIDENT = {
  noSpeechProb: 0,
  avgLogprob: -0.29,
  peakRms: 0.08,
  durationMs: 1500,
  voicedMs: 500,
};

describe("S2 default: no hint is sent", () => {
  it("safe-default sends no prompt; temperature/language stay as the server sets them", () => {
    expect(activeSttConfig(undefined)).toMatchObject({ name: "safe-default", sendHint: false });
    expect(activeSttConfig("no-such-config").name).toBe("safe-default");
    expect(sttConfigByName("hint-on")?.sendHint).toBe(true);
  });
});

describe("S2 echoes are 'not heard', by shape, whatever the confidence", () => {
  it('real preview string: "A. B. C. The letter D." for D (hint on or off)', () => {
    const hint = sttHintFor("letter", "D");
    for (const options of [{ hint }, {}]) {
      expect(
        evaluateSpeech(letter("D"), "A. B. C. The letter D.", CONFIDENT, options),
      ).toMatchObject({
        kind: "not_heard",
        reason: "hint_echo",
      });
    }
    expect(detectEcho("A. B. C. The letter D.")).toBe("prompt_shape");
  });
  it('real preview string: "A." for E while the hint was on', () => {
    const hint = sttHintFor("letter", "E"); // "A. B. C. The letter E."
    expect(detectEcho("A.", hint)).toBe("hint_fragment");
    expect(evaluateSpeech(letter("E"), "A.", CONFIDENT, { hint })).toMatchObject({
      kind: "not_heard",
      reason: "hint_echo",
    });
  });
  it("other shapes: alphabet runs, number runs, 'the number/word X'", () => {
    expect(detectEcho("A B C")).toBe("alphabet_run");
    expect(detectEcho("b, c, d.")).toBe("alphabet_run");
    expect(detectEcho("1. 2. 3.")).toBe("alphabet_run");
    expect(detectEcho("The number 7.")).toBe("prompt_shape");
    expect(detectEcho("the word cat")).toBe("prompt_shape");
    expect(detectEcho("A. B. C.", "A. B. C. The letter Q.")).toBe("alphabet_run");
    expect(detectEcho("B. C. The letter", "A. B. C. The letter Q.")).toBe("prompt_shape");
  });
  it("Math: '1. 2. 3. The number 7.' for 7 is not heard", () => {
    const seven = getMathItems().find((i) => i.id === "number-7-recognize")!;
    expect(evaluateMathSpeech(seven, "1. 2. 3. The number 7.", CONFIDENT).kind).toBe("not_heard");
  });
});

describe("S2 real answers are unaffected", () => {
  it('a clean "A." for A stays correct (no hint, and with the hint on)', () => {
    expect(evaluateSpeech(letter("A"), "A.", CONFIDENT).kind).toBe("success");
    const hint = sttHintFor("letter", "A");
    expect(detectEcho("A.", hint)).toBe("hint_fragment");
    expect(echoBlocks("hint_fragment", true)).toBe(false);
    expect(evaluateSpeech(letter("A"), "A.", CONFIDENT, { hint }).kind).toBe("success");
  });
  it('a real wrong answer stays wrong: "see" for B (no hint, and with the hint on)', () => {
    expect(evaluateSpeech(letter("B"), "see", CONFIDENT)).toMatchObject({ kind: "incorrect" });
    expect(
      evaluateSpeech(letter("B"), "see", CONFIDENT, { hint: sttHintFor("letter", "B") }),
    ).toMatchObject({
      kind: "incorrect",
    });
  });
  it("words and single letters are not echoes without a hint", () => {
    for (const t of ["A.", "bee", "cat", "I see a cat", "A B", "a c e"])
      expect(detectEcho(t)).toBeNull();
  });
});
