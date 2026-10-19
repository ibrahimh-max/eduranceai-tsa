import { describe, expect, it } from "vitest";
import {
  FILLER_PHRASES,
  HEARD_THRESHOLDS,
  assessHeard,
  fillerIn,
  heardSignalsFrom,
  weakSignals,
} from "../src/modules/voiceTutor/heardCheck";
import { evaluateSpeech } from "../src/modules/reading/speechEvidence";
import { evaluateMathSpeech } from "../src/modules/math/speechEvidence";
import { getReadingItemById } from "../src/modules/reading";
import { getMathItems } from "../src/modules/math";
import { buildVoiceAttemptTelemetry } from "../src/modules/voiceTutor/voiceTelemetry";
import { VOICE_FAILURE_CLASSES } from "../src/modules/voiceTutor/voiceErrors";

const letter = (l: string) => getReadingItemById(`letter-${l}`)!;
const number = (id: string) => getMathItems().find((i) => i.id === id)!;

// What production returned (2026-10): Whisper on silence / quiet speech.
const WEAK = { noSpeechProb: 0.72, avgLogprob: -1.31 } as const;
const STRONG = {
  noSpeechProb: 0.01,
  avgLogprob: -0.18,
  peakRms: 0.12,
  durationMs: 1600,
  voicedMs: 600,
} as const;

describe("M1 — the production failures are 'not heard', not 'wrong'", () => {
  it('child said "A", Whisper returned "Thank you."', () => {
    expect(evaluateSpeech(letter("a"), "Thank you.", WEAK)).toMatchObject({
      kind: "not_heard",
      filler: "thank you",
    });
  });
  it('child said a wrong letter on purpose, Whisper returned "Okay."', () => {
    expect(evaluateSpeech(letter("a"), "Okay.", WEAK).kind).toBe("not_heard");
  });
  it('child stayed silent, Whisper returned "Yes." on a quiet recording', () => {
    expect(evaluateSpeech(letter("a"), "Yes.", { peakRms: 0.006 }).kind).toBe("not_heard");
  });
  it("a real wrong answer is still wrong: 'see' for B", () => {
    expect(evaluateSpeech(letter("b"), "see", STRONG)).toMatchObject({
      kind: "incorrect",
      match: "no_match",
    });
    // Even on a weak recording: 'see' is a word, not a filler.
    expect(evaluateSpeech(letter("b"), "See.", WEAK).kind).toBe("incorrect");
  });
  it("a real right answer is still right", () => {
    expect(evaluateSpeech(letter("a"), "A.", WEAK)).toMatchObject({ kind: "success" });
    expect(evaluateSpeech(letter("b"), "bee", STRONG)).toMatchObject({ kind: "success" });
  });
  it("empty / punctuation-only stays a neutral technical failure", () => {
    for (const t of [null, "", "  ", "...", "?!"]) {
      expect(evaluateSpeech(letter("a"), t, WEAK).kind).toBe("technical_failure");
    }
  });
  it("Math: 'Thank you.' for 7 is not heard; 'eight' for 7 is wrong", () => {
    const seven = number("number-7-recognize");
    expect(evaluateMathSpeech(seven, "Thank you.", WEAK).kind).toBe("not_heard");
    expect(evaluateMathSpeech(seven, "eight", WEAK).kind).toBe("incorrect");
    expect(evaluateMathSpeech(seven, "seven", WEAK).kind).toBe("success");
  });
});

describe("filler detection", () => {
  it.each(FILLER_PHRASES.map((p) => [p]))("%s is a filler", (phrase) => {
    expect(fillerIn(phrase)).toBe(phrase);
  });
  it("ignores case, punctuation and repetition", () => {
    expect(fillerIn("Thank you.")).toBe("thank you");
    expect(fillerIn("THANK YOU!!")).toBe("thank you");
    expect(fillerIn("Okay, okay.")).toBe("okay okay");
    expect(fillerIn("Thank you. Thank you.")).toBe("thank you thank you");
    expect(fillerIn(" you ")).toBe("you");
  });
  it("is a whole-transcript match, never a substring", () => {
    for (const t of ["thank you for the cake", "you are", "okay b", "yes c", "a", "bee", "oh"]) {
      expect(fillerIn(t)).toBeNull();
    }
  });
});

describe("weak-signal conditions (each one alone is enough for a filler)", () => {
  const t = HEARD_THRESHOLDS;
  it("Whisper's own reference rule: no_speech_prob > 0.6 AND avg_logprob < -1.0", () => {
    expect(weakSignals({ noSpeechProb: 0.61, avgLogprob: -1.01 })).toContain("whisper_no_speech");
    // Boundary values are not past the threshold.
    expect(weakSignals({ noSpeechProb: 0.6, avgLogprob: -1.01 })).not.toContain(
      "whisper_no_speech",
    );
    expect(weakSignals({ noSpeechProb: 0.61, avgLogprob: -1.0 })).not.toContain(
      "whisper_no_speech",
    );
  });
  it.each([
    [{ noSpeechProb: t.noSpeechProbHigh }, "no_speech_prob_high"],
    [{ avgLogprob: t.avgLogprobLow }, "avg_logprob_low"],
    [{ peakRms: t.weakPeakRms - 0.001 }, "quiet_recording"],
    [{ durationMs: t.shortClipMs - 1 }, "short_clip"],
    [{ voicedMs: t.shortVoicedMs - 1 }, "short_voiced"],
  ])("%j -> %s", (signals, expected) => {
    expect(weakSignals(signals)).toEqual(expect.arrayContaining([expected]));
    expect(evaluateSpeech(letter("a"), "Thank you.", signals).kind).toBe("not_heard");
  });
  it("a strong, clean recording has no weak signals", () => {
    expect(weakSignals(STRONG)).toEqual([]);
  });
  it("unknown inputs are not counted as weak", () => {
    expect(weakSignals({})).toEqual([]);
    expect(weakSignals({ noSpeechProb: null, avgLogprob: null, peakRms: null })).toEqual([]);
  });
});

describe("a filler on a STRONG recording is left to the matcher", () => {
  it('"you" said clearly for the letter U is the right answer', () => {
    expect(evaluateSpeech(letter("u"), "You.", STRONG)).toMatchObject({ kind: "success" });
  });
  it('"you" on a weak recording for U is not heard (retry, no pass on doubtful evidence)', () => {
    expect(evaluateSpeech(letter("u"), "you", WEAK).kind).toBe("not_heard");
  });
  it('"Thank you" said clearly for A is scored by the matcher (wrong)', () => {
    expect(evaluateSpeech(letter("a"), "Thank you.", STRONG).kind).toBe("incorrect");
  });
  it("without any signals the verdict is unchanged from before M1", () => {
    expect(evaluateSpeech(letter("a"), "Thank you.").kind).toBe("incorrect");
    expect(assessHeard("Thank you.").heard).toBe(true);
  });
});

describe("signals come from what the recorder and server already report", () => {
  it("uses the analyser level only when the analyser actually ran", () => {
    const s = heardSignalsFrom({
      clip: { durationMs: 4500, signalPeakRms: 0.004 },
      capture: { audibleFrames: 3, signalAnalysis: "detected" },
      diagnostics: { noSpeechProb: 0.2, avgLogprob: -0.4 },
    });
    expect(s).toEqual({
      noSpeechProb: 0.2,
      avgLogprob: -0.4,
      peakRms: 0.004,
      durationMs: 4500,
      voicedMs: 90,
    });
    const unanalysed = heardSignalsFrom({
      clip: { durationMs: 4500, signalPeakRms: 0 },
      capture: { audibleFrames: 0, signalAnalysis: "unavailable" },
    });
    expect(unanalysed.peakRms).toBeNull();
    expect(unanalysed.voicedMs).toBeNull();
  });
});

describe("telemetry records not_heard", () => {
  it("is a named failure class, with the filler and the weak signals", () => {
    expect(VOICE_FAILURE_CLASSES).toContain("not_heard");
    const t = buildVoiceAttemptTelemetry({
      itemId: "letter-a",
      expectedAnswer: "A",
      capture: null,
      transcription: {
        transcript: "Thank you.",
        errorCategory: null,
        diagnostics: {
          providerStatus: 200,
          providerLatencyMs: 300,
          audioBytes: 9000,
          mimeReceived: "audio/mp4",
          extensionSent: "m4a",
          providerError: null,
          noSpeechProb: 0.72,
          avgLogprob: -1.31,
          segmentCount: 1,
        },
      },
      matched: false,
      notHeard: { filler: "thank you", weakSignals: ["whisper_no_speech", "no_speech_prob_high"] },
    });
    expect(t).toMatchObject({
      outcome: "failure",
      stage: "match",
      failureClass: "not_heard",
      matched: null,
      rawTranscript: "Thank you.",
      noSpeechProb: 0.72,
      avgLogprob: -1.31,
    });
    expect(t.failureDetail).toBe("filler:thank you;weak:whisper_no_speech,no_speech_prob_high");
  });
});

describe("diagnostics panel shows expected, heard and the signals per attempt", () => {
  it("prints them in plain text", async () => {
    const { describeAttemptEntry } = await import("../src/modules/voiceTutor/telemetryStatus");
    expect(
      describeAttemptEntry({
        at: "2026-10-19T10:00:00.000Z",
        itemId: "letter-a",
        outcome: "failure",
        failureClass: "not_heard",
        result: "inserted (HTTP 201)",
        expected: "A",
        heard: "Thank you.",
        noSpeechProb: 0.72,
        avgLogprob: -1.31,
        peakRms: 0.0121,
        durationMs: 4500,
      }),
    ).toBe(
      'letter-a: failure (not_heard) - inserted (HTTP 201) | expected "A", heard "Thank you." | no_speech 0.72, logprob -1.31, peak RMS 0.0121, 4500 ms',
    );
  });
});
