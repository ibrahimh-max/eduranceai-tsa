import { describe, expect, it } from "vitest";
import {
  LISTEN_ISSUE_COPY,
  PRACTICE_COPY,
  WRONG_ANSWER_COPY,
  listenIssueFor,
  listenIssueForTranscription,
  practiceChoices,
} from "../src/modules/voiceTutor/listenIssue";
import { VOICE_FAILURE_CLASSES } from "../src/modules/voiceTutor/voiceErrors";

describe("M5 every failure class maps to one child-actionable problem", () => {
  it.each([
    ["permission_denied", "mic_blocked"],
    ["permission_timeout", "mic_blocked"],
    ["insecure_context", "mic_blocked"],
    ["no_device", "mic_blocked"],
    ["device_busy", "mic_blocked"],
    ["recorder_unsupported", "mic_blocked"],
    ["silence", "not_heard"],
    ["too_short", "not_heard"],
    ["no_speech", "not_heard"],
    ["not_heard", "not_heard"],
    ["network", "technical"],
    ["server_config", "technical"],
    ["provider_rejected", "technical"],
    ["provider_timeout", "technical"],
    ["recorder_error", "technical"],
    ["unknown", "technical"],
  ] as const)("%s -> %s", (failure, issue) => {
    expect(listenIssueFor(failure)).toBe(issue);
  });
  it("covers every class, and a wrong answer is never one of these screens", () => {
    for (const c of VOICE_FAILURE_CLASSES) expect(listenIssueFor(c)).toBeTruthy();
    expect(listenIssueForTranscription("empty_transcript")).toBe("not_heard");
    expect(listenIssueForTranscription("missing_configuration")).toBe("technical");
    expect(listenIssueForTranscription("timeout")).toBe("technical");
  });
});

describe("M5 wording is child-friendly", () => {
  const all = [
    ...Object.values(LISTEN_ISSUE_COPY).flatMap((c) => [c.bubble, c.spoken ?? ""]),
    WRONG_ANSWER_COPY,
    ...Object.values(PRACTICE_COPY),
  ];
  it("no developer words, no blame", () => {
    for (const line of all) {
      expect(line).not.toMatch(
        /speech check|transcri|error|failed|invalid|wrong answer|incorrect/i,
      );
      expect(line.length).toBeLessThanOrEqual(80);
    }
  });
  it("each problem has its own line", () => {
    const bubbles = Object.values(LISTEN_ISSUE_COPY).map((c) => c.bubble);
    // Every problem (mic blocked, not heard, too quiet, technical) and
    // "heard but wrong" has its own line.
    expect(new Set([...bubbles, WRONG_ANSWER_COPY]).size).toBe(bubbles.length + 1);
    expect(bubbles.length).toBe(4);
  });
});

describe("M5 tap practice choices", () => {
  const letters = Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ");
  it("three choices, the answer included once, neighbours from the same pool", () => {
    for (const l of letters) {
      const c = practiceChoices(l, letters);
      expect(c).toHaveLength(3);
      expect(c.filter((x) => x === l)).toHaveLength(1);
      expect(new Set(c).size).toBe(3);
    }
    expect(practiceChoices("7", ["5", "6", "7", "8", "9"]).sort()).toEqual(["6", "7", "8"]);
  });
  it("the answer is not always in the same place", () => {
    const positions = new Set(letters.map((l) => practiceChoices(l, letters).indexOf(l)));
    expect(positions.size).toBeGreaterThan(1);
  });
  it("is deterministic", () => {
    expect(practiceChoices("K", letters)).toEqual(practiceChoices("K", letters));
  });
});

describe("S3 guard category maps to 'not heard' everywhere", () => {
  it("failure class, listen issue and telemetry", async () => {
    const { classifyTranscriptionCategory } = await import("../src/modules/voiceTutor/voiceErrors");
    const { buildVoiceAttemptTelemetry } = await import("../src/modules/voiceTutor/voiceTelemetry");
    expect(classifyTranscriptionCategory("no_speech_guard")).toBe("not_heard");
    expect(listenIssueForTranscription("no_speech_guard")).toBe("not_heard");
    const t = buildVoiceAttemptTelemetry({
      itemId: "letter-a",
      expectedAnswer: "A",
      capture: null,
      transcription: {
        transcript: null,
        errorCategory: "no_speech_guard",
        diagnostics: {
          providerStatus: 200,
          providerLatencyMs: 300,
          audioBytes: 1,
          mimeReceived: "audio/wav",
          extensionSent: "wav",
          providerError: null,
          noSpeechProb: 0.82,
          avgLogprob: -1.5,
          segmentCount: 1,
          retryCount: 1,
          guardedTranscript: "Okay.",
        },
      },
    });
    expect(t).toMatchObject({
      failureClass: "not_heard",
      rawTranscript: "Okay.",
      retryCount: 1,
      failureDetail: "no_speech_guard",
    });
  });
});
