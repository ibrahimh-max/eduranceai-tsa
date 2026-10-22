import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getSttHealth,
  getVoiceHealth,
  probeDeepgram,
  resetProviderCheckCache,
} from "../src/lib/voiceHealth";
import { buildVoiceAttemptTelemetry } from "../src/modules/voiceTutor/voiceTelemetry";
import { buildSelfTestReport } from "../src/modules/voiceTutor/selfTest";
import { rowsToCsv, PROVIDER_CSV_COLUMNS } from "../src/modules/voiceTutor/sweep/sweepModel";
import { runSweepPrompt } from "../src/modules/voiceTutor/sweep/sweepRunner";
import { sttConfigByName } from "../src/modules/voiceTutor/sttConfig";

const DG_KEY = "0123456789abcdef0123456789abcdef01234567";
const GROQ_KEY = "gsk_TEST_GROQ_SECRET_DO_NOT_LOG";

describe("G4 /api/health/voice: provider, keys present, model; never a key", () => {
  beforeEach(() => resetProviderCheckCache());

  it("reports the active provider and its settings", () => {
    const h = getSttHealth({ DEEPGRAM_API_KEY: DG_KEY, GROQ_API_KEY: GROQ_KEY });
    expect(h).toEqual({
      sttProvider: "deepgram",
      model: "nova-2",
      language: "en-IN",
      boosting: true,
      sttFallback: "groq",
      deepgramKeyPresent: true,
      groqKeyPresent: true,
      overrideAllowed: false,
      experimentalAliases: false,
    });
    expect(JSON.stringify(h)).not.toContain(DG_KEY);
    expect(JSON.stringify(h)).not.toContain(GROQ_KEY);
    expect(getSttHealth({ GROQ_API_KEY: GROQ_KEY })).toMatchObject({
      sttProvider: "groq",
      model: "whisper-large-v3-turbo",
      boosting: null,
      sttFallback: null,
      deepgramKeyPresent: false,
    });
    expect(getSttHealth({ DEEPGRAM_API_KEY: "k", DEEPGRAM_MODEL: "nova-3", STT_ALLOW_OVERRIDE: "true" })).toMatchObject({
      model: "nova-3",
      overrideAllowed: true,
    });
  });

  it("the key and reachability checks follow the active provider", async () => {
    const probe = vi.fn().mockResolvedValue(true);
    const h = await getVoiceHealth({ DEEPGRAM_API_KEY: DG_KEY, GROQ_API_KEY: GROQ_KEY }, probe);
    expect(h).toMatchObject({ sttKeyPresent: true, providerReachable: true });
    expect(probe).toHaveBeenCalledWith(DG_KEY);
    resetProviderCheckCache();
    const missing = await getVoiceHealth({ STT_PROVIDER: "deepgram", GROQ_API_KEY: GROQ_KEY }, vi.fn());
    expect(missing).toMatchObject({ sttKeyPresent: false, providerReachable: false });
  });

  it("the Deepgram probe lists projects (nothing billed): 2xx or 403 = reachable, 401 or a throw = not", async () => {
    for (const [status, ok] of [
      [200, true],
      [403, true],
      [401, false],
      [500, false],
    ] as const) {
      const f = vi.fn().mockResolvedValue(new Response("{}", { status }));
      expect(await probeDeepgram(DG_KEY, f as never)).toBe(ok);
      expect(f.mock.calls[0][0]).toBe("https://api.deepgram.com/v1/projects");
      expect(f.mock.calls[0][1].headers).toEqual({ Authorization: `Token ${DG_KEY}` });
    }
    expect(await probeDeepgram(DG_KEY, vi.fn().mockRejectedValue(new TypeError("down")) as never)).toBe(false);
  });

  it("the route merges both, so the endpoint answers with every field", () => {
    const src = readFileSync("src/routes/api.health.voice.ts", "utf8");
    expect(src).toMatch(/\{ \.\.\.\(await getVoiceHealth\(\)\), \.\.\.getSttHealth\(\) \}/);
  });
});

describe("G4 telemetry carries the provider facts", () => {
  it("provider, model, language, boosting, fallback, emptyOnStrongSignal, latency", () => {
    const t = buildVoiceAttemptTelemetry({
      itemId: "letter-a",
      expectedAnswer: "A",
      capture: null,
      transcription: {
        transcript: null,
        errorCategory: "empty_transcript",
        diagnostics: {
          providerStatus: 200,
          providerLatencyMs: 1830,
          audioBytes: 9000,
          mimeReceived: "audio/wav",
          extensionSent: "wav",
          providerError: null,
          provider: "deepgram",
          model: "nova-2",
          language: "en-IN",
          boosting: true,
          boostTermCount: 25,
          confidence: null,
          emptyOnStrongSignal: true,
          fallbackUsed: false,
          fallbackFrom: null,
          paddedRetry: null,
          overrideApplied: false,
        },
      },
    });
    expect(t).toMatchObject({
      outcome: "failure",
      failureClass: "no_speech",
      sttProvider: "deepgram",
      sttModel: "nova-2",
      sttLanguage: "en-IN",
      boosting: true,
      boostTermCount: 25,
      fallbackUsed: false,
      emptyOnStrongSignal: true,
      providerLatencyMs: 1830,
      experimentalAliasMatched: false,
    });
    const fb = buildVoiceAttemptTelemetry({
      itemId: "letter-b",
      expectedAnswer: "B",
      capture: null,
      transcription: { transcript: "B.", errorCategory: null, diagnostics: { provider: "groq", fallbackUsed: true, fallbackFrom: "deepgram:upstream_rejected:401" } as never },
      matched: true,
    });
    expect(fb).toMatchObject({ sttProvider: "groq", fallbackUsed: true, fallbackFrom: "deepgram:upstream_rejected:401" });
  });
});

describe("G4 the diagnostics page", () => {
  it("the self-test names the provider and the missing key", () => {
    const facts = (health: object) => ({
      secureContext: true,
      hasMediaRecorder: true,
      hasGetUserMedia: true,
      audioInputCount: 1,
      capture: null,
      health: health as never,
    });
    const server = (rows: ReturnType<typeof buildSelfTestReport>) => rows.find((r) => r.id === "server")!;
    const missing = server(buildSelfTestReport(facts({ sttKeyPresent: false, providerReachable: false, sttProvider: "deepgram" }) as never));
    expect(missing).toMatchObject({ status: "fail", failureClass: "server_config" });
    expect(missing.reason).toContain("(no DEEPGRAM_API_KEY)");
    const ok = server(
      buildSelfTestReport(facts({ sttKeyPresent: true, providerReachable: true, sttProvider: "deepgram", model: "nova-2", commitSha: "abc1234def" }) as never),
    );
    expect(ok.reason).toBe("deepgram nova-2 key present, provider reachable, build abc1234");
  });

  it("sweep rows record what the server used; the panel CSV adds those columns, the default CSV is unchanged", async () => {
    const pcm = new Float32Array(32000);
    for (let i = 0; i < 6400; i++) pcm[9600 + i] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / 16000);
    const rows = await runSweepPrompt("letters", 14, [sttConfigByName("deepgram-nova-3")!], {
      record: async () => ({ pcm, sampleRate: 16000 }),
      transcribe: async () => ({
        transcript: "two",
        errorCategory: null,
        diagnostics: { provider: "deepgram", model: "nova-3", language: "en-IN", boosting: true, fallbackUsed: false, overrideApplied: true, experimentalAliases: false } as never,
      }),
    });
    expect(rows[0]).toMatchObject({
      expected: "O",
      verdict: "wrong",
      model: "nova-3",
      provider: "deepgram",
      language: "en-IN",
      boosting: true,
      fallbackUsed: false,
      experimentalAlias: "two",
      overrideApplied: true,
    });
    const full = rowsToCsv(rows, true).split("\n");
    expect(full[0].endsWith("," + PROVIDER_CSV_COLUMNS.join(","))).toBe(true);
    expect(full[1].endsWith(",deepgram,en-IN,true,false,,two,true")).toBe(true);
    expect(rowsToCsv(rows).split("\n")[0].split(",")).not.toContain("provider");
  });
});

describe("G4 .env.example lists every new variable", () => {
  it.each([
    "DEEPGRAM_API_KEY",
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
  ])("%s", (name) => {
    const env = readFileSync(".env.example", "utf8");
    expect(env).toMatch(new RegExp(`^${name}=$`, "m"));
    const docs = readFileSync("docs/STT_RELIABILITY.md", "utf8");
    expect(docs).toContain("`" + name + "`");
  });
});

describe("G4 logs: the provider is on the attempt's one log line", () => {
  let log: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    log = vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    process.env.DEEPGRAM_API_KEY = DG_KEY;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete process.env.DEEPGRAM_API_KEY;
  });
  it("provider, model, language and boosting are logged; the key is not", async () => {
    const { runTranscription } = await import("../src/lib/readingSpeech.functions");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ results: { channels: [{ alternatives: [{ transcript: "bee", confidence: 0.9 }] }] } }), { status: 200 })),
    );
    await runTranscription({ audioBase64: Buffer.from("RIFFxxxxWAVE").toString("base64"), mimeType: "audio/wav", itemKind: "letter" } as never);
    const line = JSON.parse(String(log.mock.calls[0][1]));
    expect(line).toMatchObject({ ok: true, provider: "deepgram", model: "nova-2", language: "en-IN", boosting: true });
    expect(String(log.mock.calls[0][1])).not.toContain(DG_KEY);
  });
});
