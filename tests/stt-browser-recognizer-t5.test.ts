import { describe, expect, it } from "vitest";
import {
  BROWSER_MAX_ALTERNATIVES,
  BROWSER_RECOGNIZER_CONFIGS,
  classifyRecognitionError,
  formatAlternatives,
  isBrowserRecognitionSupported,
  recognizeOnce,
  speechRecognitionCtor,
  type SpeechRecognitionLike,
} from "../src/modules/voiceTutor/sweep/browserRecognizer";
import {
  combineEngines,
  judgeBrowser,
  rowsToCsv,
  type SweepRow,
} from "../src/modules/voiceTutor/sweep/sweepModel";
import { runBrowserPrompt } from "../src/modules/voiceTutor/sweep/sweepRunner";

type Script =
  | { kind: "result"; alternatives: [string, number][] }
  | { kind: "error"; error: string }
  | { kind: "silent-end" }
  | { kind: "hang" }
  | { kind: "throw-on-start" };

/** A fake Web Speech recognizer that plays one script on start(). */
function fakeRecognizer(script: Script) {
  const made: FakeRecognition[] = [];
  class FakeRecognition implements SpeechRecognitionLike {
    lang = "";
    maxAlternatives = 1;
    interimResults = true;
    continuous = true;
    onresult: SpeechRecognitionLike["onresult"] = null;
    onerror: SpeechRecognitionLike["onerror"] = null;
    onend: SpeechRecognitionLike["onend"] = null;
    aborted = false;
    constructor() {
      made.push(this);
    }
    start() {
      if (script.kind === "throw-on-start") throw new Error("InvalidStateError");
      queueMicrotask(() => {
        if (script.kind === "result") {
          const alts = script.alternatives
            .slice(0, this.maxAlternatives)
            .map(([transcript, confidence]) => ({ transcript, confidence }));
          this.onresult?.({ results: [Object.assign(alts, { isFinal: true })] });
          this.onend?.();
        } else if (script.kind === "error") {
          this.onerror?.({ error: script.error });
          this.onend?.();
        } else if (script.kind === "silent-end") {
          this.onend?.();
        }
      });
    }
    stop() {}
    abort() {
      this.aborted = true;
    }
  }
  return { ctor: FakeRecognition, made };
}

describe("T5 adapter: feature detection, prefix, permission, alternatives", () => {
  it("finds the standard or the webkit-prefixed constructor, or reports none", () => {
    const { ctor } = fakeRecognizer({ kind: "silent-end" });
    expect(speechRecognitionCtor({ SpeechRecognition: ctor })).toBe(ctor);
    expect(speechRecognitionCtor({ webkitSpeechRecognition: ctor })).toBe(ctor);
    expect(speechRecognitionCtor({})).toBeNull();
    expect(isBrowserRecognitionSupported({})).toBe(false);
    expect(isBrowserRecognitionSupported({ webkitSpeechRecognition: ctor })).toBe(true);
  });

  it("asks for up to 5 final alternatives in the configured language", async () => {
    const { ctor, made } = fakeRecognizer({
      kind: "result",
      alternatives: [
        ["bee", 0.81],
        ["B", 0.7],
        ["be", 0.5],
        ["me", 0.3],
        ["pea", 0.2],
        ["the", 0.1],
      ],
    });
    const result = await recognizeOnce({ lang: "en-IN", ctor });
    expect(made[0]).toMatchObject({
      lang: "en-IN",
      maxAlternatives: BROWSER_MAX_ALTERNATIVES,
      interimResults: false,
      continuous: false,
    });
    expect(BROWSER_MAX_ALTERNATIVES).toBe(5);
    expect(result.error).toBeNull();
    expect(result.alternatives.map((a) => a.transcript)).toEqual(["bee", "B", "be", "me", "pea"]);
    expect(formatAlternatives(result.alternatives)).toBe(
      "bee (0.81) | B (0.7) | be (0.5) | me (0.3) | pea (0.2)",
    );
  });

  it("en-IN is the default pass; en-US is the flagged option", () => {
    expect(BROWSER_RECOGNIZER_CONFIGS.map((c) => [c.name, c.lang])).toEqual([
      ["browser-en-IN", "en-IN"],
      ["browser-en-US", "en-US"],
    ]);
  });

  it.each([
    [{ kind: "error", error: "not-allowed" } as Script, "permission_denied"],
    [{ kind: "error", error: "service-not-allowed" } as Script, "permission_denied"],
    [{ kind: "error", error: "no-speech" } as Script, "no_speech"],
    [{ kind: "error", error: "audio-capture" } as Script, "audio_capture"],
    [{ kind: "error", error: "network" } as Script, "network"],
    [{ kind: "silent-end" } as Script, "no_speech"],
    [{ kind: "throw-on-start" } as Script, "other"],
  ])("%j -> %s, never a throw", async (script, error) => {
    const { ctor } = fakeRecognizer(script);
    const result = await recognizeOnce({ lang: "en-IN", ctor });
    expect(result).toMatchObject({ alternatives: [], error });
  });

  it("an unsupported browser and a hang both come back", async () => {
    expect((await recognizeOnce({ lang: "en-IN", ctor: null })).error).toBe("unsupported");
    const { ctor, made } = fakeRecognizer({ kind: "hang" });
    const result = await recognizeOnce({ lang: "en-IN", ctor, timeoutMs: 30 });
    expect(result.error).toBe("timeout");
    expect(made[0].aborted).toBe(true);
    expect(classifyRecognitionError("bad-grammar")).toBe("other");
  });
});

describe("T5 judging: accepted if ANY alternative is a whole answer", () => {
  it("a lower alternative can carry the answer", () => {
    expect(judgeBrowser("B", ["me", "bee"], null)).toMatchObject({
      verdict: "accepted",
      acceptedAlternative: 1,
    });
  });
  it("containing the letter is not enough: whole answers only", () => {
    expect(judgeBrowser("K", ["okay", "okay K", "OK"], null).verdict).not.toBe("accepted");
    expect(judgeBrowser("B", ["B is for ball", "a bee"], null).verdict).not.toBe("accepted");
  });
  it("otherwise the top alternative's verdict; silence not heard; failures technical", () => {
    expect(judgeBrowser("B", ["see", "sea"], null)).toMatchObject({ verdict: "wrong" });
    expect(judgeBrowser("B", [], "no_speech")).toMatchObject({ verdict: "not_heard" });
    expect(judgeBrowser("B", [], null)).toMatchObject({ verdict: "not_heard" });
    expect(judgeBrowser("B", [], "permission_denied")).toMatchObject({
      verdict: "technical",
      failureClass: "browser_permission_denied",
    });
    expect(judgeBrowser("B", [], "timeout").verdict).toBe("technical");
  });
  it("the repeat rule follows the sweep option", () => {
    expect(judgeBrowser("Q", ["Q Q"], null, { acceptRepeats: true }).verdict).toBe("accepted");
    expect(judgeBrowser("Q", ["Q Q"], null).verdict).not.toBe("accepted");
  });
});

describe("T5 rows and the combined view", () => {
  it("a browser row shows every alternative and is marked as the browser engine", async () => {
    const row = await runBrowserPrompt("letters", 1, BROWSER_RECOGNIZER_CONFIGS[0], {
      recognize: async () => ({
        alternatives: [
          { transcript: "me", confidence: 0.6 },
          { transcript: "bee", confidence: 0.3 },
        ],
        error: null,
        latencyMs: 900,
      }),
    });
    expect(row).toMatchObject({
      config: "browser-en-IN",
      engine: "browser",
      expected: "B",
      verdict: "accepted",
      heard: "bee",
      alternatives: "me (0.6) | bee (0.3)",
      latencyMs: 900,
    });
    const [header, line] = rowsToCsv([row]).split("\n");
    expect(header.endsWith(",engine,alternatives")).toBe(true);
    expect(line.endsWith(",browser,me (0.6) | bee (0.3)")).toBe(true);
  });

  const row = (over: Partial<SweepRow>): SweepRow =>
    ({
      round: "letters",
      index: 0,
      take: 1,
      config: "safe-default",
      expected: "A",
      heard: "A.",
      verdict: "accepted",
      engine: "whisper",
      latencyMs: 500,
      ...over,
    }) as SweepRow;

  it("Whisper-only, browser-only and either-accepts, each with its own false-accept rate", () => {
    const rows: SweepRow[] = [
      // Letters: Whisper gets 0 and 1; the browser gets 1 and 2.
      row({ index: 0 }),
      row({ index: 1, verdict: "wrong" }),
      row({ index: 2, verdict: "not_heard" }),
      row({ index: 3, verdict: "wrong" }),
      row({ index: 0, config: "browser-en-IN", engine: "browser", verdict: "wrong" }),
      row({ index: 1, config: "browser-en-IN", engine: "browser" }),
      row({ index: 2, config: "browser-en-IN", engine: "browser" }),
      row({ index: 3, config: "browser-en-IN", engine: "browser", verdict: "wrong" }),
      // Controls: the browser falsely accepts one of two silences.
      row({ round: "silence", index: 0, verdict: "not_heard" }),
      row({ round: "silence", index: 1, verdict: "not_heard" }),
      row({ round: "silence", index: 0, config: "browser-en-IN", engine: "browser", verdict: "accepted" }),
      row({ round: "silence", index: 1, config: "browser-en-IN", engine: "browser", verdict: "not_heard" }),
      // A Whisper prompt the browser never ran is left out of the pairing.
      row({ index: 9 }),
    ];
    const [whisper, browser, either] = combineEngines(rows, "safe-default", "browser-en-IN");
    expect(whisper).toMatchObject({ config: "whisper-only: safe-default", letters: 4, acceptedPct: 25, falseAcceptPct: 0 });
    expect(browser).toMatchObject({ config: "browser-only: browser-en-IN", letters: 4, acceptedPct: 50, falseAcceptPct: 50 });
    expect(either).toMatchObject({
      config: "either accepts: safe-default + browser-en-IN",
      letters: 4,
      acceptedPct: 75,
      falseAcceptPct: 50,
    });
  });
});
