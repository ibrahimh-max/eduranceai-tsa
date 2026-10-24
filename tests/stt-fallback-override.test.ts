import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseTranscriptionInput, runTranscription } from "../src/lib/readingSpeech.functions";
import { applyOverride, readSttSettings, resolveFallback } from "../src/lib/stt/settings";

const DG_KEY = "0123456789abcdef0123456789abcdef01234567";
const GROQ_KEY = "gsk_TEST_GROQ_SECRET_DO_NOT_LOG";
const LIMITS = { totalBudgetMs: 800, firstAttemptMs: 300, minAttemptMs: 60, backoffMs: 20, maxRateLimitBackoffMs: 60 };

function wav(ms: number, amp: number): Buffer {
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
  return b;
}
const LOUD = wav(400, 0.3);
const call = (extra: Record<string, unknown> = {}, limits = LIMITS) =>
  runTranscription(
    { audioBase64: LOUD.toString("base64"), mimeType: "audio/wav", itemKind: "letter", signalPeakRms: 0.2, ...extra } as never,
    limits,
  );

const isDeepgram = (url: unknown) => String(url).startsWith("https://api.deepgram.com/");
const isGroq = (url: unknown) => String(url).startsWith("https://api.groq.com/");
const listen = (transcript: string) =>
  new Response(JSON.stringify({ results: { channels: [{ alternatives: [{ transcript, confidence: 0.9, words: [] }] }] } }), { status: 200 });
const dgError = (status: number) => new Response(JSON.stringify({ err_code: `E${status}`, err_msg: "no" }), { status });
const groqText = (text: string) => new Response(JSON.stringify({ text, segments: [{ no_speech_prob: 0.01, avg_logprob: -0.2 }] }), { status: 200 });
const hang = (_url: string, init: { signal: AbortSignal }) =>
  new Promise<Response>((_, reject) => {
    init.signal.addEventListener("abort", () => reject(Object.assign(new Error("t"), { name: "TimeoutError" })));
  });

/** A fetch that answers Deepgram with `dg` and Groq with `groq`. */
function providers(dg: (url: string, init: RequestInit) => Promise<Response>, groq = async () => groqText("B.")) {
  const fn = vi.fn(async (url: string, init: RequestInit) => (isDeepgram(url) ? dg(url, init) : isGroq(url) ? groq() : new Response("", { status: 404 })));
  vi.stubGlobal("fetch", fn);
  return {
    fn,
    dgCalls: () => fn.mock.calls.filter(([u]) => isDeepgram(u)),
    groqCalls: () => fn.mock.calls.filter(([u]) => isGroq(u)),
  };
}

const ENV_KEYS = ["DEEPGRAM_API_KEY", "GROQ_API_KEY", "STT_PROVIDER", "STT_FALLBACK", "DEEPGRAM_MODEL", "DEEPGRAM_BOOSTING", "DEEPGRAM_RETRY_EMPTY_PADDED", "STT_ALLOW_OVERRIDE"];
let log: ReturnType<typeof vi.spyOn>;
let err: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  log = vi.spyOn(console, "log").mockImplementation(() => {});
  err = vi.spyOn(console, "error").mockImplementation(() => {});
  for (const k of ENV_KEYS) delete process.env[k];
  process.env.DEEPGRAM_API_KEY = DG_KEY;
  process.env.GROQ_API_KEY = GROQ_KEY;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const k of ENV_KEYS) delete process.env[k];
});

describe("G2 fallback settings", () => {
  it("Groq behind Deepgram when GROQ_API_KEY exists; never itself; STT_FALLBACK=none turns it off", () => {
    expect(resolveFallback({ GROQ_API_KEY: "g" }, "deepgram")).toBe("groq");
    expect(resolveFallback({}, "deepgram")).toBeNull();
    expect(resolveFallback({ GROQ_API_KEY: "g", STT_FALLBACK: "none" }, "deepgram")).toBeNull();
    expect(resolveFallback({ GROQ_API_KEY: "g" }, "groq")).toBeNull();
    expect(resolveFallback({ DEEPGRAM_API_KEY: "d", STT_FALLBACK: "deepgram" }, "groq")).toBe("deepgram");
    expect(resolveFallback({ STT_FALLBACK: "groq" }, "deepgram")).toBeNull(); // no key, no fallback
  });
});

describe("G2 fallback to Groq: once, only after a technical failure", () => {
  it.each([
    ["401", async () => dgError(401), "deepgram:upstream_rejected:401"],
    ["402", async () => dgError(402), "deepgram:upstream_rejected:402"],
    ["429 twice", async () => dgError(429), "deepgram:upstream_rejected:429"],
    ["503 twice", async () => dgError(503), "deepgram:upstream_rejected:503"],
    ["network", async () => Promise.reject(new TypeError("fetch failed")), "deepgram:request_failed:-"],
  ])("Deepgram %s -> Groq answers, fallbackUsed recorded", async (_name, dg, from) => {
    const p = providers(dg as never);
    const result = await call();
    expect(result).toMatchObject({ transcript: "B.", errorCategory: null });
    expect(result.diagnostics).toMatchObject({ provider: "groq", fallbackUsed: true, fallbackFrom: from });
    expect(p.groqCalls()).toHaveLength(1);
    expect(p.groqCalls()[0][1].headers).toEqual({ Authorization: `Bearer ${GROQ_KEY}` });
  });

  it("a Deepgram timeout still falls back, all inside the budget", async () => {
    const p = providers(hang as never);
    const started = Date.now();
    const result = await call();
    expect(Date.now() - started).toBeLessThan(LIMITS.totalBudgetMs + 200);
    expect(result.diagnostics).toMatchObject({ provider: "groq", fallbackUsed: true, fallbackFrom: "deepgram:timeout:-" });
    expect(p.groqCalls()).toHaveLength(1);
  });

  it.each([
    ["an empty transcript", async () => listen("")],
    ["a wrong answer", async () => listen("two")],
    ["a right answer", async () => listen("bee")],
    ["403 (not in the fallback list)", async () => dgError(403)],
    ["400 bad request", async () => dgError(400)],
  ])("never for %s", async (_name, dg) => {
    const p = providers(dg as never);
    const result = await call();
    expect(p.groqCalls()).toHaveLength(0);
    expect(result.diagnostics).toMatchObject({ provider: "deepgram", fallbackUsed: false, fallbackFrom: null });
  });

  it("no Groq key, or STT_FALLBACK=none: Deepgram's failure is returned", async () => {
    delete process.env.GROQ_API_KEY;
    let p = providers(async () => dgError(401));
    expect((await call()).diagnostics).toMatchObject({ provider: "deepgram", providerStatus: 401, fallbackUsed: false });
    expect(p.groqCalls()).toHaveLength(0);
    process.env.GROQ_API_KEY = GROQ_KEY;
    process.env.STT_FALLBACK = "none";
    p = providers(async () => dgError(401));
    expect((await call()).diagnostics!.fallbackUsed).toBe(false);
    expect(p.groqCalls()).toHaveLength(0);
  });

  it("Deepgram selected but its key missing: Groq is used, and that is recorded", async () => {
    delete process.env.DEEPGRAM_API_KEY;
    process.env.STT_PROVIDER = "deepgram";
    const p = providers(async () => listen("never"));
    const result = await call();
    expect(p.dgCalls()).toHaveLength(0);
    expect(result.diagnostics).toMatchObject({ provider: "groq", fallbackUsed: true, fallbackFrom: "deepgram:missing_configuration:-" });
  });

  it("used once only: if Groq fails too, that failure is returned (no third call)", async () => {
    const p = providers(async () => dgError(401), async () => new Response(JSON.stringify({ error: { code: "invalid_api_key" } }), { status: 401 }));
    const result = await call();
    expect(p.dgCalls()).toHaveLength(1);
    expect(p.groqCalls()).toHaveLength(1);
    expect(result).toMatchObject({ errorCategory: "upstream_rejected" });
    expect(result.diagnostics).toMatchObject({ provider: "groq", providerStatus: 401, fallbackUsed: true });
  });

  it("one log line for the whole attempt, with the fallback recorded; no key anywhere", async () => {
    providers(async () => dgError(401));
    const result = await call();
    expect(log).toHaveBeenCalledTimes(1);
    expect(err).not.toHaveBeenCalled();
    const line = JSON.parse(String(log.mock.calls[0][1]));
    expect(line).toMatchObject({ ok: true, provider: "groq", fallbackUsed: true, fallbackFrom: "deepgram:upstream_rejected:401" });
    const everything = [...log.mock.calls, ...err.mock.calls].flat().join("\n") + JSON.stringify(result);
    expect(everything).not.toContain(DG_KEY);
    expect(everything).not.toContain(GROQ_KEY);
  });
});

describe("G2 diagnostics override (STT_ALLOW_OVERRIDE)", () => {
  const override = { provider: "deepgram", model: "nova-3", boosting: true } as const;

  it("off (the default): the override is ignored", async () => {
    const p = providers(async () => listen("bee"));
    const result = await call({ override });
    expect(new URL(String(p.dgCalls()[0][0])).searchParams.get("model")).toBe("nova-2");
    expect(result.diagnostics).toMatchObject({ model: "nova-2", overrideRequested: true, overrideApplied: false });
    expect(applyOverride(readSttSettings({ DEEPGRAM_API_KEY: "k" }), override).applied).toBe(false);
  });

  it("on: model, boosting and provider for that one request", async () => {
    process.env.STT_ALLOW_OVERRIDE = "true";
    let p = providers(async () => listen("bee"));
    let result = await call({ override });
    let u = new URL(String(p.dgCalls()[0][0]));
    expect(u.searchParams.get("model")).toBe("nova-3");
    expect(u.searchParams.getAll("keyterm").length).toBeGreaterThan(10);
    expect(result.diagnostics).toMatchObject({ model: "nova-3", boosting: true, overrideApplied: true });

    p = providers(async () => listen("bee"));
    result = await call({ override: { model: "nova-2", boosting: false } });
    u = new URL(String(p.dgCalls()[0][0]));
    expect(u.searchParams.getAll("keywords")).toEqual([]);
    expect(result.diagnostics).toMatchObject({ model: "nova-2", boosting: false, overrideApplied: true });

    p = providers(async () => listen("never"));
    result = await call({ override: { provider: "groq" } });
    expect(p.dgCalls()).toHaveLength(0);
    expect(result.diagnostics).toMatchObject({ provider: "groq", overrideApplied: true });

    // The next request without an override is back to the defaults.
    p = providers(async () => listen("bee"));
    result = await call();
    expect(result.diagnostics).toMatchObject({ model: "nova-2", overrideApplied: false, overrideRequested: false });
  });

  it("an unknown provider or model is dropped by validation, not passed on", () => {
    expect(parseTranscriptionInput({ audioBase64: "AAAA", override: { model: "nova-9" } }).override).toBeUndefined();
    expect(parseTranscriptionInput({ audioBase64: "AAAA", override: { provider: "openai" } }).override).toBeUndefined();
    expect(parseTranscriptionInput({ audioBase64: "AAAA", override: { model: "nova-3", boosting: false } }).override).toEqual({ model: "nova-3", boosting: false });
  });
});

describe("G2 padded retry on emptyOnStrongSignal (DEEPGRAM_RETRY_EMPTY_PADDED)", () => {
  // T3 changed the default to on; the off path is now chosen explicitly.
  it("off (DEEPGRAM_RETRY_EMPTY_PADDED=false): no second call", async () => {
    process.env.DEEPGRAM_RETRY_EMPTY_PADDED = "false";
    const p = providers(async () => listen(""));
    const result = await call();
    expect(p.dgCalls()).toHaveLength(1);
    expect(result.diagnostics).toMatchObject({ emptyOnStrongSignal: true, paddedRetry: null });
  });

  it("on: one retry with ~400 ms of silence each side; a transcript is used and reported", async () => {
    process.env.DEEPGRAM_RETRY_EMPTY_PADDED = "true";
    const replies = [listen(""), listen("ee")];
    const p = providers(async () => replies.shift()!);
    const result = await call();
    expect(p.dgCalls()).toHaveLength(2);
    const first = Buffer.from(p.dgCalls()[0][1].body as Uint8Array);
    const second = Buffer.from(p.dgCalls()[1][1].body as Uint8Array);
    expect(second.length - first.length).toBe(2 * 6400 * 2); // 400 ms of 16 kHz 16-bit, each side
    expect(result).toMatchObject({ transcript: "ee", errorCategory: null });
    expect(result.diagnostics).toMatchObject({ emptyOnStrongSignal: true, paddedRetry: "transcript" });
    expect(p.groqCalls()).toHaveLength(0);
  });

  it("on: still empty is reported, and stays 'not heard' (no fallback)", async () => {
    process.env.DEEPGRAM_RETRY_EMPTY_PADDED = "true";
    const p = providers(async () => listen(""));
    const result = await call();
    expect(p.dgCalls()).toHaveLength(2);
    expect(result).toMatchObject({ errorCategory: "empty_transcript" });
    expect(result.diagnostics).toMatchObject({ paddedRetry: "empty", fallbackUsed: false });
  });

  it("on: a weak clip is not retried", async () => {
    process.env.DEEPGRAM_RETRY_EMPTY_PADDED = "true";
    const p = providers(async () => listen(""));
    const result = await call({ signalPeakRms: 0.004 });
    expect(p.dgCalls()).toHaveLength(1);
    expect(result.diagnostics).toMatchObject({ emptyOnStrongSignal: false, paddedRetry: null });
  });
});

describe("G2 the diagnostics sweep can ask for a provider per configuration", () => {
  it("the deepgram-* / groq-whisper configurations send their override; no other does", async () => {
    const { STT_CONFIGS, sttConfigByName, DEFAULT_STT_CONFIG_NAME } = await import("../src/modules/voiceTutor/sttConfig");
    const { runSweepPrompt } = await import("../src/modules/voiceTutor/sweep/sweepRunner");
    const pcm = new Float32Array(32000);
    for (let i = 0; i < 6400; i++) pcm[9600 + i] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / 16000);
    const names = ["safe-default", "deepgram-nova-2", "deepgram-nova-3-plain", "groq-whisper"];
    const requests: Record<string, unknown>[] = [];
    await runSweepPrompt("letters", 1, names.map((n) => sttConfigByName(n)!), {
      record: async () => ({ pcm, sampleRate: 16000 }),
      transcribe: async (r) => {
        requests.push(r as never);
        return { transcript: "bee", errorCategory: null };
      },
    });
    expect(requests.map((r) => r.override)).toEqual([
      undefined,
      { provider: "deepgram", model: "nova-2", boosting: true },
      { provider: "deepgram", model: "nova-3", boosting: false },
      { provider: "groq" },
    ]);
    expect(requests.every((r) => r.itemKind === "letter" && typeof r.signalPeakRms === "number")).toBe(true);
    expect(sttConfigByName(DEFAULT_STT_CONFIG_NAME)!.providerOverride).toBeUndefined();
    const withOverride = STT_CONFIGS.filter((c) => c.providerOverride).map((c) => c.name);
    expect(withOverride).toEqual(["deepgram-nova-2", "deepgram-nova-2-plain", "deepgram-nova-3", "deepgram-nova-3-plain", "groq-whisper"]);
  });
});
