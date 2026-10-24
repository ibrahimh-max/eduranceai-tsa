import { describe, expect, it } from "vitest";
import { evaluateSpeech } from "../src/modules/reading/speechEvidence";
import { getReadingItemById } from "../src/modules/reading";
import { LETTER_SPOKEN_FORMS, matchesSpokenForm } from "../src/data/speech/spokenForms";
import { sttConfigByName } from "../src/modules/voiceTutor/sttConfig";

const LETTERS = Object.keys(LETTER_SPOKEN_FORMS);
const item = (l: string) => getReadingItemById(`letter-${l.toLowerCase()}`)!;
// A strong, clean recording: nothing here relies on the not-heard rules.
const STRONG = {
  noSpeechProb: 0.01,
  avgLogprob: -0.2,
  peakRms: 0.12,
  durationMs: 1600,
  voicedMs: 500,
};

describe('S4 "ey" for A', () => {
  it("is accepted for A, and only A", () => {
    expect(evaluateSpeech(item("A"), "Ey.", STRONG).kind).toBe("success");
    for (const l of LETTERS.filter((x) => x !== "A")) {
      expect(matchesSpokenForm("letter", l, "ey"), l).toBe(false);
    }
  });
});

describe("S4 never accepted, for any letter", () => {
  it.each(["the", "eight", "okay", "yes", "thank you"])('"%s" is never a letter', (said) => {
    for (const l of LETTERS) {
      const verdict = evaluateSpeech(item(l), said, STRONG);
      expect(verdict.kind, `${said} for ${l}`).not.toBe("success");
    }
  });
});

describe("S4 a phrase that merely contains the expected letter is never accepted", () => {
  const phrases: Array<[string, string]> = [
    ["B", "B is for ball"],
    ["B", "it's B"],
    ["B", "say B"],
    ["A", "A apple"],
    ["A", "A B"],
    ["B", "A B"],
    ["C", "I see"],
    ["D", "the letter D"],
    ["K", "okay K"],
    ["U", "thank you"],
    ["T", "a cup of tea"],
    ["O", "oh no"],
    ["Y", "why not"],
  ];
  it.each(phrases)("%s <- %j", (letter, said) => {
    expect(evaluateSpeech(item(letter), said, STRONG).kind).not.toBe("success");
    expect(matchesSpokenForm("letter", letter, said)).toBe(false);
  });
});

describe('S4 "you" for U is behind a configuration switch', () => {
  it("on (default): a strong 'you' is U", () => {
    expect(sttConfigByName("safe-default")!.acceptYouForU).toBe(true);
    expect(evaluateSpeech(item("U"), "You.", STRONG, { acceptYouForU: true }).kind).toBe("success");
    expect(evaluateSpeech(item("U"), "You.", STRONG).kind).toBe("success");
  });
  it("off: 'you' for U is 'not heard' (asked again), never accepted and never wrong", () => {
    expect(sttConfigByName("you-for-u-off")!.acceptYouForU).toBe(false);
    for (const said of ["You.", "you you", "YOU!"]) {
      expect(evaluateSpeech(item("U"), said, STRONG, { acceptYouForU: false })).toMatchObject({
        kind: "not_heard",
        reason: "you_for_u_off",
      });
    }
    // The letter itself and its other forms still count.
    expect(evaluateSpeech(item("U"), "U.", STRONG, { acceptYouForU: false }).kind).toBe("success");
    expect(evaluateSpeech(item("U"), "yoo", STRONG, { acceptYouForU: false }).kind).toBe("success");
  });
  it("a weak-signal 'you' is not heard either way", () => {
    expect(evaluateSpeech(item("U"), "you", { noSpeechProb: 0.72, avgLogprob: -1.31 }).kind).toBe(
      "not_heard",
    );
  });
});
