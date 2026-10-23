// T2: same-letter repeats ("b bee"): every word is a form of the expected
// letter. Behind STT_SAME_LETTER_REPEATS (default on), sent with each result.
import { afterEach, describe, expect, it, vi } from "vitest";
import { matchesSpokenForm } from "../src/data/speech/spokenForms";
import { getReadingItemById } from "../src/modules/reading";
import { evaluateSpeech } from "../src/modules/reading/speechEvidence";
import { readSttSettings } from "../src/lib/stt/settings";
import { judge } from "../src/modules/voiceTutor/sweep/sweepModel";

const STRONG = { noSpeechProb: null, avgLogprob: null, peakRms: 0.2, durationMs: 2000 };
const WEAK = { noSpeechProb: null, avgLogprob: null, peakRms: 0.005, durationMs: 2000 };
const letter = (l: string) => getReadingItemById(`letter-${l.toLowerCase()}`)!;
const ON = { sameLetterRepeats: true };
const kind = (l: string, said: string, o: object = ON, s = STRONG) => evaluateSpeech(letter(l), said, s, o).kind;

describe("T2 every word maps to the expected letter: accepted", () => {
  it.each([
    ["B", "b bee"], // the real run
    ["B", "B. Bee."],
    ["E", "ee ee"],
    ["G", "gee g"],
    ["A", "a ay"],
    ["W", "double u w"],
    ["Z", "zed zaad"],
    ["K", "kay k kay"],
  ])("%s: %j", (l, said) => {
    expect(kind(l, said)).toBe("success");
  });
});

describe("T2 everything else is unchanged", () => {
  it("mixed letters: not accepted ('b see' is not B)", () => {
    expect(kind("B", "b see")).toBe("not_heard"); // contains B but is not only B
    expect(kind("B", "see bee")).not.toBe("success");
    expect(kind("G", "gee ee")).not.toBe("success");
  });
  it("unrelated words, fillers and never-words: not accepted", () => {
    expect(kind("B", "b um")).not.toBe("success");
    expect(kind("B", "bee okay")).not.toBe("success");
    expect(kind("K", "okay kay")).not.toBe("success");
    expect(kind("B", "big bee")).not.toBe("success");
    expect(kind("U", "you yoo")).not.toBe("success"); // "you" is a filler exception, never part of a sequence
  });
  it("more than 3 words is still not heard", () => {
    expect(evaluateSpeech(letter("B"), "b bee b bee", STRONG, ON)).toMatchObject({ kind: "not_heard", reason: "too_many_words" });
  });
  it("a filler on a weak clip is still not heard", () => {
    expect(evaluateSpeech(letter("A"), "Thank you.", WEAK, ON)).toMatchObject({ kind: "not_heard", reason: "filler_with_weak_signal" });
  });
  it("switched off, 'b bee' is 'not the whole answer' as before", () => {
    expect(evaluateSpeech(letter("B"), "b bee", STRONG, {})).toMatchObject({ kind: "not_heard", reason: "not_whole_answer" });
    expect(matchesSpokenForm("letter", "B", "b bee")).toBe(false);
    expect(matchesSpokenForm("letter", "B", "b bee", { sameLetter: true })).toBe(true);
  });
  it("letters only: never a number item", () => {
    expect(matchesSpokenForm("number", "7", "seven 7", { sameLetter: true })).toBe(false);
  });
  it("the sweep scores with the server's switch", () => {
    const t = { transcript: "b bee", errorCategory: null };
    expect(judge("B", t, STRONG, { sameLetterRepeats: true }).verdict).toBe("accepted");
    expect(judge("B", t, STRONG, {}).verdict).toBe("not_heard");
  });
});

describe("T2 the switch", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("STT_SAME_LETTER_REPEATS defaults on; 'false' turns it off; it travels with every result", async () => {
    expect(readSttSettings({}).sameLetterRepeats).toBe(true);
    expect(readSttSettings({ STT_SAME_LETTER_REPEATS: "false" }).sameLetterRepeats).toBe(false);
    vi.spyOn(console, "log").mockImplementation(() => {});
    process.env.DEEPGRAM_API_KEY = "0123456789abcdef0123456789abcdef01234567";
    try {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockImplementation(async () => new Response(JSON.stringify({ results: { channels: [{ alternatives: [{ transcript: "b bee" }] }] } }), { status: 200 })),
      );
      const { runTranscription } = await import("../src/lib/readingSpeech.functions");
      const input = { audioBase64: Buffer.from("RIFFxxxxWAVE").toString("base64"), mimeType: "audio/wav" } as never;
      expect((await runTranscription(input)).diagnostics!.sameLetterRepeats).toBe(true);
      process.env.STT_SAME_LETTER_REPEATS = "false";
      expect((await runTranscription(input)).diagnostics!.sameLetterRepeats).toBe(false);
    } finally {
      delete process.env.DEEPGRAM_API_KEY;
      delete process.env.STT_SAME_LETTER_REPEATS;
      vi.restoreAllMocks();
    }
  });
  it("Reading passes the switch to the scorer", async () => {
    const { readFileSync } = await import("node:fs");
    expect(readFileSync("src/routes/reading.tsx", "utf8")).toContain("sameLetterRepeats: transcription.diagnostics?.sameLetterRepeats === true,");
  });
});
