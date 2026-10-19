import { describe, expect, it } from "vitest";
import {
  FILLER_FORM_EXCEPTIONS,
  LETTER_SPOKEN_FORMS,
  NUMBER_SPOKEN_FORMS,
  matchesSpokenForm,
} from "../src/data/speech/spokenForms";
import { FILLER_PHRASES, fillerIn } from "../src/modules/voiceTutor/heardCheck";
import { matchTranscript } from "../src/modules/reading/matching";
import { matchMathTranscript } from "../src/modules/math/matching";
import { getReadingItemById, getReadingItems } from "../src/modules/reading";
import { getMathItems } from "../src/modules/math";

const LETTERS = Object.keys(LETTER_SPOKEN_FORMS);
const NUMBERS = Object.keys(NUMBER_SPOKEN_FORMS);
const letterEntries = LETTERS.flatMap((l) => LETTER_SPOKEN_FORMS[l].map((f) => [l, f] as const));
const numberEntries = NUMBERS.flatMap((n) => NUMBER_SPOKEN_FORMS[n].map((f) => [n, f] as const));
const mathRecognize = (n: string) => getMathItems().find((i) => i.id === `number-${n}-recognize`)!;

describe("M4 table shape", () => {
  it("covers A-Z and 0-20", () => {
    expect(LETTERS.join("")).toBe("ABCDEFGHIJKLMNOPQRSTUVWXYZ");
    expect(NUMBERS).toEqual(Array.from({ length: 21 }, (_, i) => String(i)));
  });
  it("no form belongs to two letters, and none to two numbers", () => {
    const seen = new Map<string, string>();
    for (const [l, f] of letterEntries) {
      expect(seen.get(f), `"${f}" is in ${seen.get(f)} and ${l}`).toBeUndefined();
      seen.set(f, l);
    }
    seen.clear();
    for (const [n, f] of numberEntries) {
      expect(seen.get(f), `"${f}" is in ${seen.get(f)} and ${n}`).toBeUndefined();
      seen.set(f, n);
    }
  });
  it("no filler word is a form, except the documented 'you' for U", () => {
    for (const [key, form] of [...letterEntries, ...numberEntries]) {
      if (fillerIn(form)) expect(FILLER_FORM_EXCEPTIONS[form], `${key}: "${form}"`).toBe(key);
    }
    expect(FILLER_FORM_EXCEPTIONS).toEqual({ you: "U" });
  });
});

describe("M4 every letter form matches its own letter, and only it", () => {
  it.each(letterEntries)("%s <- %j", (letter, form) => {
    expect(matchesSpokenForm("letter", letter, form)).toBe(true);
    expect(matchTranscript(getReadingItemById(`letter-${letter.toLowerCase()}`)!, form)).toBe(
      "match",
    );
    expect(matchTranscript(getReadingItemById(`lowercase-${letter.toLowerCase()}`)!, form)).toBe(
      "match",
    );
    for (const other of LETTERS.filter((l) => l !== letter)) {
      expect(matchesSpokenForm("letter", other, form), `"${form}" must not be ${other}`).toBe(
        false,
      );
      expect(matchTranscript(getReadingItemById(`letter-${other.toLowerCase()}`)!, form)).toBe(
        "no_match",
      );
    }
  });
  it("case and punctuation do not matter", () => {
    expect(matchesSpokenForm("letter", "B", "Bee.")).toBe(true);
    expect(matchesSpokenForm("letter", "W", "Double-U!")).toBe(true);
    expect(matchesSpokenForm("letter", "a", "A")).toBe(true);
  });
});

describe("M4 every number form matches its own number, and only it", () => {
  it.each(numberEntries)("%s <- %j", (n, form) => {
    expect(matchesSpokenForm("number", n, form)).toBe(true);
    expect(matchMathTranscript(mathRecognize(n), form)).toBe("match");
    if (Number(n) <= 9)
      expect(matchTranscript(getReadingItemById(`number-${n}`)!, form)).toBe("match");
    for (const other of NUMBERS.filter((x) => x !== n)) {
      expect(matchesSpokenForm("number", other, form), `"${form}" must not be ${other}`).toBe(
        false,
      );
      expect(matchMathTranscript(mathRecognize(other), form)).toBe("no_match");
    }
  });
});

describe("M4 negative cases", () => {
  it("real wrong answers stay wrong", () => {
    const wrong: Array<[string, string]> = [
      ["B", "see"],
      ["C", "bee"],
      ["D", "tea"],
      ["T", "dee"],
      ["P", "bee"],
      ["E", "a"],
      ["A", "eight"],
      ["I", "a"],
      ["M", "n"],
      ["N", "em"],
    ];
    for (const [letter, said] of wrong) {
      expect(matchesSpokenForm("letter", letter, said), `${said} for ${letter}`).toBe(false);
      expect(matchTranscript(getReadingItemById(`letter-${letter.toLowerCase()}`)!, said)).toBe(
        "no_match",
      );
    }
    for (const [n, said] of [
      ["6", "sixty"],
      ["17", "seventy"],
      ["13", "thirty"],
      ["7", "seventeen"],
      ["11", "seven"],
      ["16", "fifteen"],
      ["15", "sixteen"],
    ] as const) {
      expect(matchMathTranscript(mathRecognize(n), said), `${said} for ${n}`).toBe("no_match");
    }
  });

  it("a filler never matches because it happens to contain the letter", () => {
    const traps: Array<[string, string]> = [
      ["K", "okay"],
      ["K", "OK"],
      ["B", "bye"],
      ["B", "bye bye"],
      ["S", "yes"],
      ["M", "hmm"],
      ["M", "um"],
      ["M", "mhm"],
      ["U", "thank you"],
      ["U", "Thank you."],
      ["A", "yay"],
      ["O", "hello"],
      ["L", "hello"],
      ["Y", "yeah"],
      ["H", "uh"],
    ];
    for (const [letter, said] of traps) {
      expect(matchesSpokenForm("letter", letter, said), `${said} for ${letter}`).toBe(false);
      expect(matchTranscript(getReadingItemById(`letter-${letter.toLowerCase()}`)!, said)).toBe(
        "no_match",
      );
    }
  });

  it("no filler phrase matches any letter (except 'you' for U), number or word", () => {
    const words = getReadingItems().filter((i) => i.type === "word");
    for (const filler of FILLER_PHRASES) {
      for (const letter of LETTERS) {
        const expected = filler === "you" && letter === "U";
        expect(matchesSpokenForm("letter", letter, filler), `${filler} / ${letter}`).toBe(expected);
      }
      for (const n of NUMBERS) {
        expect(matchMathTranscript(mathRecognize(n), filler), `${filler} / ${n}`).toBe("no_match");
      }
      for (const word of words) {
        expect(matchTranscript(word, filler), `${filler} / ${word.label}`).toBe("no_match");
      }
    }
  });

  it("an answer with filler around it still counts; two different answers do not", () => {
    expect(matchesSpokenForm("letter", "A", "A. Thank you.")).toBe(true);
    expect(matchesSpokenForm("letter", "B", "Okay, B.")).toBe(true);
    expect(matchesSpokenForm("letter", "B", "Bee, okay")).toBe(true);
    expect(matchesSpokenForm("letter", "A", "A. A.")).toBe(true);
    expect(matchesSpokenForm("number", "7", "Seven. Thank you.")).toBe(true);
    expect(matchesSpokenForm("letter", "A", "A B")).toBe(false);
    expect(matchesSpokenForm("letter", "B", "A B")).toBe(false);
    expect(matchesSpokenForm("letter", "U", "you you")).toBe(true);
    expect(matchesSpokenForm("letter", "U", "thank you thank you")).toBe(false);
  });

  it("words keep their own fuzzy tolerance (unchanged)", () => {
    const cat = getReadingItemById("word-cat")!;
    expect(matchTranscript(cat, "bat")).toBe("close");
    expect(matchTranscript(cat, "cat")).toBe("match");
  });
});
