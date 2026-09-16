import { describe, expect, it } from "vitest";
import { matchMathTranscript } from "./matching";
import { getMathItems } from "./index";

const recognizeSix = getMathItems().find((item) => item.id === "number-6-recognize")!;
const recognizeSeventeen = getMathItems().find((item) => item.id === "number-17-recognize")!;

describe("matchMathTranscript", () => {
  it("matches the numeral form", () => {
    expect(matchMathTranscript(recognizeSix, "6")).toBe("match");
  });

  it("matches the word form", () => {
    expect(matchMathTranscript(recognizeSix, "six")).toBe("match");
  });

  it("is case- and punctuation-insensitive", () => {
    expect(matchMathTranscript(recognizeSix, "Six!")).toBe("match");
  });

  it("does not match a different number's word form", () => {
    expect(matchMathTranscript(recognizeSix, "nine")).toBe("no_match");
  });

  it("does not confuse seven's transcript with seventeen's, or vice versa", () => {
    expect(matchMathTranscript(recognizeSeventeen, "seven")).toBe("no_match");
  });

  it("treats a null or empty transcript as no_match, never throwing", () => {
    expect(matchMathTranscript(recognizeSix, null)).toBe("no_match");
    expect(matchMathTranscript(recognizeSix, "")).toBe("no_match");
  });
});
