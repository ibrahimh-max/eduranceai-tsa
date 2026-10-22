// G5: one sweep over every scenario, checking that no key reaches a log line
// or a response, plus the end-to-end paths a child actually goes through.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runTranscription } from "../src/lib/readingSpeech.functions";
import { listenIssueForTranscription } from "../src/modules/voiceTutor/listenIssue";
import { classifyTranscriptionCategory } from "../src/modules/voiceTutor/voiceErrors";

const DG_KEY = "0123456789abcdef0123456789abcdef01234567";
const GROQ_KEY = "gsk_TEST_GROQ_SECRET_DO_NOT_LOG";
const LIMITS = { totalBudgetMs: 600, firstAttemptMs: 200, minAttemptMs: 60, backoffMs: 20, maxRateLimitBackoffMs: 60 };
const AUDIO = Buffer.alloc(3244, 1).toString("base64");

const listen = (transcript: string) =>
  new Response(JSON.stringify({ results: { channels: [{ alternatives: [{ transcript, confidence: 0.9, words: [] }] }] } }), { status: 200 });
const dgError = (status: number) =>
  new Response(JSON.stringify({ err_code: `E${status}`, err_msg: `key ${DG_KEY} was refused` }), { status });
const hang = (_url: string, init: { signal: AbortSignal }) =>
  new Promise<Response>((_, reject) => {
    init.signal.addEventListener("abort", () => reject(Object.assign(new Error("t"), { name: "TimeoutError" })));
  });

const ENV_KEYS = ["DEEPGRAM_API_KEY", "GROQ_API_KEY", "STT_PROVIDER", "STT_FALLBACK", "STT_ALLOW_OVERRIDE", "DEEPGRAM_RETRY_EMPTY_PADDED", "STT_EXPERIMENTAL_ALIASES"];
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

describe("G5 no key in any log or response, whatever happens", () => {
  const groqReply = () => new Response(JSON.stringify({ error: { message: `Invalid API Key ${GROQ_KEY}`, code: "invalid_api_key" } }), { status: 401 });
  const scenarios: [string, (url: string, init: { signal: AbortSignal }) => Promise<Response>, Record<string, string>?][] = [
    ["success", async () => listen("bee")],
    ["empty", async () => listen("")],
    ["401 + Groq 401", async (u) => (u.includes("deepgram") ? dgError(401) : groqReply())],
    ["402", async () => dgError(402)],
    ["403", async () => dgError(403)],
    ["429", async () => dgError(429)],
    ["503", async () => dgError(503)],
    ["timeout", hang],
    ["network", async () => Promise.reject(new TypeError(`connect failed ${DG_KEY}`))],
    ["override on", async () => listen("kay"), { STT_ALLOW_OVERRIDE: "true" }],
    ["padded retry", async () => listen(""), { DEEPGRAM_RETRY_EMPTY_PADDED: "true" }],
  ];
  it.each(scenarios)("%s", async (_name, impl, env = {}) => {
    Object.assign(process.env, env);
    vi.stubGlobal("fetch", vi.fn().mockImplementation(impl));
    const result = await runTranscription(
      { audioBase64: AUDIO, mimeType: "audio/wav", itemKind: "letter", signalPeakRms: 0.3, override: { model: "nova-3" } } as never,
      LIMITS,
    );
    const everything = JSON.stringify(result) + [...log.mock.calls, ...err.mock.calls].flat().join("\n");
    expect(everything).not.toContain(DG_KEY);
    expect(everything).not.toContain(GROQ_KEY);
    expect(everything).not.toContain(AUDIO);
    expect(log.mock.calls.length + err.mock.calls.length).toBe(1);
  });
});

describe("G5 end to end: what the child sees, and number items", () => {
  it("an empty Deepgram transcript reaches the child as 'not heard', never as wrong or technical", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(listen("")));
    const result = await runTranscription({ audioBase64: AUDIO, mimeType: "audio/wav", itemKind: "letter", signalPeakRms: 0.3 } as never);
    expect(result.errorCategory).toBe("empty_transcript");
    expect(result.diagnostics!.emptyOnStrongSignal).toBe(true);
    expect(listenIssueForTranscription(result.errorCategory)).toBe("not_heard");
    expect(classifyTranscriptionCategory(result.errorCategory!)).toBe("no_speech");
  });

  it("a technical Deepgram failure without a fallback is technical (the tap fallback path)", async () => {
    delete process.env.GROQ_API_KEY;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(dgError(402)));
    const result = await runTranscription({ audioBase64: AUDIO, mimeType: "audio/wav", itemKind: "letter" } as never);
    expect(listenIssueForTranscription(result.errorCategory)).toBe("technical");
    expect(classifyTranscriptionCategory(result.errorCategory!)).toBe("provider_rejected");
  });

  it("Math and Reading number items are never letter-boosted", async () => {
    const fetchMock = vi.fn().mockResolvedValue(listen("seven"));
    vi.stubGlobal("fetch", fetchMock);
    const result = await runTranscription({ audioBase64: AUDIO, mimeType: "audio/wav", itemKind: "number" } as never);
    const u = new URL(String(fetchMock.mock.calls[0][0]));
    expect(u.searchParams.getAll("keywords").length + u.searchParams.getAll("keyterm").length).toBe(0);
    expect(result.diagnostics).toMatchObject({ boosting: false, boostTermCount: 0 });
    expect(result.transcript).toBe("seven");
  });
});
