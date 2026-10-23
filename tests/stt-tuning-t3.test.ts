// T3: the padded retry is on by default: one retry, only on an empty
// transcript from a clearly audible clip, only if the budget allows.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runTranscription } from "../src/lib/readingSpeech.functions";
import { readSttSettings } from "../src/lib/stt/settings";
import { buildVoiceAttemptTelemetry } from "../src/modules/voiceTutor/voiceTelemetry";

const DG_KEY = "0123456789abcdef0123456789abcdef01234567";
function wav(ms: number, amp: number): string {
  const n = Math.round((16000 * ms) / 1000);
  const b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24);
  b.writeUInt32LE(32000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(amp * 32767 * Math.sin((2 * Math.PI * 220 * i) / 16000)), 44 + i * 2);
  return b.toString("base64");
}
const listen = (transcript: string) =>
  new Response(JSON.stringify({ results: { channels: [{ alternatives: [{ transcript, confidence: 0.9 }] }] } }), { status: 200 });
const call = (signalPeakRms: number, limits?: Parameters<typeof runTranscription>[1]) =>
  runTranscription({ audioBase64: wav(500, 0.3), mimeType: "audio/wav", itemKind: "letter", signalPeakRms } as never, limits);

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  process.env.DEEPGRAM_API_KEY = DG_KEY;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.DEEPGRAM_API_KEY;
  delete process.env.DEEPGRAM_RETRY_EMPTY_PADDED;
});

describe("T3 padded retry: on by default", () => {
  it("defaults on; DEEPGRAM_RETRY_EMPTY_PADDED=false turns it off", () => {
    expect(readSttSettings({}).deepgram.retryEmptyPadded).toBe(true);
    expect(readSttSettings({ DEEPGRAM_RETRY_EMPTY_PADDED: "false" }).deepgram.retryEmptyPadded).toBe(false);
  });

  it("an empty transcript on a strong clip: exactly one padded retry; its transcript is used", async () => {
    const replies = [listen(""), listen("ay")];
    const fetchMock = vi.fn().mockImplementation(async () => replies.shift()!);
    vi.stubGlobal("fetch", fetchMock);
    const r = await call(0.2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [first, second] = fetchMock.mock.calls.map(([, init]) => Buffer.from(init.body as Uint8Array).length);
    expect(second - first).toBe(2 * 6400 * 2); // ~400 ms of silence each side
    expect(r).toMatchObject({ transcript: "ay", errorCategory: null, diagnostics: { emptyOnStrongSignal: true, paddedRetry: "transcript" } });
  });

  it("one retry only: still empty -> not heard, no third call", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => listen(""));
    vi.stubGlobal("fetch", fetchMock);
    const r = await call(0.2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(r).toMatchObject({ errorCategory: "empty_transcript", diagnostics: { paddedRetry: "empty" } });
  });

  it("only on empty-on-strong-signal: a weak clip, or any transcript, is never retried", async () => {
    let fetchMock = vi.fn().mockImplementation(async () => listen(""));
    vi.stubGlobal("fetch", fetchMock);
    expect((await call(0.004)).diagnostics).toMatchObject({ emptyOnStrongSignal: false, paddedRetry: null });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fetchMock = vi.fn().mockImplementation(async () => listen("ee"));
    vi.stubGlobal("fetch", fetchMock);
    expect((await call(0.2)).diagnostics!.paddedRetry).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("only if time remains: a slow first answer leaves no budget, so the retry is skipped (not run)", async () => {
    const limits = { totalBudgetMs: 300, firstAttemptMs: 300, minAttemptMs: 200, backoffMs: 20, maxRateLimitBackoffMs: 60 };
    const fetchMock = vi.fn().mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 150));
      return listen("");
    });
    vi.stubGlobal("fetch", fetchMock);
    const r = await call(0.2, limits);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(r.diagnostics).toMatchObject({ emptyOnStrongSignal: true, paddedRetry: "skipped" });
  });

  it("off: no retry", async () => {
    process.env.DEEPGRAM_RETRY_EMPTY_PADDED = "false";
    const fetchMock = vi.fn().mockImplementation(async () => listen(""));
    vi.stubGlobal("fetch", fetchMock);
    expect((await call(0.2)).diagnostics!.paddedRetry).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("T3 telemetry: paddedRetryUsed and paddedRetryResult", () => {
  const t = (paddedRetry: string | null) =>
    buildVoiceAttemptTelemetry({
      itemId: "letter-a",
      expectedAnswer: "A",
      capture: null,
      transcription: { transcript: null, errorCategory: "empty_transcript", diagnostics: { paddedRetry } as never },
    });
  it.each([
    ["transcript", true],
    ["empty", true],
    ["failed", true],
    ["skipped", false],
    [null, false],
  ])("%s -> used %s", (result, used) => {
    expect(t(result)).toMatchObject({ paddedRetryUsed: used, paddedRetryResult: result });
  });
  it("no diagnostics at all: unknown", () => {
    const none = buildVoiceAttemptTelemetry({ itemId: "letter-a", expectedAnswer: "A", capture: null, transcription: null });
    expect(none).toMatchObject({ paddedRetryUsed: null, paddedRetryResult: null });
  });
});
