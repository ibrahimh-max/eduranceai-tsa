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

  it("requests verbose_json and records the worst segment's no-speech probability and logprob", async () => {
    // Below the S3 guard (no_speech > 0.6 or logprob < -1.2), so the transcript
    // passes through; the guard itself is tested in "S3: server hallucination guard".
    const fetchMock = groq({
      text: " A. ",
      segments: [
        { no_speech_prob: 0.12, avg_logprob: -0.3 },
        { no_speech_prob: 0.41, avg_logprob: -0.9 },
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
      noSpeechProb: 0.41,
      avgLogprob: -0.9,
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

describe("S3: server hallucination guard", () => {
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
  const reply = (text: string, segments: unknown[]) =>
    vi.fn(
      async () =>
        new Response(JSON.stringify({ text, segments }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );

  it.each([
    [0.7, -0.3, "no_speech_guard"],
    [0.2, -1.3, "no_speech_guard"],
    [0.6, -0.3, null], // not ABOVE 0.6
    [0.2, -1.2, null], // not BELOW -1.2
  ])("no_speech %s, logprob %s -> %s", async (nsp, alp, category) => {
    vi.stubGlobal("fetch", reply("Thank you.", [{ no_speech_prob: nsp, avg_logprob: alp }]));
    const result = await runTranscription({ audioBase64: AUDIO, mimeType: "audio/wav" });
    expect(result.errorCategory).toBe(category);
    if (category) {
      expect(result.transcript).toBeNull();
      expect(result.diagnostics?.guardedTranscript).toBe("Thank you.");
    } else {
      expect(result.transcript).toBe("Thank you.");
    }
  });

  it("thresholds are configurable per request (bounded)", async () => {
    vi.stubGlobal("fetch", reply("A.", [{ no_speech_prob: 0.45, avg_logprob: -0.3 }]));
    const strict = await runTranscription({
      audioBase64: AUDIO,
      mimeType: "audio/wav",
      guard: { maxNoSpeechProb: 0.4, minAvgLogprob: -1.2 },
    });
    expect(strict.errorCategory).toBe("no_speech_guard");
  });

  it("does NOT catch a confident echo (that is detectEcho's job)", async () => {
    vi.stubGlobal(
      "fetch",
      reply("A. B. C. The letter D.", [{ no_speech_prob: 0, avg_logprob: -0.29 }]),
    );
    const result = await runTranscription({ audioBase64: AUDIO, mimeType: "audio/wav" });
    expect(result.errorCategory).toBeNull();
    expect(result.transcript).toBe("A. B. C. The letter D.");
  });

  it("the guarded words are returned for telemetry but never logged", async () => {
    vi.stubGlobal(
      "fetch",
      reply("secret guarded words", [{ no_speech_prob: 0.9, avg_logprob: -2 }]),
    );
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await runTranscription({ audioBase64: AUDIO, mimeType: "audio/wav" });
    expect(log.mock.calls.flat().join(" ")).not.toContain("secret guarded words");
    expect(log.mock.calls.flat().join(" ")).toContain("no_speech_guard");
  });
});

describe("S3: one retry inside the time budget", () => {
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
  // Small budgets so the tests run on real timers in well under a second.
  const LIMITS = {
    totalBudgetMs: 400,
    firstAttemptMs: 150,
    minAttemptMs: 60,
    backoffMs: 20,
    maxRateLimitBackoffMs: 60,
  };
  const ok = () =>
    new Response(
      JSON.stringify({ text: "A.", segments: [{ no_speech_prob: 0.01, avg_logprob: -0.2 }] }),
      {
        status: 200,
        headers: { "content-type": "application/json" },
      },
    );
  const status = (code: number, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify({ error: { code: `e${code}` } }), { status: code, headers });
  /** A provider that never answers: rejects when the request's signal aborts. */
  const hang = (_url: string, init: { signal: AbortSignal }) =>
    new Promise<Response>((_, reject) => {
      init.signal.addEventListener("abort", () =>
        reject(Object.assign(new Error("timed out"), { name: "TimeoutError" })),
      );
    });
  const call = () => runTranscription({ audioBase64: AUDIO, mimeType: "audio/wav" }, LIMITS);

  it.each([
    ["503", () => status(503)],
    ["500", () => status(500)],
    ["429", () => status(429, { "retry-after": "0" })],
  ])("%s then success: one retry, one result", async (_name, first) => {
    const fetchMock = vi.fn().mockResolvedValueOnce(first()).mockResolvedValueOnce(ok());
    vi.stubGlobal("fetch", fetchMock);
    const result = await call();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ transcript: "A.", errorCategory: null });
    expect(result.diagnostics).toMatchObject({ retryCount: 1, providerStatus: 200 });
  });

  it("a slow provider: the first attempt times out, the retry answers", async () => {
    const fetchMock = vi.fn().mockImplementationOnce(hang).mockResolvedValueOnce(ok());
    vi.stubGlobal("fetch", fetchMock);
    const started = Date.now();
    const result = await call();
    expect(result).toMatchObject({ transcript: "A.", errorCategory: null });
    expect(result.diagnostics?.retryCount).toBe(1);
    expect(Date.now() - started).toBeLessThan(LIMITS.totalBudgetMs + 100);
  });

  it("a dropped connection is retried once", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValueOnce(ok());
    vi.stubGlobal("fetch", fetchMock);
    expect((await call()).transcript).toBe("A.");
  });

  it("never more than one retry, and the whole thing stays inside the budget", async () => {
    const fetchMock = vi.fn().mockImplementation(hang);
    vi.stubGlobal("fetch", fetchMock);
    const started = Date.now();
    const result = await call();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ transcript: null, errorCategory: "timeout" });
    expect(result.diagnostics?.retryCount).toBe(1);
    expect(Date.now() - started).toBeLessThan(LIMITS.totalBudgetMs + 100);
  });

  it("two 503s: one retry, then the friendly technical-error category", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => status(503));
    vi.stubGlobal("fetch", fetchMock);
    const result = await call();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ errorCategory: "upstream_rejected" });
  });

  it("a 4xx (bad key or format) is not retried", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => status(401));
    vi.stubGlobal("fetch", fetchMock);
    const result = await call();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.diagnostics).toMatchObject({ retryCount: 0, providerStatus: 401 });
  });

  it("the production budget is ~8 s with at most one retry", async () => {
    const { STT_RETRY } = await import("../src/lib/readingSpeech.functions");
    expect(STT_RETRY.totalBudgetMs).toBe(8000);
    expect(STT_RETRY.firstAttemptMs).toBeLessThan(STT_RETRY.totalBudgetMs);
  });
});
