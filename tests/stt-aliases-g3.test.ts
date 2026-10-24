import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EXPERIMENTAL_LETTER_ALIASES,
  G3_TABLE_ADDITIONS,
  LETTER_SPOKEN_FORMS,
  NUMBER_SPOKEN_FORMS,
  experimentalAliasFor,
  matchesSpokenForm,
} from "../src/data/speech/spokenForms";
import { normalizeForFiller } from "../src/modules/voiceTutor/heardCheck";
import { getReadingItemById } from "../src/modules/reading";
import { evaluateSpeech } from "../src/modules/reading/speechEvidence";
import { evaluateMathSpeech } from "../src/modules/math/speechEvidence";
import { getMathItems } from "../src/modules/math";
import { buildVoiceAttemptTelemetry } from "../src/modules/voiceTutor/voiceTelemetry";
import { judge } from "../src/modules/voiceTutor/sweep/sweepModel";

const LETTERS = Object.keys(LETTER_SPOKEN_FORMS);
const STRONG = { noSpeechProb: null, avgLogprob: null, peakRms: 0.2, durationMs: 2000 };
const letter = (l: string) => getReadingItemById(`letter-${l.toLowerCase()}`)!;
const ON = { experimentalAliases: true };

describe("G3 the main table: genuine spellings only", () => {
  it("adds wye (Y) and yew (U), each accepted for its own letter only", () => {
    expect(G3_TABLE_ADDITIONS.map((a) => a.letter)).toEqual(["Y", "U"]);
    expect(evaluateSpeech(letter("Y"), "Wye.", STRONG).kind).toBe("success");
    expect(evaluateSpeech(letter("U"), "yew", STRONG).kind).toBe("success");
    for (const l of LETTERS.filter((x) => x !== "Y")) expect(matchesSpokenForm("letter", l, "wye"), l).toBe(false);
    for (const l of LETTERS.filter((x) => x !== "U")) expect(matchesSpokenForm("letter", l, "yew"), l).toBe(false);
  });

  it("no recognition error is in the main table", () => {
    const all = Object.values(LETTER_SPOKEN_FORMS).flat();
    for (const error of ["two", "to", "too", "and", "an"]) expect(all, error).not.toContain(error);
    expect(LETTER_SPOKEN_FORMS.T).not.toContain("d");
    for (const [l, aliases] of Object.entries(EXPERIMENTAL_LETTER_ALIASES)) {
      for (const a of aliases) expect(LETTER_SPOKEN_FORMS[l], `${a} for ${l}`).not.toContain(a);
    }
  });

  it("no normalised alias is accepted for more than one letter (dee is D only, not T)", () => {
    for (const repeats of [false, true]) {
      for (const [owner, forms] of Object.entries(LETTER_SPOKEN_FORMS)) {
        for (const form of forms) {
          const said = normalizeForFiller(form);
          for (const variant of repeats ? [said, `${said} ${said}`] : [said]) {
            const accepted = LETTERS.filter((l) => matchesSpokenForm("letter", l, variant, { repeats }));
            expect(accepted, `"${variant}" (repeats ${repeats})`).toEqual(variant === `${said} ${said}` && owner === "U" && said === "you" ? [] : [owner]);
          }
        }
      }
    }
    expect(LETTERS.filter((l) => matchesSpokenForm("letter", l, "dee"))).toEqual(["D"]);
    expect(LETTERS.filter((l) => matchesSpokenForm("letter", l, "zaaaad"))).toEqual(["Z"]);
  });

  it("no letter alias collides with a number word, except the documented 'oh' (O, and zero)", () => {
    const letterForms = new Set(Object.values(LETTER_SPOKEN_FORMS).flat().map(normalizeForFiller));
    const numberForms = new Set(Object.values(NUMBER_SPOKEN_FORMS).flat().map(normalizeForFiller));
    expect([...letterForms].filter((f) => numberForms.has(f))).toEqual(["oh"]);
  });

  it("on number items, no letter-only alias is accepted, and no experimental alias ever applies", () => {
    const letterOnly = [...new Set(Object.values(LETTER_SPOKEN_FORMS).flat())].filter((f) => f !== "oh");
    const experimental = [...new Set(Object.values(EXPERIMENTAL_LETTER_ALIASES).flat())];
    const reading = Array.from({ length: 10 }, (_, n) => getReadingItemById(`number-${n}`)!).filter(Boolean);
    const math = getMathItems().filter((i) => i.id.endsWith("-recognize"));
    expect(reading.length).toBe(10);
    expect(math.length).toBeGreaterThan(10);
    for (const said of letterOnly) {
      for (const item of reading) expect(evaluateSpeech(item, said, STRONG, ON).kind, `${said} / ${item.id}`).not.toBe("success");
      for (const item of math) expect(evaluateMathSpeech(item, said, STRONG).kind, `${said} / ${item.id}`).not.toBe("success");
    }
    for (const said of experimental) {
      for (const item of reading) {
        const r = evaluateSpeech(item, said, STRONG, ON);
        // "two"/"to" ARE the number 2's own forms; nothing else is accepted.
        expect(r.kind === "success", `${said} / ${item.id}`).toBe(item.label === "2" && (said === "two" || said === "to"));
        expect("experimentalAlias" in r ? r.experimentalAlias : null).toBeNull();
      }
    }
  });
});

describe("G3 experimental error-aliases (STT_EXPERIMENTAL_ALIASES)", () => {
  const cases: [string, string][] = [
    ["N", "and"],
    ["N", "an"],
    ["O", "two"],
    ["O", "to"],
    ["Q", "two"],
    ["Q", "to"],
    ["T", "d"],
  ];

  it.each(cases)("off (default): %s / %j stays wrong, but is reported", (l, said) => {
    const r = evaluateSpeech(letter(l), said, STRONG);
    expect(r).toMatchObject({ kind: "incorrect", experimentalAlias: said });
  });

  it.each(cases)("on: %s / %j is accepted, and reported", (l, said) => {
    const r = evaluateSpeech(letter(l), `${said[0].toUpperCase()}${said.slice(1)}.`, STRONG, ON);
    expect(r).toMatchObject({ kind: "success", experimentalAlias: said });
  });

  it("only for its own letter, only as the whole answer, never repeated", () => {
    expect(evaluateSpeech(letter("P"), "two", STRONG, ON)).toMatchObject({ kind: "incorrect", experimentalAlias: null });
    expect(evaluateSpeech(letter("N"), "and N", STRONG, ON).kind).toBe("not_heard"); // contains the answer
    expect(evaluateSpeech(letter("O"), "two two", STRONG, { ...ON, acceptRepeats: true }).kind).not.toBe("success");
    expect(evaluateSpeech(letter("O"), "I said two", STRONG, ON).kind).not.toBe("success");
    expect(experimentalAliasFor("O", "Two!")).toBe("two");
    expect(experimentalAliasFor("O", "too")).toBeNull();
  });

  it("the main rules still win: D's own 'd' is D, okay is never K, a weak filler is not heard", () => {
    expect(evaluateSpeech(letter("D"), "d", STRONG, ON)).toMatchObject({ kind: "success", experimentalAlias: null });
    expect(evaluateSpeech(letter("K"), "Okay", STRONG, ON).kind).toBe("incorrect");
    expect(evaluateSpeech(letter("U"), "you", { noSpeechProb: 0.8, avgLogprob: -1.5, peakRms: 0.01 }, ON).kind).toBe("not_heard");
  });

  it("telemetry records experimentalAliasMatched, and whether the switch was on", () => {
    const t = buildVoiceAttemptTelemetry({
      itemId: "letter-o",
      expectedAnswer: "O",
      capture: null,
      transcription: { transcript: "two", errorCategory: null, diagnostics: { experimentalAliases: false } as never },
      matched: false,
      experimentalAlias: "two",
    });
    expect(t).toMatchObject({ outcome: "mismatch", experimentalAliasMatched: true, experimentalAlias: "two", experimentalAliasesOn: false });
    const plain = buildVoiceAttemptTelemetry({ itemId: "letter-b", expectedAnswer: "B", capture: null, transcription: { transcript: "bee", errorCategory: null }, matched: true });
    expect(plain).toMatchObject({ experimentalAliasMatched: false, experimentalAlias: null });
  });

  it("the sweep scores with the server's switch", () => {
    const off = { transcript: "two", errorCategory: null, diagnostics: { experimentalAliases: false } as never };
    expect(judge("O", off, STRONG, { experimentalAliases: false }).verdict).toBe("wrong");
    expect(judge("O", off, STRONG, { experimentalAliases: true }).verdict).toBe("accepted");
  });
});

describe("G3 the switch lives on the server and travels with each result", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    process.env.DEEPGRAM_API_KEY = "0123456789abcdef0123456789abcdef01234567";
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete process.env.DEEPGRAM_API_KEY;
    delete process.env.STT_EXPERIMENTAL_ALIASES;
  });
  it("default off; STT_EXPERIMENTAL_ALIASES=true turns it on", async () => {
    const { runTranscription } = await import("../src/lib/readingSpeech.functions");
    const reply = () =>
      new Response(JSON.stringify({ results: { channels: [{ alternatives: [{ transcript: "two", confidence: 0.95 }] }] } }), { status: 200 });
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => reply()));
    const input = { audioBase64: Buffer.from("RIFFxxxxWAVE").toString("base64"), mimeType: "audio/wav" };
    expect((await runTranscription(input as never)).diagnostics!.experimentalAliases).toBe(false);
    process.env.STT_EXPERIMENTAL_ALIASES = "true";
    expect((await runTranscription(input as never)).diagnostics!.experimentalAliases).toBe(true);
  });
});
