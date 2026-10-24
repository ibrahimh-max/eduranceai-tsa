import { describe, expect, it } from "vitest";
import { getReadingItemById } from "../src/modules/reading";
import { evaluateSpeech } from "../src/modules/reading/speechEvidence";
import { detectEcho, isAlphabetHint } from "../src/modules/voiceTutor/heardCheck";
import { ALPHABET_PROMPT, sttHintFor, sttPromptFor } from "../src/modules/voiceTutor/sttHint";
import {
  DEFAULT_STT_CONFIG_NAME,
  STT_CONFIGS,
  sttConfigByName,
} from "../src/modules/voiceTutor/sttConfig";
import { LETTERS } from "../src/modules/voiceTutor/sweep/sweepModel";
import {
  runSweepPrompt,
  type RawRecording,
  type TranscribeRequest,
} from "../src/modules/voiceTutor/sweep/sweepRunner";

const letter = (l: string) => getReadingItemById(`letter-${l.toLowerCase()}`)!;
const CONFIDENT = { noSpeechProb: 0.0, avgLogprob: -0.3, peakRms: 0.1, durationMs: 2000 };
const WEAK = { noSpeechProb: 0.72, avgLogprob: -1.31, peakRms: 0.01, durationMs: 2000 };

const SR = 16000;
const pcm = new Float32Array(SR * 2);
for (let i = 0; i < 6400; i++) pcm[9600 + i] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / SR);
const speech: RawRecording = { pcm, sampleRate: SR };

describe("T2 configurations", () => {
  it("the prompt is exactly the alphabet, and never just the expected letter", () => {
    expect(ALPHABET_PROMPT).toBe(
      "A, B, C, D, E, F, G, H, I, J, K, L, M, N, O, P, Q, R, S, T, U, V, W, X, Y, Z.",
    );
    expect(isAlphabetHint(ALPHABET_PROMPT)).toBe(true);
    expect(isAlphabetHint(sttHintFor("letter", "D")!)).toBe(false);
  });

  it("alphabet-prompt (turbo) and alphabet-prompt-v3 (large-v3), temperature/language set by the server", () => {
    expect(sttConfigByName("alphabet-prompt")).toMatchObject({
      model: "whisper-large-v3-turbo",
      sendHint: false,
      letterPrompt: ALPHABET_PROMPT,
      capture: "loudness",
    });
    expect(sttConfigByName("alphabet-prompt-v3")).toMatchObject({
      model: "whisper-large-v3",
      sendHint: false,
      letterPrompt: ALPHABET_PROMPT,
    });
    expect(sttConfigByName("model-v3")).toMatchObject({
      model: "whisper-large-v3",
      sendHint: false,
    });
    expect(sttConfigByName("model-v3")?.letterPrompt).toBeUndefined();
  });

  it("none of them is the default", () => {
    expect(DEFAULT_STT_CONFIG_NAME).toBe("safe-default");
    expect(STT_CONFIGS[0].name).toBe("safe-default");
    expect(STT_CONFIGS[0].letterPrompt).toBeUndefined();
  });

  it("the fixed prompt is for letters only: numbers and words get nothing", () => {
    const c = sttConfigByName("alphabet-prompt")!;
    expect(sttPromptFor(c, "letter", "B")).toBe(ALPHABET_PROMPT);
    expect(sttPromptFor(c, "number", "7")).toBeUndefined();
    expect(sttPromptFor(c, "math-number", "7")).toBeUndefined();
    expect(sttPromptFor(c, "word", "cat")).toBeUndefined();
    expect(sttPromptFor(sttConfigByName("safe-default")!, "letter", "B")).toBeUndefined();
    expect(sttPromptFor(sttConfigByName("hint-on")!, "letter", "B")).toBe("A. B. C. The letter B.");
  });

  it("the sweep sends the SAME prompt for every letter, with the right model; model-v3 runs on the letters round", async () => {
    const configs = ["alphabet-prompt", "alphabet-prompt-v3", "model-v3"].map(
      (n) => sttConfigByName(n)!,
    );
    const requests: TranscribeRequest[] = [];
    for (const index of [0, 4, 25]) {
      await runSweepPrompt("letters", index, configs, {
        record: async () => speech,
        transcribe: async (r) => {
          requests.push(r);
          return { transcript: LETTERS[index] + ".", errorCategory: null };
        },
      });
    }
    expect(requests.map((r) => [r.model, r.hint])).toEqual(
      [0, 4, 25].flatMap(() => [
        ["whisper-large-v3-turbo", ALPHABET_PROMPT],
        ["whisper-large-v3", ALPHABET_PROMPT],
        ["whisper-large-v3", undefined],
      ]),
    );
  });
});

describe("T2 echoes of the alphabet prompt are not heard, whatever the confidence", () => {
  const hint = ALPHABET_PROMPT;
  it.each([
    // The prompt itself, as Whisper repeats a prompt back (confidently).
    ["A, B, C, D, E, F, G, H, I, J, K, L, M, N, O, P, Q, R, S, T, U, V, W, X, Y, Z.", "D"],
    // Cut-off copies and runs of three or more consecutive letters.
    ["A, B, C, D, E, F, G.", "G"],
    ["A B C", "A"],
    ["X, Y, Z.", "Z"],
    ["ABC", "B"],
    ["abcdefg", "E"],
    // The real preview echoes of the old per-item hint still count.
    ["A. B. C. The letter D.", "D"],
  ])("%j for %s", (transcript, expected) => {
    for (const signals of [CONFIDENT, WEAK]) {
      expect(evaluateSpeech(letter(expected), transcript, signals, { hint })).toMatchObject({
        kind: "not_heard",
        reason: "hint_echo",
      });
    }
    // A run is an echo even with no prompt sent.
    expect(detectEcho(transcript)).not.toBeNull();
  });

  it("the real preview string 'A.' for E (old hint on) is still an echo", () => {
    expect(
      evaluateSpeech(letter("E"), "A.", CONFIDENT, { hint: sttHintFor("letter", "E") }),
    ).toMatchObject({ kind: "not_heard", reason: "hint_echo" });
  });
});

describe("T2 a lone letter under the alphabet prompt goes through the normal checks", () => {
  const hint = ALPHABET_PROMPT;
  it("is not an echo just because the prompt names every letter", () => {
    for (const l of LETTERS) expect(detectEcho(`${l}.`, hint)).toBeNull();
  });
  it("the right letter, clearly heard: accepted", () => {
    expect(evaluateSpeech(letter("E"), "E.", CONFIDENT, { hint }).kind).toBe("success");
  });
  it("a different letter, clearly heard: wrong (not hidden as an echo)", () => {
    expect(evaluateSpeech(letter("E"), "A.", CONFIDENT, { hint }).kind).toBe("incorrect");
  });
  it("the weak-signal guard still applies: an invented filler on a weak clip is not heard", () => {
    expect(evaluateSpeech(letter("A"), "Thank you.", WEAK, { hint })).toMatchObject({
      kind: "not_heard",
      reason: "filler_with_weak_signal",
    });
  });
  it("a two-letter answer is not an alphabet run unless consecutive", () => {
    expect(detectEcho("A B", hint)).toBeNull();
    expect(detectEcho("B D F", hint)).toBeNull();
  });
});
