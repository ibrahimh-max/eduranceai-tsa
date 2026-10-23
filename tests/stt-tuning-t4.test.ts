// T4: a bare vowel for a family letter is "close"; only the immediately next
// try on the same item, again that bare vowel, is accepted (leniently).
import { describe, expect, it } from "vitest";
import { getReadingItemById } from "../src/modules/reading";
import { evaluateSpeech } from "../src/modules/reading/speechEvidence";
import {
  LETTER_SAY_AS,
  VOWEL_FAMILIES,
  closeTryText,
  pendingFamily,
  vowelFamilyFor,
} from "../src/modules/reading/letterTries";
import { readSttSettings } from "../src/lib/stt/settings";
import { judge } from "../src/modules/voiceTutor/sweep/sweepModel";
import { buildVoiceAttemptTelemetry, scorerVerdict } from "../src/modules/voiceTutor/voiceTelemetry";

const STRONG = { noSpeechProb: null, avgLogprob: null, peakRms: 0.2, durationMs: 2000 };
const letter = (l: string) => getReadingItemById(`letter-${l.toLowerCase()}`)!;
const ON = { lenientVowelRetry: true };
const ev = (l: string, said: string, o: object = ON) => evaluateSpeech(letter(l), said, STRONG, o);

describe("T4 the two families", () => {
  it("'ee' for B C D G P T V Z; 'ay' for J K; each has its full spoken name", () => {
    expect(VOWEL_FAMILIES.ee.letters).toEqual(["B", "C", "D", "G", "P", "T", "V", "Z"]);
    expect(VOWEL_FAMILIES.ay.letters).toEqual(["J", "K"]);
    for (const l of [...VOWEL_FAMILIES.ee.letters, ...VOWEL_FAMILIES.ay.letters]) expect(LETTER_SAY_AS[l], l).toBeTruthy();
    expect(closeTryText("G")).toBe("Very close! Say the whole letter: gee");
    expect(closeTryText("k")).toBe("Very close! Say the whole letter: kay");
  });
  it("only a bare vowel counts, only for a family letter", () => {
    expect(vowelFamilyFor("G", "Ee.")).toBe("ee");
    expect(vowelFamilyFor("K", "ay")).toBe("ay");
    expect(vowelFamilyFor("G", "ay")).toBeNull(); // wrong family
    expect(vowelFamilyFor("H", "ay")).toBeNull(); // H is in no family
    expect(vowelFamilyFor("G", "ee ee")).toBeNull(); // not bare
    expect(vowelFamilyFor("G", "gee")).toBeNull();
    expect(vowelFamilyFor("O", "ee")).toBeNull();
  });
});

describe("T4 scoring", () => {
  it("first bare vowel: close (never accepted on the first try)", () => {
    for (const [l, said] of [["G", "ee"], ["T", "ee"], ["V", "ee"], ["J", "ay"], ["K", "ay"], ["B", "e"], ["Z", "ee"]]) {
      expect(ev(l, said), `${said} for ${l}`).toMatchObject({ kind: "close" });
    }
  });
  it("the next bare vowel of the same family on the same item: accepted leniently, as a close match", () => {
    expect(evaluateSpeech(letter("G"), "ee", STRONG, { ...ON, previousCloseFamily: "ee" })).toEqual({
      kind: "success",
      match: "close",
      transcript: "ee",
      acceptedLenient: true,
      leniencyReason: "vowel_only_second_try",
      vowelFamily: "ee",
    });
    expect(evaluateSpeech(letter("K"), "Ay.", STRONG, { ...ON, previousCloseFamily: "ay" })).toMatchObject({ kind: "success", acceptedLenient: true });
  });
  it("E with 'ee' and A with 'ay' pass normally (not leniently)", () => {
    expect(ev("E", "ee")).toMatchObject({ kind: "success", match: "match" });
    expect(ev("A", "ay")).toMatchObject({ kind: "success", match: "match" });
    expect("acceptedLenient" in ev("E", "ee")).toBe(false);
  });
  it("negatives: 'ay' for H is wrong; another family's vowel is wrong; a different previous family is not enough", () => {
    expect(ev("H", "ay")).toMatchObject({ kind: "incorrect" });
    expect(ev("G", "ay")).toMatchObject({ kind: "incorrect" });
    expect(evaluateSpeech(letter("G"), "ee", STRONG, { ...ON, previousCloseFamily: "ay" })).toMatchObject({ kind: "close" });
  });
  it("the pending close try belongs to one item only", () => {
    const pending = { itemId: "letter-g", family: "ee" as const };
    expect(pendingFamily(pending, "letter-g")).toBe("ee");
    expect(pendingFamily(pending, "letter-t")).toBeNull();
    expect(pendingFamily(null, "letter-g")).toBeNull();
  });
  it("switched off: a bare 'ee' for G is simply wrong", () => {
    expect(ev("G", "ee", {})).toMatchObject({ kind: "incorrect" });
    expect(evaluateSpeech(letter("G"), "ee", STRONG, { previousCloseFamily: "ee" })).toMatchObject({ kind: "incorrect" });
  });
});

describe("T4 reporting", () => {
  it("scorer verdicts, the sweep and telemetry", () => {
    expect(scorerVerdict(ev("G", "ee"), null)).toEqual({ decision: "close", reason: "vowel_only:ee" });
    expect(scorerVerdict(evaluateSpeech(letter("G"), "ee", STRONG, { ...ON, previousCloseFamily: "ee" }), null)).toEqual({
      decision: "accepted",
      reason: "lenient:vowel_only_second_try",
    });
    expect(judge("G", { transcript: "ee", errorCategory: null }, STRONG, ON)).toEqual({ verdict: "wrong", failureClass: "close_vowel_only:ee" });
    const t = buildVoiceAttemptTelemetry({
      itemId: "letter-g",
      expectedAnswer: "G",
      capture: null,
      transcription: { transcript: "ee", errorCategory: null },
      matched: true,
      leniency: { acceptedLenient: true, leniencyReason: "vowel_only_second_try" },
    });
    expect(t).toMatchObject({ acceptedLenient: true, leniencyReason: "vowel_only_second_try" });
  });
  it("STT_LENIENT_VOWEL_RETRY defaults on; 'false' turns it off", () => {
    expect(readSttSettings({}).lenientVowelRetry).toBe(true);
    expect(readSttSettings({ STT_LENIENT_VOWEL_RETRY: "false" }).lenientVowelRetry).toBe(false);
  });
});
