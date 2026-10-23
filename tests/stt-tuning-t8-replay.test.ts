// T8: the real A-Z run (one speaker, one laptop, nova-2) replayed through
// this round's scoring, with every switch at its default. Before this round
// the same transcripts gave 14 accepted, 9 wrong, 3 not heard.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getReadingItemById } from "../src/modules/reading";
import { evaluateSpeech } from "../src/modules/reading/speechEvidence";
import { confusionHintFor, pendingFamily, type PendingCloseTry } from "../src/modules/reading/letterTries";
import { readSttSettings } from "../src/lib/stt/settings";
import { runTranscription } from "../src/lib/readingSpeech.functions";
import { scorerVerdict } from "../src/modules/voiceTutor/voiceTelemetry";

// The switches as the server sends them by default.
const defaults = readSttSettings({ DEEPGRAM_API_KEY: "k" });
const OPTIONS = {
  acceptYouForU: true,
  sameLetterRepeats: defaults.sameLetterRepeats,
  lenientVowelRetry: defaults.lenientVowelRetry,
  experimentalAliases: defaults.experimentalAliases,
};
// A strong, clean clip: no weak-signal reason to call anything "not heard".
const STRONG = { noSpeechProb: null, avgLogprob: null, peakRms: 0.2, durationMs: 2000, voicedMs: 400 };

type Outcome = "accepted" | "close" | "wrong" | "not_heard";

/** One lesson's attempts on one item, scored the way the Reading screen
 *  scores them (the close-try counter carried between attempts). */
function lesson(label: string, transcripts: string[]) {
  const itemId = `letter-${label.toLowerCase()}`;
  const item = getReadingItemById(itemId)!;
  let pending: PendingCloseTry | null = null;
  return transcripts.map((said) => {
    const previousCloseFamily = pendingFamily(pending, itemId);
    pending = null;
    const evaluated = evaluateSpeech(item, said, STRONG, { ...OPTIONS, previousCloseFamily });
    if (evaluated.kind === "close") pending = { itemId, family: evaluated.vowelFamily };
    const verdict = scorerVerdict(evaluated, null);
    return {
      outcome: (verdict.decision === "technical" ? "not_heard" : verdict.decision) as Outcome,
      reason: verdict.reason,
      lenient: "acceptedLenient" in evaluated ? evaluated.acceptedLenient === true : false,
      hint: evaluated.kind === "incorrect" && defaults.confusionHints ? (confusionHintFor(label, said)?.text ?? null) : null,
    };
  });
}

describe("T8 replay of the real run", () => {
  it.each([
    ["B", "b bee"],
    ["C", "see"],
    ["D", "dee"],
    ["E", "ee"],
    ["H", "h"],
    ["I", "eye"],
    ["L", "l"],
    ["M", "em"],
    ["N", "n"],
    ["Q", "cue"],
    ["S", "ess"],
    ["W", "w"],
    ["X", "ex"],
    ["Y", "why"],
    ["Z", "zed"],
  ])("accepted: %s %j", (l, said) => {
    expect(lesson(l, [said])[0]).toMatchObject({ outcome: "accepted", lenient: false });
  });

  it.each([
    ["G", "ee"],
    ["T", "ee"],
    ["V", "ee"],
    ["J", "ay"],
    ["K", "ay"],
  ])("close, then accepted on a repeat: %s %j", (l, said) => {
    const [first, second] = lesson(l, [said, said]);
    expect(first).toMatchObject({ outcome: "close" });
    expect(second).toMatchObject({ outcome: "accepted", lenient: true, reason: "lenient:vowel_only_second_try" });
  });

  it.each([
    ["F", "ess", "Close! F starts with a soft 'ff' sound. Try 'eff'."],
    ["P", "bee", "P starts with a puff of air: 'puh-pee'."],
    ["U", "cue", "U starts with 'y': 'yoo'."],
  ])("wrong with a targeted hint: %s %j", (l, said, hint) => {
    expect(lesson(l, [said])[0]).toEqual({ outcome: "wrong", reason: "mismatch", lenient: false, hint });
  });

  it("wrong: O 'cool' (no hint)", () => {
    expect(lesson("O", ["cool"])[0]).toEqual({ outcome: "wrong", reason: "mismatch", lenient: false, hint: null });
  });

  describe("not heard after a mocked empty padded retry: A and R", () => {
    beforeEach(() => {
      vi.spyOn(console, "log").mockImplementation(() => {});
      vi.spyOn(console, "error").mockImplementation(() => {});
      process.env.DEEPGRAM_API_KEY = "0123456789abcdef0123456789abcdef01234567";
    });
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
      delete process.env.DEEPGRAM_API_KEY;
    });
    it.each(["A", "R"])("%s: empty, padded retry also empty -> not heard", async (l) => {
      const fetchMock = vi.fn().mockImplementation(async () =>
        new Response(JSON.stringify({ results: { channels: [{ alternatives: [{ transcript: "" }] }] } }), { status: 200 }),
      );
      vi.stubGlobal("fetch", fetchMock);
      const header = Buffer.alloc(44 + 3200);
      header.write("RIFF", 0);
      header.writeUInt32LE(36 + 3200, 4);
      header.write("WAVEfmt ", 8);
      header.writeUInt32LE(16, 16);
      header.writeUInt16LE(1, 20);
      header.writeUInt16LE(1, 22);
      header.writeUInt32LE(16000, 24);
      header.writeUInt32LE(32000, 28);
      header.writeUInt16LE(2, 32);
      header.writeUInt16LE(16, 34);
      header.write("data", 36);
      header.writeUInt32LE(3200, 40);
      const r = await runTranscription({ audioBase64: header.toString("base64"), mimeType: "audio/wav", itemKind: "letter", signalPeakRms: 0.25 } as never);
      expect(fetchMock).toHaveBeenCalledTimes(2); // the first try and one padded retry
      expect(r).toMatchObject({ transcript: null, errorCategory: "empty_transcript", diagnostics: { emptyOnStrongSignal: true, paddedRetry: "empty" } });
      const evaluated = evaluateSpeech(getReadingItemById(`letter-${l.toLowerCase()}`)!, r.transcript, STRONG, OPTIONS);
      expect(scorerVerdict(evaluated, r.errorCategory)).toEqual({ decision: "not_heard", reason: "empty_transcript" });
    });
  });

  it("the whole run: 20 accepted (15 first time, 5 on the repeat), 4 wrong (3 with hints), 2 not heard", () => {
    const firstTry: Record<string, string> = {
      B: "b bee", C: "see", D: "dee", E: "ee", F: "ess", G: "ee", H: "h", I: "eye", J: "ay", K: "ay", L: "l", M: "em", N: "n",
      O: "cool", P: "bee", Q: "cue", S: "ess", T: "ee", U: "cue", V: "ee", W: "w", X: "ex", Y: "why", Z: "zed",
    };
    const tally = { acceptedFirst: 0, acceptedRepeat: 0, wrong: 0, hints: 0, close: 0 };
    for (const [l, said] of Object.entries(firstTry)) {
      const [first] = lesson(l, [said]);
      if (first.outcome === "accepted") tally.acceptedFirst++;
      if (first.outcome === "wrong") tally.wrong++;
      if (first.hint) tally.hints++;
      if (first.outcome === "close") {
        tally.close++;
        if (lesson(l, [said, said])[1].outcome === "accepted") tally.acceptedRepeat++;
      }
    }
    expect(tally).toEqual({ acceptedFirst: 15, acceptedRepeat: 5, wrong: 4, hints: 3, close: 5 });
    // + A and R: not heard (above). 15 + 5 + 4 + 2 = 26.
  });
});

describe("T8 negative tests", () => {
  it("a bare 'ee' for G on the first try is never accepted", () => {
    expect(lesson("G", ["ee"])[0].outcome).toBe("close");
    expect(lesson("G", ["Ee!"])[0].outcome).toBe("close");
  });
  it("'b see' for B is not accepted", () => {
    expect(lesson("B", ["b see"])[0].outcome).not.toBe("accepted");
  });
  it("'ay' for H is wrong", () => {
    expect(lesson("H", ["ay"])[0]).toMatchObject({ outcome: "wrong" });
  });
  it("the counter resets on a different transcript", () => {
    expect(lesson("G", ["ee", "bee", "ee"]).map((r) => r.outcome)).toEqual(["close", "wrong", "close"]);
    expect(lesson("G", ["ee", "ay", "ee"]).map((r) => r.outcome)).toEqual(["close", "wrong", "close"]);
  });
  it("the counter resets on a new item: a close G does not carry to T", () => {
    let pending: PendingCloseTry | null = null;
    const g = evaluateSpeech(getReadingItemById("letter-g")!, "ee", STRONG, { ...OPTIONS, previousCloseFamily: pendingFamily(pending, "letter-g") });
    expect(g.kind).toBe("close");
    pending = { itemId: "letter-g", family: "ee" };
    const t = evaluateSpeech(getReadingItemById("letter-t")!, "ee", STRONG, { ...OPTIONS, previousCloseFamily: pendingFamily(pending, "letter-t") });
    expect(t.kind).toBe("close"); // not accepted: the pending try was G's
  });
  it("no other-letter name was added as an alias for the expected letter", () => {
    for (const [l, said] of [["F", "ess"], ["P", "bee"], ["G", "ee"], ["J", "ay"], ["U", "cue"], ["O", "cool"]]) {
      // On the first try none of these is accepted for the expected letter.
      expect(lesson(l, [said])[0].outcome, `${said} for ${l}`).not.toBe("accepted");
    }
  });
});
