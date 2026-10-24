// A1 accent aliases (STT_ACCENT_ALIASES), including "hi" for I (moved from
// the experimental list into the accent group).
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ACCENT_LETTER_ALIASES,
  EXPERIMENTAL_LETTER_ALIASES,
  LETTER_SPOKEN_FORMS,
  NUMBER_SPOKEN_FORMS,
  accentAliasFor,
  matchesSpokenForm,
} from "../src/data/speech/spokenForms";
import { DEEPGRAM_BOOST_TERMS } from "../src/lib/stt/deepgram";
import { readSttSettings } from "../src/lib/stt/settings";
import { getReadingItemById } from "../src/modules/reading";
import { evaluateSpeech } from "../src/modules/reading/speechEvidence";
import { buildVoiceAttemptTelemetry, scorerVerdict } from "../src/modules/voiceTutor/voiceTelemetry";
import { judge } from "../src/modules/voiceTutor/sweep/sweepModel";

const STRONG = { noSpeechProb: null, avgLogprob: null, peakRms: 0.2, durationMs: 2000 };
const LETTERS = Object.keys(LETTER_SPOKEN_FORMS);
const letter = (l: string) => getReadingItemById(`letter-${l.toLowerCase()}`)!;
// Every production switch on, as the server sends them by default.
const ON = { accentAliases: true, sameLetterRepeats: true, lenientVowelRetry: true, acceptRepeats: true };
const ev = (l: string, said: string, o: object = ON) => evaluateSpeech(letter(l), said, STRONG, o);
const ACCENT_WORDS = Object.values(ACCENT_LETTER_ALIASES).flat();

describe("A1 the accent aliases", () => {
  it("H: hatch, hedge; R: raw, arr ('are' and 'ar' were already R's forms); I: hi", () => {
    expect(ACCENT_LETTER_ALIASES).toEqual({ H: ["hatch", "hedge"], R: ["raw", "arr"], I: ["hi"] });
    expect(LETTER_SPOKEN_FORMS.R).toEqual(expect.arrayContaining(["are", "ar"]));
  });

  it.each([
    ["H", "hatch"],
    ["H", "Hatch."],
    ["H", "hedge"],
    ["H", "Hedge!"],
    ["R", "raw"],
    ["R", "arr"],
    ["R", "Are."],
  ])("%s %j is accepted", (l, said) => {
    expect(ev(l, said).kind).toBe("success");
  });

  it("the accent alias is recorded as the reason (not for an ordinary form)", () => {
    expect(ev("H", "hatch")).toMatchObject({ kind: "success", accentAlias: "hatch" });
    expect(scorerVerdict(ev("H", "hedge"), null)).toEqual({ decision: "accepted", reason: "accent_alias:hedge" });
    expect("accentAlias" in ev("R", "are")).toBe(false); // a main-table form, not an accent alias
    const t = buildVoiceAttemptTelemetry({ itemId: "letter-h", expectedAnswer: "H", capture: null, transcription: { transcript: "hatch", errorCategory: null }, matched: true, accentAlias: "hatch" });
    expect(t.accentAliasMatched).toBe("hatch");
    expect(buildVoiceAttemptTelemetry({ itemId: "letter-b", expectedAnswer: "B", capture: null, transcription: { transcript: "bee", errorCategory: null }, matched: true }).accentAliasMatched).toBeNull();
  });

  it("a word accepted for H stays wrong for every other letter, and the same for R", () => {
    for (const [owner, words] of Object.entries(ACCENT_LETTER_ALIASES)) {
      for (const w of words) {
        for (const l of LETTERS.filter((x) => x !== owner)) {
          expect(ev(l, w).kind, `${w} for ${l}`).not.toBe("success");
        }
      }
    }
    expect(ev("B", "raw").kind).toBe("incorrect");
    expect(ev("I", "hatch").kind).toBe("incorrect");
  });

  it("whole answer only: inside a sentence, or repeated, it is not accepted", () => {
    expect(ev("H", "I said hatch").kind).not.toBe("success");
    expect(ev("H", "hatch please").kind).not.toBe("success");
    expect(ev("R", "raw raw").kind).not.toBe("success");
    expect(ev("H", "the hatch is open now").kind).toBe("not_heard"); // more than 3 words: unchanged
  });

  it("collision: no accent word matches two letters, or any number word, or another list", () => {
    const numberWords = Object.values(NUMBER_SPOKEN_FORMS).flat();
    for (const w of ACCENT_WORDS) {
      const owners = Object.entries(ACCENT_LETTER_ALIASES).filter(([, ws]) => ws.includes(w)).map(([l]) => l);
      expect(owners, w).toHaveLength(1);
      expect(LETTERS.filter((l) => accentAliasFor(l, w) !== null), w).toEqual(owners);
      for (const l of LETTERS) {
        expect(matchesSpokenForm("letter", l, w, { repeats: true, sameLetter: true }), `${w} / ${l} main table`).toBe(false);
      }
      expect(Object.values(LETTER_SPOKEN_FORMS).flat(), w).not.toContain(w);
      expect(numberWords, w).not.toContain(w);
      expect(Object.values(EXPERIMENTAL_LETTER_ALIASES).flat(), w).not.toContain(w);
    }
  });

  it("never boosted: no accent word is a Deepgram keyterm / keyword", () => {
    expect(ACCENT_WORDS).toContain("hi");
    for (const w of ACCENT_WORDS) expect(DEEPGRAM_BOOST_TERMS, w).not.toContain(w);
  });

  it("kill switch off: the old behaviour (hatch wrong, hedge never-accepted)", () => {
    const OFF = { ...ON, accentAliases: false };
    expect(ev("H", "hatch", OFF).kind).toBe("incorrect");
    expect(ev("H", "hedge", OFF).kind).toBe("incorrect");
    expect(ev("R", "raw", OFF).kind).toBe("incorrect");
    expect(ev("R", "are", OFF).kind).toBe("success"); // already in the main table
    expect(judge("H", { transcript: "hatch", errorCategory: null }, STRONG, { accentAliases: true }).verdict).toBe("accepted");
    expect(judge("H", { transcript: "hatch", errorCategory: null }, STRONG, {}).verdict).toBe("wrong");
  });
});

describe("A1 the switch travels with every result", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete process.env.DEEPGRAM_API_KEY;
    delete process.env.STT_ACCENT_ALIASES;
  });
  it("STT_ACCENT_ALIASES defaults on; 'false' turns it off", async () => {
    expect(readSttSettings({}).accentAliases).toBe(true);
    expect(readSttSettings({ STT_ACCENT_ALIASES: "false" }).accentAliases).toBe(false);
    vi.spyOn(console, "log").mockImplementation(() => {});
    process.env.DEEPGRAM_API_KEY = "0123456789abcdef0123456789abcdef01234567";
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response(JSON.stringify({ results: { channels: [{ alternatives: [{ transcript: "hatch" }] }] } }), { status: 200 })));
    const { runTranscription } = await import("../src/lib/readingSpeech.functions");
    const input = { audioBase64: Buffer.from("RIFFxxxxWAVE").toString("base64"), mimeType: "audio/wav" } as never;
    expect((await runTranscription(input)).diagnostics!.accentAliases).toBe(true);
    process.env.STT_ACCENT_ALIASES = "false";
    expect((await runTranscription(input)).diagnostics!.accentAliases).toBe(false);
  });
  it("Reading passes it to the scorer and the telemetry", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/routes/reading.tsx", "utf8");
    expect(src).toContain("accentAliases: transcription.diagnostics?.accentAliases === true,");
    expect(src).toContain('accentAlias: "accentAlias" in evaluated ? (evaluated.accentAlias ?? null) : null,');
  });
});

describe("'hi' for I: an accent alias (moved from the experimental list)", () => {
  it("accepted for I with the accent switch on, recorded as accentAliasMatched=hi", () => {
    expect(EXPERIMENTAL_LETTER_ALIASES.I).toBeUndefined();
    expect(LETTER_SPOKEN_FORMS.I).not.toContain("hi");
    expect(ev("I", "Hi!")).toMatchObject({ kind: "success", accentAlias: "hi" });
    expect(ev("I", "hi")).not.toHaveProperty("experimentalAlias", "hi");
    expect(scorerVerdict(ev("I", "hi"), null)).toEqual({ decision: "accepted", reason: "accent_alias:hi" });
    const t = buildVoiceAttemptTelemetry({ itemId: "letter-i", expectedAnswer: "I", capture: null, transcription: { transcript: "hi", errorCategory: null }, matched: true, accentAlias: "hi" });
    expect(t).toMatchObject({ accentAliasMatched: "hi", experimentalAliasMatched: false });
  });
  it("wrong for every other letter, even with the experimental list on", () => {
    for (const l of LETTERS.filter((x) => x !== "I")) {
      expect(ev(l, "hi").kind, l).not.toBe("success");
      expect(ev(l, "hi", { ...ON, experimentalAliases: true }).kind, l).not.toBe("success");
    }
  });
  it("not accepted inside a sentence or repeated", () => {
    expect(ev("I", "hi there").kind).not.toBe("success");
    expect(ev("I", "I said hi").kind).not.toBe("success");
    expect(ev("I", "hi hi").kind).not.toBe("success");
  });
  it("kill switch off: wrong again (the experimental switch no longer accepts it)", () => {
    expect(ev("I", "hi", { ...ON, accentAliases: false }).kind).toBe("incorrect");
    expect(ev("I", "hi", { ...ON, accentAliases: false, experimentalAliases: true }).kind).toBe("incorrect");
  });
});
