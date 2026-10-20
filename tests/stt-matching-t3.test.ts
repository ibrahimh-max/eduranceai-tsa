import { describe, expect, it } from "vitest";
import {
  LETTER_SPOKEN_FORMS,
  LETTER_SPOKEN_PATTERNS,
  MAX_ANSWER_WORDS,
  MAX_FORM_REPEATS,
  NEVER_LETTER_ANSWERS,
  T3_TABLE_ADDITIONS,
  isNeverLetterAnswer,
  matchesSpokenForm,
} from "../src/data/speech/spokenForms";
import { getReadingItemById } from "../src/modules/reading";
import { evaluateSpeech } from "../src/modules/reading/speechEvidence";
import { evaluateMathSpeech } from "../src/modules/math/speechEvidence";
import { getMathItems } from "../src/modules/math";
import { STT_CONFIGS } from "../src/modules/voiceTutor/sttConfig";
import { LETTERS, judge } from "../src/modules/voiceTutor/sweep/sweepModel";

const letter = (l: string) => getReadingItemById(`letter-${l.toLowerCase()}`)!;
const number = (n: string) => getReadingItemById(`number-${n}`)!;
const mathNumber = (n: string) => getMathItems().find((i) => i.id === `number-${n}-recognize`)!;
// Strong, clean recording: the matcher decides, not the weak-signal guard.
const STRONG = { noSpeechProb: 0.01, avgLogprob: -0.2, peakRms: 0.2, durationMs: 2000 };
const ON = { acceptRepeats: true };
const kind = (l: string, said: string, options = ON) =>
  evaluateSpeech(letter(l), said, STRONG, options).kind;

describe("T3 the reviewed additions (exact transcripts from the Round 2 sweep)", () => {
  it.each([
    ["P", "PE"],
    ["P", "Pe."],
    ["V", "VE"],
    ["V", "Ve!"],
    ["Z", "Zaaaaad"],
    ["Z", "Zad."],
    ["Z", "Zaad"],
    ["Z", "Zed"],
    ["Z", "Zeed"],
    ["Q", "Q! Q!"],
    ["T", "T. T."],
    ["T", "T, T, T."],
    ["B", "Bee bee"],
    ["W", "Double U, double U"],
  ])("%s: %j is accepted", (l, said) => {
    expect(kind(l, said)).toBe("success");
  });

  it("the list is one table, and the new forms belong to one letter only", () => {
    expect(T3_TABLE_ADDITIONS.map((a) => a.letter)).toEqual(["P", "V", "Z", "any", "any", "any"]);
    expect(LETTER_SPOKEN_FORMS.P).toContain("pe");
    expect(LETTER_SPOKEN_FORMS.V).toContain("ve");
    for (const form of ["pe", "ve"]) {
      const owners = LETTERS.filter((l) => LETTER_SPOKEN_FORMS[l].includes(form));
      expect(owners, form).toHaveLength(1);
    }
    expect(Object.keys(LETTER_SPOKEN_PATTERNS)).toEqual(["Z"]);
    expect(MAX_FORM_REPEATS).toBe(3);
    expect(MAX_ANSWER_WORDS).toBe(3);
  });

  it("production keeps the S4 rule until a configuration opts in; the sweep scores repeats by default", async () => {
    for (const c of STT_CONFIGS) expect(c.acceptRepeats, c.name).toBeUndefined();
    const { runSweepPrompt } = await import("../src/modules/voiceTutor/sweep/sweepRunner");
    const pcm = new Float32Array(32000);
    for (let i = 0; i < 6400; i++) pcm[9600 + i] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / 16000);
    const run = (acceptRepeats?: boolean) =>
      runSweepPrompt("letters", 16, [STT_CONFIGS[0]], {
        record: async () => ({ pcm, sampleRate: 16000 }),
        transcribe: async () => ({ transcript: "Q! Q!", errorCategory: null }),
        acceptRepeats,
      });
    expect((await run(true))[0]).toMatchObject({ expected: "Q", verdict: "accepted", acceptRepeats: true });
    expect((await run(undefined))[0]).toMatchObject({ verdict: "not_heard", acceptRepeats: false });
  });

  it("the sweep's judge uses the switch", () => {
    const t = { transcript: "Q! Q!", errorCategory: null };
    expect(judge("Q", t, STRONG, { acceptRepeats: true }).verdict).toBe("accepted");
    expect(judge("Q", t, STRONG, {}).verdict).toBe("not_heard");
  });
});

describe("T3 negative: what the additions must NOT accept", () => {
  it("the zed pattern is Z's alone, and only z + a/e + d", () => {
    for (const said of ["zaaaaad", "zad", "zed", "zeed"]) {
      for (const l of LETTERS.filter((x) => x !== "Z")) {
        expect(matchesSpokenForm("letter", l, said, { repeats: true }), `${said}/${l}`).toBe(false);
      }
    }
    for (const said of ["zebra", "zoo", "zap", "zd", "zid", "zod", "zeds", "zade", "said", "sad", "dead", "zed zebra"]) {
      expect(matchesSpokenForm("letter", "Z", said, { repeats: true }), said).toBe(false);
    }
  });

  it("pe and ve are not other letters' answers", () => {
    for (const l of LETTERS.filter((x) => x !== "P")) expect(kind(l, "PE")).not.toBe("success");
    for (const l of LETTERS.filter((x) => x !== "V")) expect(kind(l, "VE")).not.toBe("success");
  });

  it("the real mishearings from the sweep are still not accepted", () => {
    const misheard: [string, string][] = [
      ["A", "and"],
      ["E", "and"],
      ["F", "S"],
      ["H", "Hedge!"],
      ["H", "Hey"],
      ["K", "Okay"],
      ["L", "A"],
      ["R", "Ah"],
      ["Y", "Bye"],
    ];
    for (const [l, said] of misheard) expect(kind(l, said), `${said} for ${l}`).not.toBe("success");
  });

  it('"okay", "hey", "hedge", "the", "eight", "yes", "bye", "thank you" are never any letter', () => {
    const variants = (w: string) => [w, `${w}.`, `${w}!`, w.toUpperCase(), `${w} ${w}`, `${w}, ${w}, ${w}`];
    for (const never of ["okay", "hey", "hedge", "the", "eight", "yes", "bye", "thank you", "ok", "OK", "O.K."]) {
      for (const said of variants(never)) {
        expect(isNeverLetterAnswer(said), said).toBe(true);
        for (const l of LETTERS) {
          expect(matchesSpokenForm("letter", l, said, { repeats: true }), `${said}/${l}`).toBe(false);
          expect(kind(l, said), `${said}/${l}`).not.toBe("success");
        }
      }
    }
    expect(NEVER_LETTER_ANSWERS).toEqual(
      expect.arrayContaining(["okay", "hey", "hedge", "the", "eight", "yes", "bye", "thank you"]),
    );
  });

  it('"eight" is still the number 8 (the never-list is for letters only)', () => {
    expect(evaluateSpeech(number("8"), "eight", STRONG, ON).kind).toBe("success");
    expect(evaluateMathSpeech(mathNumber("8"), "Eight.", STRONG, ON).kind).toBe("success");
  });

  it("a repeat is the SAME form 2-3 times: mixed forms, 4 times and a repeated filler are not", () => {
    expect(kind("B", "bee B")).not.toBe("success");
    expect(kind("T", "T T T T")).toBe("not_heard"); // four words
    // "you" for U is a filler exception: "you you" is still never U.
    expect(kind("U", "you you")).not.toBe("success");
    expect(matchesSpokenForm("letter", "U", "you you you", { repeats: true })).toBe(false);
    // Different letters are not a repeat.
    expect(kind("A", "A B")).not.toBe("success");
  });

  it("with the switch off, the S4 rule still holds", () => {
    expect(kind("A", "A. A.", {})).toBe("not_heard");
    expect(kind("Q", "Q! Q!", {})).toBe("not_heard");
    expect(matchesSpokenForm("letter", "E", "e e")).toBe(false);
    // ...and on, "e e" is E said twice.
    expect(matchesSpokenForm("letter", "E", "e e", { repeats: true })).toBe(true);
  });
});

describe("T3 more than 3 words on a single letter or number is not heard (never wrong)", () => {
  const background = "So then we went to the market and she said no.";
  it("a background conversation on a letter item", () => {
    for (const l of ["A", "K", "Z"]) {
      expect(evaluateSpeech(letter(l), background, STRONG, ON)).toMatchObject({
        kind: "not_heard",
        reason: "too_many_words",
      });
    }
  });
  it("a sentence that contains the answer is not accepted either", () => {
    expect(evaluateSpeech(letter("B"), "I think it is B", STRONG, ON)).toMatchObject({
      kind: "not_heard",
      reason: "too_many_words",
    });
  });
  it("number items, Reading and Math", () => {
    expect(evaluateSpeech(number("7"), background, STRONG, ON).kind).toBe("not_heard");
    expect(evaluateMathSpeech(mathNumber("7"), background, STRONG, ON)).toMatchObject({
      kind: "not_heard",
      reason: "too_many_words",
    });
  });
  it("up to 3 words are still judged: a 3-word wrong answer is wrong", () => {
    expect(kind("A", "big red dog")).toBe("incorrect");
  });
  it("the sweep scores the noise row that transcribed a conversation as not heard, not wrong", () => {
    const t = { transcript: "Yeah, I told him we would come over after lunch.", errorCategory: null };
    expect(judge("H", t, STRONG, ON)).toEqual({ verdict: "not_heard", failureClass: "too_many_words" });
  });
  it("word and sentence items are not affected", () => {
    const sentence = getReadingItemById("sentence-the-cat-sat") ?? null;
    if (sentence) {
      expect(evaluateSpeech(sentence, "the cat sat on the mat", STRONG, ON).kind).not.toBe(
        "not_heard",
      );
    }
    expect(evaluateSpeech(getReadingItemById("word-cat")!, "cat", STRONG, ON).kind).toBe("success");
  });
});
