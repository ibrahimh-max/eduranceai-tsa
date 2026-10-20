import { describe, expect, it } from "vitest";
import {
  EXAMPLE_WORDS,
  exampleWordFor,
  matchesWordModeAnswer,
} from "../src/modules/voiceTutor/sweep/exampleWords";
import {
  LETTER_SPOKEN_FORMS,
  NEVER_LETTER_ANSWERS,
  matchesSpokenForm,
} from "../src/data/speech/spokenForms";
import { FILLER_PHRASES } from "../src/modules/voiceTutor/heardCheck";
import { LETTERS, judge, summarize } from "../src/modules/voiceTutor/sweep/sweepModel";
import { runSweepPrompt, type RawRecording } from "../src/modules/voiceTutor/sweep/sweepRunner";
import {
  DEFAULT_STT_CONFIG_NAME,
  recordingKey,
  sttConfigByName,
} from "../src/modules/voiceTutor/sttConfig";

const STRONG = { noSpeechProb: 0.01, avgLogprob: -0.2, peakRms: 0.2, durationMs: 2000 };
const WEAK = { noSpeechProb: 0.72, avgLogprob: -1.31, peakRms: 0.01, durationMs: 2000 };
const WORD = { wordMode: true };
const said = (transcript: string) => ({ transcript, errorCategory: null });

const SR = 16000;
const pcm = new Float32Array(SR * 2);
for (let i = 0; i < 6400; i++) pcm[9600 + i] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / SR);
const speech: RawRecording = { pcm, sampleRate: SR };

describe("T4 the word list (one file)", () => {
  it("one word per letter, A-Z, starting with that letter", () => {
    expect(Object.keys(EXAMPLE_WORDS)).toEqual(LETTERS);
    for (const l of LETTERS) expect(exampleWordFor(l)[0].toUpperCase(), l).toBe(l);
    expect(LETTERS.map(exampleWordFor).join(" ")).toBe(
      "apple ball cat dog egg fish goat hat ink jug kite lion mango nest orange pen queen rat sun tiger umbrella van watch x-ray yak zebra",
    );
  });
  it("no word is a filler, a never-accept word, or any letter's spoken form", () => {
    const allForms = Object.values(LETTER_SPOKEN_FORMS).flat();
    for (const word of Object.values(EXAMPLE_WORDS).flat()) {
      expect(FILLER_PHRASES, word).not.toContain(word);
      expect(NEVER_LETTER_ANSWERS, word).not.toContain(word);
      expect(allForms, word).not.toContain(word);
      for (const l of LETTERS) expect(matchesSpokenForm("letter", l, word), `${word}/${l}`).toBe(false);
    }
  });
});

describe("T4 word mode accepts the letter, the word, or the letter then the word (whole answer)", () => {
  it.each([
    ["B", "B."],
    ["B", "Bee"],
    ["B", "Ball."],
    ["B", "B, ball."],
    ["B", "Bee ball"],
    ["B", "B for ball."],
    ["A", "Apple!"],
    ["A", "A, apple."],
    ["X", "X-ray."],
    ["X", "X, X-ray."],
    ["Z", "Zed, zebra."],
    ["W", "Double U, watch."],
  ])("%s: %j accepted", (l, t) => {
    expect(judge(l, said(t), STRONG, WORD).verdict).toBe("accepted");
  });

  it.each([
    ["B", "cat"], // another letter's word
    ["B", "C, cat"],
    ["B", "B, cat"], // letter right, word wrong
    ["B", "ball B"], // not "letter then word"
    ["B", "B is for ball"], // not a whole answer: more words
    ["B", "a big ball"],
    ["B", "balls"],
    ["K", "Okay, kite"], // never-accept word as the "letter"
    ["H", "Hey, hat"],
  ])("%s: %j is NOT accepted", (l, t) => {
    expect(judge(l, said(t), STRONG, WORD).verdict).not.toBe("accepted");
  });

  it("the word is only accepted in word mode", () => {
    expect(judge("B", said("Ball."), STRONG).verdict).toBe("wrong");
    expect(judge("B", said("B, ball."), STRONG).verdict).toBe("not_heard");
    expect(matchesWordModeAnswer("B", "ball")).toBe(true);
  });

  it("not-heard stays not heard: a filler on a weak clip, an alphabet run, no words", () => {
    expect(judge("U", said("you"), WEAK, WORD).verdict).toBe("not_heard");
    expect(judge("B", said("A B C"), STRONG, WORD).verdict).toBe("not_heard");
    expect(judge("B", said("..."), STRONG, WORD).verdict).not.toBe("accepted");
  });

  it("silence/noise false accepts count for word mode too", () => {
    expect(judge("H", said("hat"), STRONG, WORD).verdict).toBe("accepted"); // a false accept on a control
  });
});

describe("T4 the sweep: own recording, own prompt, reported separately", () => {
  it("word mode is a configuration, off by default, and needs its own recording", () => {
    const word = sttConfigByName("word-mode")!;
    expect(word.wordMode).toBe(true);
    expect(DEFAULT_STT_CONFIG_NAME).not.toBe("word-mode");
    expect(sttConfigByName("safe-default")!.wordMode).toBeUndefined();
    expect(recordingKey(word)).not.toBe(recordingKey(sttConfigByName("safe-default")!));
    expect(recordingKey(sttConfigByName("silero-400")!)).toBe(
      recordingKey(sttConfigByName("safe-default")!),
    );
  });

  it("records twice (letter, word), marks the rows, and summarises word mode on its own", async () => {
    const recorded: string[] = [];
    const rows = await runSweepPrompt(
      "letters",
      1,
      [sttConfigByName("safe-default")!, sttConfigByName("word-mode")!],
      {
        record: async (config) => {
          recorded.push(config.name);
          return speech;
        },
        transcribe: async () => said("Ball."),
      },
    );
    expect(recorded).toEqual(["safe-default", "word-mode"]);
    expect(rows.map((r) => [r.config, r.mode, r.verdict])).toEqual([
      ["safe-default", "letter", "wrong"],
      ["word-mode", "word", "accepted"],
    ]);
    const summary = summarize(rows).find((s) => s.config === "word-mode")!;
    expect(summary).toMatchObject({ letters: 1, acceptedPct: 100 });
  });
});
