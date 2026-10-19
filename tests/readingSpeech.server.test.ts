import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runTranscription } from "../src/lib/readingSpeech.functions";

const KEY = "gsk_TEST_SECRET_DO_NOT_LOG";
const AUDIO = Buffer.from("not-really-audio").toString("base64");

const call = () => runTranscription({ audioBase64: AUDIO, mimeType: "audio/mp4" });

function groq(body: unknown, status = 200) {
  return vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    }),
  );
}

describe("transcribeReadingAttempt — server diagnostics", () => {
  let log: ReturnType<typeof vi.spyOn>;
  let err: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    log = vi.spyOn(console, "log").mockImplementation(() => {});
    err = vi.spyOn(console, "error").mockImplementation(() => {});
    process.env.GROQ_API_KEY = KEY;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete process.env.GROQ_API_KEY;
  });
  const logged = () => [...log.mock.calls, ...err.mock.calls].flat().join("\n");

  it("requests verbose_json and records the no-speech probability, never acting on it", async () => {
    const fetchMock = groq({
      text: " A. ",
      segments: [
        { no_speech_prob: 0.12, avg_logprob: -0.3 },
        { no_speech_prob: 0.71, avg_logprob: -1.4 },
      ],
    });
    vi.stubGlobal("fetch", fetchMock);
    const result = await call();

    const form = fetchMock.mock.calls[0][1].body as FormData;
    expect(form.get("response_format")).toBe("verbose_json");
    expect((form.get("file") as File).name).toBe("attempt.m4a");

    // Same transcript and category as with plain json — the new field changes nothing.
    expect(result.transcript).toBe("A.");
    expect(result.errorCategory).toBeNull();
    expect(result.diagnostics).toMatchObject({
      providerStatus: 200,
      noSpeechProb: 0.71,
      avgLogprob: -1.4,
      segmentCount: 2,
      mimeReceived: "audio/mp4",
      extensionSent: "m4a",
    });
    expect(err).not.toHaveBeenCalled();
  });

  it("tolerates a body with no segments", async () => {
    vi.stubGlobal("fetch", groq({ text: "B" }));
    const result = await call();
    expect(result.transcript).toBe("B");
    expect(result.diagnostics).toMatchObject({
      noSpeechProb: null,
      avgLogprob: null,
      segmentCount: null,
    });
  });

  it("logs the HTTP status and category when the provider rejects", async () => {
    vi.stubGlobal(
      "fetch",
      groq({ error: { type: "invalid_request_error", code: "rate_limit_exceeded" } }, 429),
    );
    const result = await call();
    expect(result).toMatchObject({ transcript: null, errorCategory: "upstream_rejected" });
    expect(result.diagnostics).toMatchObject({
      providerStatus: 429,
      providerError: "rate_limit_exceeded",
    });
    const line = String(err.mock.calls[0][1]);
    expect(err.mock.calls[0][0]).toBe("[voice-stt-failure]");
    expect(JSON.parse(line)).toMatchObject({
      ok: false,
      category: "upstream_rejected",
      httpStatus: 429,
      providerError: "rate_limit_exceeded",
    });
  });

  it("logs a failure with no status when there is no key", async () => {
    delete process.env.GROQ_API_KEY;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const result = await call();
    expect(result.errorCategory).toBe("missing_configuration");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(JSON.parse(String(err.mock.calls[0][1]))).toMatchObject({
      ok: false,
      category: "missing_configuration",
      httpStatus: null,
    });
  });

  it("logs a failure for an empty transcript, a timeout, and a network error", async () => {
    vi.stubGlobal("fetch", groq({ text: "   ", segments: [{ no_speech_prob: 0.95 }] }));
    expect((await call()).errorCategory).toBe("empty_transcript");
    expect(JSON.parse(String(err.mock.calls.at(-1)![1]))).toMatchObject({
      category: "empty_transcript",
      httpStatus: 200,
      noSpeechProb: 0.95,
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(Object.assign(new Error("t"), { name: "TimeoutError" })),
    );
    expect((await call()).errorCategory).toBe("timeout");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    expect((await call()).errorCategory).toBe("request_failed");
    expect(err).toHaveBeenCalledTimes(3);
  });

  it("never writes the key, the audio or the transcript text to the logs", async () => {
    vi.stubGlobal("fetch", groq({ text: "secret words spoken", segments: [] }));
    await call();
    vi.stubGlobal("fetch", groq({ error: { code: "invalid_api_key" } }, 401));
    await call();
    const everything = logged();
    expect(everything).not.toContain(KEY);
    expect(everything).not.toContain(AUDIO);
    expect(everything).not.toContain("secret words spoken");
    expect(everything).toContain("invalid_api_key");
  });
});

describe("M2: what we send to Whisper", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    process.env.GROQ_API_KEY = KEY;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete process.env.GROQ_API_KEY;
  });
  const fresh = () =>
    vi.fn(
      async () =>
        new Response(JSON.stringify({ text: "A", segments: [] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
  const formOf = (fetchMock: ReturnType<typeof fresh>, call = 0) =>
    (fetchMock.mock.calls[call] as unknown as [string, { body: FormData }])[1].body;

  it("sends this attempt's hint as `prompt`, temperature 0 and language en", async () => {
    const fetchMock = fresh();
    vi.stubGlobal("fetch", fetchMock);
    await runTranscription({
      audioBase64: AUDIO,
      mimeType: "audio/mp4",
      hint: "A. B. C. The letter A.",
    });
    const form = formOf(fetchMock);
    expect(form.get("prompt")).toBe("A. B. C. The letter A.");
    expect(form.get("temperature")).toBe("0");
    expect(form.get("language")).toBe("en");
  });

  it("sends no prompt when the item has no hint", async () => {
    const fetchMock = fresh();
    vi.stubGlobal("fetch", fetchMock);
    await runTranscription({ audioBase64: AUDIO, mimeType: "audio/mp4" });
    expect(formOf(fetchMock).has("prompt")).toBe(false);
    expect(formOf(fetchMock).get("temperature")).toBe("0");
  });

  it("one request's hint never reaches the next request", async () => {
    const fetchMock = fresh();
    vi.stubGlobal("fetch", fetchMock);
    await runTranscription({ audioBase64: AUDIO, mimeType: "audio/mp4", hint: "The letter A." });
    await runTranscription({ audioBase64: AUDIO, mimeType: "audio/mp4", hint: "The number 7." });
    await runTranscription({ audioBase64: AUDIO, mimeType: "audio/mp4" });
    expect(formOf(fetchMock, 0).getAll("prompt")).toEqual(["The letter A."]);
    expect(formOf(fetchMock, 1).getAll("prompt")).toEqual(["The number 7."]);
    expect(formOf(fetchMock, 2).getAll("prompt")).toEqual([]);
  });

  it("treats the hint as untrusted: control characters out, length capped", async () => {
    const fetchMock = fresh();
    vi.stubGlobal("fetch", fetchMock);
    await runTranscription({
      audioBase64: AUDIO,
      mimeType: "audio/mp4",
      hint: `The letter A.\n\u0000${"x".repeat(400)}`,
    });
    const prompt = String(formOf(fetchMock).get("prompt"));
    expect(prompt.startsWith("The letter A. ")).toBe(true);
    expect(prompt).not.toMatch(/[\u0000-\u001f]/);
    expect(prompt.length).toBeLessThanOrEqual(120);
  });

  it("the prompt is never logged", async () => {
    const fetchMock = fresh();
    vi.stubGlobal("fetch", fetchMock);
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await runTranscription({ audioBase64: AUDIO, mimeType: "audio/mp4", hint: "The letter Q." });
    expect(log.mock.calls.flat().join(" ")).not.toContain("The letter Q.");
  });
});
