import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runTranscription } from "../src/lib/readingSpeech.functions";
import {
  DEEPGRAM_BOOST_TERMS,
  boostTermLetter,
  deepgramUrl,
  parseDeepgram,
} from "../src/lib/stt/deepgram";
import {
  DEEPGRAM_DEFAULTS,
  envFlag,
  readSttSettings,
  resolveProvider,
} from "../src/lib/stt/settings";
import { padWav, parsePcmWav, wavPeakRms } from "../src/lib/stt/wav";
import { sttRequestFacts } from "../src/modules/voiceTutor/sttConfig";
import { FILLER_PHRASES } from "../src/modules/voiceTutor/heardCheck";
import {
  LETTER_SPOKEN_FORMS,
  NEVER_LETTER_ANSWERS,
  NUMBER_SPOKEN_FORMS,
} from "../src/data/speech/spokenForms";

const DG_KEY = "0123456789abcdef0123456789abcdef01234567"; // Deepgram-shaped (40 hex)
const GROQ_KEY = "gsk_TEST_GROQ_SECRET_DO_NOT_LOG";

/** A 16 kHz mono 16-bit WAV: `ms` of a 220 Hz tone at `amp` (0 = silence). */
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
const AUDIO = LOUD.toString("base64");
const call = (extra: Record<string, unknown> = {}, limits?: Parameters<typeof runTranscription>[1]) =>
  runTranscription({ audioBase64: AUDIO, mimeType: "audio/wav", itemKind: "letter", ...extra } as never, limits);

const LIMITS = { totalBudgetMs: 400, firstAttemptMs: 150, minAttemptMs: 60, backoffMs: 20, maxRateLimitBackoffMs: 60 };

/** A Deepgram /v1/listen reply. */
const listen = (transcript: string, confidence = 0.98) =>
  new Response(
    JSON.stringify({
      metadata: { request_id: "r1" },
      results: {
        channels: [
          {
            alternatives: [
              {
                transcript,
                confidence,
                words: transcript ? transcript.split(" ").map((w) => ({ word: w, confidence })) : [],
              },
            ],
          },
        ],
      },
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
const rejected = (status: number, err_code: string, err_msg = "") =>
  new Response(JSON.stringify({ err_code, err_msg, request_id: "r2" }), { status, headers: { "content-type": "application/json" } });
const hang = (_url: string, init: { signal: AbortSignal }) =>
  new Promise<Response>((_, reject) => {
    init.signal.addEventListener("abort", () => reject(Object.assign(new Error("t"), { name: "TimeoutError" })));
  });

let log: ReturnType<typeof vi.spyOn>;
let err: ReturnType<typeof vi.spyOn>;
const logged = () => [...log.mock.calls, ...err.mock.calls].flat().join("\n");
const ENV_KEYS = [
  "DEEPGRAM_API_KEY",
  "GROQ_API_KEY",
  "STT_PROVIDER",
  "STT_FALLBACK",
  "DEEPGRAM_MODEL",
  "DEEPGRAM_LANGUAGE",
  "DEEPGRAM_BOOSTING",
  "DEEPGRAM_KEYWORD_WEIGHT",
  "DEEPGRAM_MIP_OPT_OUT",
  "DEEPGRAM_RETRY_EMPTY_PADDED",
  "STT_ALLOW_OVERRIDE",
  "STT_EXPERIMENTAL_ALIASES",
];
beforeEach(() => {
  log = vi.spyOn(console, "log").mockImplementation(() => {});
  err = vi.spyOn(console, "error").mockImplementation(() => {});
  for (const k of ENV_KEYS) delete process.env[k];
  process.env.DEEPGRAM_API_KEY = DG_KEY;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const k of ENV_KEYS) delete process.env[k];
});

describe("G1 settings: defaults and parsing", () => {
  // T3 changed the padded-retry default to on (DEEPGRAM_RETRY_EMPTY_PADDED=false turns it off).
  it("defaults: nova-2, en-IN, boosting on, weight 2, mip_opt_out on, padded retry on", () => {
    expect(readSttSettings({ DEEPGRAM_API_KEY: "k" })).toMatchObject({
      provider: "deepgram",
      deepgram: { model: "nova-2", language: "en-IN", boosting: true, keywordWeight: 2, mipOptOut: true, retryEmptyPadded: true },
      allowOverride: false,
      experimentalAliases: false,
    });
    expect(DEEPGRAM_DEFAULTS).toMatchObject({ model: "nova-2", language: "en-IN" });
  });
  it("reads every variable, and falls back to the default on nonsense", () => {
    const s = readSttSettings({
      DEEPGRAM_API_KEY: "k",
      DEEPGRAM_MODEL: "nova-3",
      DEEPGRAM_LANGUAGE: "en-US",
      DEEPGRAM_BOOSTING: "false",
      DEEPGRAM_KEYWORD_WEIGHT: "1.5",
      DEEPGRAM_MIP_OPT_OUT: "0",
      DEEPGRAM_RETRY_EMPTY_PADDED: "yes",
    });
    expect(s.deepgram).toEqual({ model: "nova-3", language: "en-US", boosting: false, keywordWeight: 1.5, mipOptOut: false, retryEmptyPadded: true });
    const bad = readSttSettings({
      DEEPGRAM_MODEL: "nova-2&keywords=evil:9",
      DEEPGRAM_LANGUAGE: "english please",
      DEEPGRAM_KEYWORD_WEIGHT: "-3",
      DEEPGRAM_BOOSTING: "maybe",
    });
    expect(bad.deepgram).toMatchObject({ model: "nova-2", language: "en-IN", keywordWeight: 2, boosting: true });
    expect(envFlag("TRUE", false)).toBe(true);
    expect(envFlag(undefined, true)).toBe(true);
  });
  it("provider: STT_PROVIDER wins; unset = Deepgram when its key is set, else Groq when only Groq's is", () => {
    expect(resolveProvider({ DEEPGRAM_API_KEY: "k", GROQ_API_KEY: "g" })).toBe("deepgram");
    expect(resolveProvider({ GROQ_API_KEY: "g" })).toBe("groq");
    expect(resolveProvider({})).toBe("deepgram");
    expect(resolveProvider({ STT_PROVIDER: "groq", DEEPGRAM_API_KEY: "k" })).toBe("groq");
    expect(resolveProvider({ STT_PROVIDER: "Deepgram", GROQ_API_KEY: "g" })).toBe("deepgram");
    expect(resolveProvider({ STT_PROVIDER: "whisper", DEEPGRAM_API_KEY: "k" })).toBe("deepgram");
  });
});

describe("G1 boosting: letter spoken forms only", () => {
  it("every term is one letter's own spoken form; no bare letters, fillers, never-words or number words", () => {
    const numberForms = Object.values(NUMBER_SPOKEN_FORMS).flat();
    for (const t of DEEPGRAM_BOOST_TERMS) {
      expect(boostTermLetter(t), t).not.toBeNull();
      const owners = Object.entries(LETTER_SPOKEN_FORMS).filter(([, f]) => f.includes(t));
      expect(owners, t).toHaveLength(1);
      expect(t.length, t).toBeGreaterThan(1);
      expect(FILLER_PHRASES, t).not.toContain(t);
      expect(NEVER_LETTER_ANSWERS, t).not.toContain(t);
      expect(numberForms, t).not.toContain(t);
    }
    for (const expected of ["bee", "see", "dee", "kay", "aitch", "why", "ar", "el", "pee", "vee", "zed", "zee", "eff", "ay", "ee", "gee", "jay", "cue", "tee"]) {
      expect(DEEPGRAM_BOOST_TERMS).toContain(expected);
    }
    for (const risky of ["you", "oh", "be", "are", "sea", "tea"]) expect(DEEPGRAM_BOOST_TERMS).not.toContain(risky);
    expect(DEEPGRAM_BOOST_TERMS.length).toBeLessThanOrEqual(100);
  });

  const base = { model: "nova-2", language: "en-IN", boosting: true, keywordWeight: 2, mipOptOut: true, retryEmptyPadded: false };
  it("nova-2: keywords=term:weight for single-word terms; the fixed flags; no streaming-only parameters", () => {
    const u = new URL(deepgramUrl(base, "letter"));
    expect(u.origin + u.pathname).toBe("https://api.deepgram.com/v1/listen");
    expect(Object.fromEntries([...u.searchParams].filter(([k]) => k !== "keywords"))).toEqual({
      model: "nova-2",
      language: "en-IN",
      smart_format: "false",
      punctuate: "false",
      numerals: "false",
      mip_opt_out: "true",
    });
    const kw = u.searchParams.getAll("keywords");
    expect(kw).toContain("bee:2");
    expect(kw.every((k) => /^[a-z]{2,}:2$/.test(k))).toBe(true); // no bare letters, no phrases
    expect(kw).not.toContain("double u:2");
    expect(u.searchParams.getAll("keyterm")).toEqual([]);
    for (const p of ["endpointing", "utterance_end_ms"]) expect(u.searchParams.has(p)).toBe(false);
  });
  it("nova-3: keyterm repeated per term, no weights, a phrase as %20", () => {
    const url = deepgramUrl({ ...base, model: "nova-3" }, "letter");
    const u = new URL(url);
    expect(u.searchParams.getAll("keywords")).toEqual([]);
    const kt = u.searchParams.getAll("keyterm");
    expect(kt).toEqual([...DEEPGRAM_BOOST_TERMS]);
    expect(kt.every((t) => !t.includes(":"))).toBe(true);
    expect(url).toContain("keyterm=double%20u");
    expect(url).not.toContain(",");
  });
  it("no boosting when switched off, or on anything but a letter item", () => {
    for (const url of [deepgramUrl({ ...base, boosting: false }, "letter"), deepgramUrl(base, "number"), deepgramUrl(base, undefined)]) {
      const u = new URL(url);
      expect(u.searchParams.getAll("keywords").length + u.searchParams.getAll("keyterm").length).toBe(0);
    }
    expect(new URL(deepgramUrl({ ...base, keywordWeight: 1.5 }, "letter")).searchParams.getAll("keywords")).toContain("kay:1.5");
    expect(new URL(deepgramUrl({ ...base, mipOptOut: false }, "letter")).searchParams.get("mip_opt_out")).toBe("false");
  });
});

describe("G1 the Deepgram reply", () => {
  it("transcript, confidence and per-word confidence; any odd shape is an empty transcript", () => {
    expect(parseDeepgram({ results: { channels: [{ alternatives: [{ transcript: " bee ", confidence: 0.98765, words: [{ word: "bee", confidence: 0.98765 }] }] }] } })).toEqual({
      transcript: "bee",
      confidence: 0.988,
      wordConfidences: [0.988],
    });
    expect(parseDeepgram({})).toEqual({ transcript: "", confidence: null, wordConfidences: null });
    expect(parseDeepgram(null).transcript).toBe("");
  });
});

describe("G1 runTranscription with Deepgram (mocked)", () => {
  it("a transcript: Token header, raw WAV body, provider facts in the diagnostics; no Whisper signals", async () => {
    const fetchMock = vi.fn().mockResolvedValue(listen("bee", 0.97));
    vi.stubGlobal("fetch", fetchMock);
    const result = await call();
    expect(result).toMatchObject({ transcript: "bee", errorCategory: null });
    expect(result.diagnostics).toMatchObject({
      provider: "deepgram",
      model: "nova-2",
      language: "en-IN",
      boosting: true,
      providerStatus: 200,
      confidence: 0.97,
      wordConfidences: [0.97],
      noSpeechProb: null,
      avgLogprob: null,
      retryCount: 0,
      emptyOnStrongSignal: false,
    });
    expect(result.diagnostics!.boostTermCount).toBeGreaterThan(10);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/^https:\/\/api\.deepgram\.com\/v1\/listen\?model=nova-2&language=en-IN/);
    expect(String(url)).not.toContain(DG_KEY);
    expect(init.headers).toEqual({ Authorization: `Token ${DG_KEY}`, "Content-Type": "audio/wav" });
    expect(Buffer.from(init.body).equals(LOUD)).toBe(true);
    expect(init.method).toBe("POST");
  });

  it("a confident filler is passed on as is: no Whisper guard runs on Deepgram results", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(listen("Thank you.", 0.99)));
    expect(await call()).toMatchObject({ transcript: "Thank you.", errorCategory: null });
  });

  it("an empty transcript is empty_transcript (the child sees 'not heard'); emptyOnStrongSignal when the clip was clearly audible", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => listen("")));
    const loud = await call({ signalPeakRms: 0.2 });
    expect(loud).toMatchObject({ transcript: null, errorCategory: "empty_transcript" });
    expect(loud.diagnostics).toMatchObject({ emptyOnStrongSignal: true, signalPeakRms: 0.2 });
    const quiet = await call({ signalPeakRms: 0.005 });
    expect(quiet.diagnostics).toMatchObject({ emptyOnStrongSignal: false, signalPeakRms: 0.005 });
    // No level from the client: measured from the WAV itself.
    const measured = await call();
    expect(measured.diagnostics!.emptyOnStrongSignal).toBe(true);
    expect(measured.diagnostics!.signalPeakRms).toBeGreaterThan(0.2);
    const silent = await runTranscription({ audioBase64: wav(400, 0).toString("base64"), mimeType: "audio/wav" } as never);
    expect(silent.diagnostics).toMatchObject({ emptyOnStrongSignal: false, signalPeakRms: 0 });
  });

  it.each([
    [401, "INVALID_AUTH"],
    [402, "ASR_PAYMENT_REQUIRED"],
    [403, "INSUFFICIENT_PERMISSIONS"],
  ])("%i is technical (provider_rejected), not retried, and visible", async (status, code) => {
    const fetchMock = vi.fn().mockResolvedValue(rejected(status, code, `bad key ${DG_KEY}`));
    vi.stubGlobal("fetch", fetchMock);
    const result = await call();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ transcript: null, errorCategory: "upstream_rejected" });
    expect(result.diagnostics).toMatchObject({ provider: "deepgram", providerStatus: status, providerError: code, retryCount: 0 });
    expect(result.diagnostics!.providerErrorMessage).toBe("bad key [redacted]");
    expect(JSON.parse(String(err.mock.calls[0][1]))).toMatchObject({ ok: false, category: "upstream_rejected", httpStatus: status, providerError: code });
  });

  it("429 then success: one retry inside the budget", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 429, headers: { "retry-after": "0" } }))
      .mockResolvedValueOnce(listen("kay"));
    vi.stubGlobal("fetch", fetchMock);
    const result = await call({}, LIMITS);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ transcript: "kay", errorCategory: null });
    expect(result.diagnostics).toMatchObject({ retryCount: 1, providerStatus: 200 });
  });

  it("two 5xx: one retry, then technical", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => rejected(503, "SERVICE_UNAVAILABLE"));
    vi.stubGlobal("fetch", fetchMock);
    const result = await call({}, LIMITS);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ errorCategory: "upstream_rejected" });
    expect(result.diagnostics).toMatchObject({ providerStatus: 503, retryCount: 1 });
  });

  it("a provider that never answers: timeout, inside the budget, after one retry", async () => {
    const fetchMock = vi.fn().mockImplementation(hang);
    vi.stubGlobal("fetch", fetchMock);
    const started = Date.now();
    const result = await call({}, LIMITS);
    expect(Date.now() - started).toBeLessThan(LIMITS.totalBudgetMs + 150);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ transcript: null, errorCategory: "timeout" });
  });

  it("a dropped connection is retried once, then request_failed", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    const result = await call({}, LIMITS);
    expect(result).toMatchObject({ errorCategory: "request_failed" });
    expect(result.diagnostics!.retryCount).toBe(1);
  });

  it("no Deepgram key: missing_configuration and no request", async () => {
    delete process.env.DEEPGRAM_API_KEY;
    process.env.STT_PROVIDER = "deepgram";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await call()).errorCategory).toBe("missing_configuration");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("STT_PROVIDER=groq still uses Groq (kept as a selectable provider)", async () => {
    process.env.STT_PROVIDER = "groq";
    process.env.GROQ_API_KEY = GROQ_KEY;
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ text: "B." }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await call();
    expect(String(fetchMock.mock.calls[0][0])).toBe("https://api.groq.com/openai/v1/audio/transcriptions");
    expect(result.diagnostics).toMatchObject({ provider: "groq", model: "whisper-large-v3-turbo", language: "en", boosting: null });
  });

  it("one log line per attempt; never the key, the audio or the transcript", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(listen("secret words spoken")));
    await call();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(rejected(401, "INVALID_AUTH", `key ${DG_KEY}`)));
    await call();
    expect(log).toHaveBeenCalledTimes(1);
    expect(err).toHaveBeenCalledTimes(1);
    const everything = logged();
    expect(everything).not.toContain(DG_KEY);
    expect(everything).not.toContain(AUDIO);
    expect(everything).not.toContain("secret words spoken");
    expect(everything).toContain("INVALID_AUTH");
  });

  it("no key in any response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(rejected(401, "INVALID_AUTH", `Invalid credentials ${DG_KEY}`)));
    expect(JSON.stringify(await call())).not.toContain(DG_KEY);
  });
});

describe("G1 WAV helpers", () => {
  it("reads the client's 16 kHz mono 16-bit WAV; peak level; padding keeps the samples", () => {
    expect(parsePcmWav(LOUD)).toMatchObject({ sampleRate: 16000, channels: 1, dataOffset: 44, dataLength: 12800 });
    expect(wavPeakRms(LOUD)).toBeGreaterThan(0.2);
    expect(wavPeakRms(wav(400, 0))).toBe(0);
    expect(wavPeakRms(Buffer.from("not a wav at all, definitely not"))).toBeNull();
    const padded = padWav(LOUD, 400)!;
    expect(parsePcmWav(padded)).toMatchObject({ dataLength: 12800 + 2 * 6400 * 2 });
    expect(Buffer.from(padded.subarray(44 + 12800, 44 + 12800 + 12800)).equals(LOUD.subarray(44))).toBe(true);
    expect(Buffer.from(padded.subarray(44, 44 + 12800)).every((b) => b === 0)).toBe(true);
  });
});

describe("G1 what every client call sends", () => {
  it("the item kind always, the raw level only when it is a 0..1 number", () => {
    expect(sttRequestFacts("letter", 0.21)).toEqual({ itemKind: "letter", signalPeakRms: 0.21 });
    expect(sttRequestFacts("number", 1.7)).toEqual({ itemKind: "number", signalPeakRms: 1 });
    expect(sttRequestFacts("word", Number.NaN)).toEqual({ itemKind: "word" });
    expect(sttRequestFacts("letter", null)).toEqual({ itemKind: "letter" });
    expect(sttRequestFacts("letter", -1)).toEqual({ itemKind: "letter" });
  });
  it("a malformed level or kind from a client is dropped, never a failed request", async () => {
    const { parseTranscriptionInput } = await import("../src/lib/readingSpeech.functions");
    const parsed = parseTranscriptionInput({ audioBase64: AUDIO, mimeType: "audio/wav", signalPeakRms: 5, itemKind: "x".repeat(100) });
    expect(parsed.signalPeakRms).toBeUndefined();
    expect(parsed.itemKind).toBeUndefined();
    expect(parseTranscriptionInput({ audioBase64: AUDIO, signalPeakRms: "loud" }).signalPeakRms).toBeUndefined();
    const ok = parseTranscriptionInput({ audioBase64: AUDIO, itemKind: "letter", signalPeakRms: 0.3 });
    expect(ok).toMatchObject({ itemKind: "letter", signalPeakRms: 0.3, mimeType: "audio/webm" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(listen("bee")));
    expect((await runTranscription(parsed)).transcript).toBe("bee");
  });
});
