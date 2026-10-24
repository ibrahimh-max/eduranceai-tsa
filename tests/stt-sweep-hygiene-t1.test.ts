import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Silero never loads in node: every silero configuration falls back to loudness.
vi.mock("@ricky0123/vad-web", () => ({
  NonRealTimeVAD: {
    new: async () => {
      throw new Error("no wasm in node");
    },
  },
}));

import {
  rateLimitHeaders,
  runTranscription,
  safeProviderMessage,
  STT_RETRY,
} from "../src/lib/readingSpeech.functions";
import {
  MIN_TRUSTED_CONTROLS,
  NOISE_ROUND_SIZE,
  rowsToCsv,
  SILENCE_ROUND_SIZE,
  type SweepRound,
} from "../src/modules/voiceTutor/sweep/sweepModel";
import {
  DEFAULT_RATE_LIMIT_WAIT_MS,
  MAX_RATE_LIMIT_WAIT_MS,
  newPacingState,
  parseDurationMs,
  rateLimitWaitMs,
  runSweepPrompt,
  SWEEP_GAP_MS,
  type RawRecording,
  type SweepDeps,
} from "../src/modules/voiceTutor/sweep/sweepRunner";
import {
  STT_CLIENT_TIMEOUT_MS,
  STT_CONFIGS,
  sttConfigByName,
} from "../src/modules/voiceTutor/sttConfig";
import type { VoiceTranscription } from "../src/modules/voiceTutor/useVoiceTutor";

const KEY = "gsk_TEST_SECRET_DO_NOT_LOG";
const AUDIO = Buffer.from("not-really-audio").toString("base64");

describe("T1 server: every technical failure says why", () => {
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
  const LIMITS = {
    totalBudgetMs: 400,
    firstAttemptMs: 150,
    minAttemptMs: 60,
    backoffMs: 20,
    maxRateLimitBackoffMs: 60,
  };
  // What Groq's free tier answers when the per-minute request limit is spent.
  const throttled = () =>
    new Response(
      JSON.stringify({
        error: {
          message:
            "Rate limit reached for model `whisper-large-v3-turbo` in organization `org_x` on requests per minute (RPM): Limit 20, Used 20, Requested 1. Please try again in 2.5s.",
          type: "requests",
          code: "rate_limit_exceeded",
        },
      }),
      {
        status: 429,
        headers: {
          "content-type": "application/json",
          "retry-after": "3",
          "x-ratelimit-limit-requests": "20",
          "x-ratelimit-remaining-requests": "0",
          "x-ratelimit-reset-requests": "2.5s",
          "x-request-id": "req_not_kept",
        },
      },
    );

  it("a 429 (silero-700 from the 15th letter on) records status, code, message, model and rate-limit headers", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => throttled()));
    const result = await runTranscription(
      { audioBase64: AUDIO, mimeType: "audio/wav", model: "whisper-large-v3" },
      LIMITS,
    );
    expect(result.errorCategory).toBe("upstream_rejected");
    expect(result.diagnostics).toMatchObject({
      providerStatus: 429,
      providerError: "rate_limit_exceeded",
      model: "whisper-large-v3",
      rateLimit: {
        "retry-after": "3",
        "x-ratelimit-limit-requests": "20",
        "x-ratelimit-remaining-requests": "0",
        "x-ratelimit-reset-requests": "2.5s",
      },
    });
    expect(result.diagnostics?.providerErrorMessage).toMatch(/^Rate limit reached for model/);
    expect(result.diagnostics?.rateLimit).not.toHaveProperty("x-request-id");
    expect(result.diagnostics?.attemptMs).toHaveLength(2); // one retry
    expect(typeof result.diagnostics?.serverTotalMs).toBe("number");
  });

  it("the default model is named when none is asked for", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ text: "A." }), { status: 200 })),
    );
    const result = await runTranscription({ audioBase64: AUDIO, mimeType: "audio/wav" }, LIMITS);
    expect(result.diagnostics).toMatchObject({ model: "whisper-large-v3-turbo", rateLimit: null });
    expect(result.diagnostics?.attemptMs).toHaveLength(1);
  });

  it("provider messages never carry a key or a token", () => {
    expect(safeProviderMessage("Invalid API Key gsk_abcdEFGH1234 provided")).toBe(
      "Invalid API Key [redacted] provided",
    );
    expect(safeProviderMessage("bad sk-proj-123_abc and eyJhbGc.eyJzdWIi.c2ln")).toBe(
      "bad [redacted] and [redacted]",
    );
    expect(safeProviderMessage("x".repeat(500))).toHaveLength(160);
    expect(safeProviderMessage(undefined)).toBeNull();
    const h = new Headers({ "Retry-After": "7", "set-cookie": "no", "x-ratelimit-reset-tokens": "1s" });
    expect(rateLimitHeaders(h)).toEqual({ "retry-after": "7", "x-ratelimit-reset-tokens": "1s" });
    expect(rateLimitHeaders(new Headers())).toBeNull();
  });

  it("a provider that sends headers and then stalls the body cannot hold the call past the budget", async () => {
    // fetch resolves, the body never finishes, and the signal is ignored:
    // only the server's own deadline can end this.
    const stalled = () =>
      new Response(new ReadableStream({ start() {} }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => stalled()));
    const started = Date.now();
    const result = await runTranscription({ audioBase64: AUDIO, mimeType: "audio/wav" }, LIMITS);
    expect(Date.now() - started).toBeLessThan(LIMITS.totalBudgetMs + 150);
    expect(result).toMatchObject({ transcript: null, errorCategory: "timeout" });
  });

  it("a rejection body that stalls is bounded too", async () => {
    const stalled = () => new Response(new ReadableStream({ start() {} }), { status: 401 });
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => stalled()));
    const started = Date.now();
    const result = await runTranscription({ audioBase64: AUDIO, mimeType: "audio/wav" }, LIMITS);
    expect(Date.now() - started).toBeLessThan(LIMITS.totalBudgetMs + 150);
    expect(result.diagnostics).toMatchObject({ providerStatus: 401, providerError: "http_401" });
  });

  it("the browser waits for the whole server budget plus 3 s, never longer", () => {
    expect(STT_CLIENT_TIMEOUT_MS).toBe(STT_RETRY.totalBudgetMs + 3000);
  });
});

// ---------------------------------------------------------------------------

const SR = 16000;
function tone(ms: number, amp: number): Float32Array {
  const n = (x: number) => Math.round((x * SR) / 1000);
  const out = new Float32Array(n(600 + ms + 900));
  for (let i = 0; i < n(ms); i++) out[n(600) + i] = amp * Math.sin((2 * Math.PI * 220 * i) / SR);
  return out;
}
const speech: RawRecording = { pcm: tone(400, 0.2), sampleRate: SR };

function reply(
  transcript: string | null,
  diagnostics: Partial<NonNullable<VoiceTranscription["diagnostics"]>> = {},
  errorCategory: string | null = null,
): VoiceTranscription {
  return {
    transcript,
    errorCategory,
    diagnostics: {
      providerStatus: 200,
      providerLatencyMs: 300,
      audioBytes: 9000,
      mimeReceived: "audio/wav",
      extensionSent: "wav",
      providerError: null,
      noSpeechProb: 0.01,
      avgLogprob: -0.2,
      segmentCount: 1,
      retryCount: 0,
      model: "whisper-large-v3-turbo",
      serverTotalMs: 280,
      attemptMs: [270],
      rateLimit: { "x-ratelimit-remaining-requests": "17", "x-ratelimit-reset-requests": "9s" },
      ...diagnostics,
    },
  };
}
const rejected429 = (rateLimit: Record<string, string> | null) =>
  reply(
    null,
    {
      providerStatus: 429,
      providerError: "rate_limit_exceeded",
      providerErrorMessage: "Rate limit reached ... Please try again in 2.5s.",
      rateLimit,
    },
    "upstream_rejected",
  );

/** A fake clock that only moves when the runner sleeps or a call takes time. */
function clock() {
  let t = 0;
  const sleeps: number[] = [];
  return {
    now: () => t,
    sleep: async (ms: number) => {
      sleeps.push(ms);
      t += ms;
    },
    advance: (ms: number) => (t += ms),
    sleeps,
  };
}

describe("T1 client: one call at a time, a gap, and one wait for a rate limit", () => {
  const three = ["safe-default", "silero-400", "silero-700"].map((n) => sttConfigByName(n)!);

  it("calls never overlap and are at least gapMs apart", async () => {
    const c = clock();
    let inFlight = 0;
    let maxInFlight = 0;
    const starts: number[] = [];
    const ends: number[] = [];
    const deps: SweepDeps = {
      record: async () => speech,
      transcribe: async () => {
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
        starts.push(c.now());
        await Promise.resolve();
        c.advance(400);
        ends.push(c.now());
        inFlight--;
        return reply("B.");
      },
      now: c.now,
      sleep: c.sleep,
      gapMs: SWEEP_GAP_MS,
    };
    await runSweepPrompt("letters", 1, three, deps);
    expect(maxInFlight).toBe(1);
    expect(starts).toHaveLength(3);
    for (let i = 1; i < starts.length; i++) {
      expect(starts[i] - ends[i - 1]).toBeGreaterThanOrEqual(SWEEP_GAP_MS);
    }
    expect(SWEEP_GAP_MS).toBe(2000);
  });

  it("the gap carries over between prompts that share one pacing state", async () => {
    const c = clock();
    const starts: number[] = [];
    const deps: SweepDeps = {
      record: async () => speech,
      transcribe: async () => {
        starts.push(c.now());
        c.advance(300);
        return reply("A.");
      },
      now: c.now,
      sleep: c.sleep,
      gapMs: 1500,
      pacing: newPacingState(),
    };
    await runSweepPrompt("letters", 0, [three[0]], deps);
    await runSweepPrompt("letters", 1, [three[0]], deps);
    expect(starts[1] - starts[0]).toBe(1800);
  });

  it("on 429: shows a rate-limit wait for the time Groq names, retries once, and the row is the retry's", async () => {
    const c = clock();
    const waits: [string, number][] = [];
    const transcribe = vi
      .fn()
      .mockResolvedValueOnce(rejected429({ "retry-after": "3", "x-ratelimit-reset-requests": "2.5s" }))
      .mockResolvedValueOnce(reply("A."));
    const [row] = await runSweepPrompt("letters", 0, [three[0]], {
      record: async () => speech,
      transcribe,
      now: c.now,
      sleep: c.sleep,
      onWait: (reason, ms) => waits.push([reason, ms]),
    });
    expect(transcribe).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([["rate_limit", 3000]]);
    expect(row).toMatchObject({
      verdict: "accepted",
      heard: "A.",
      httpStatus: 200,
      rateLimitWaitMs: 3000,
      rateLimitRemaining: "17",
    });
  });

  it("throttled twice: a technical row that says 429 and why, and no third call", async () => {
    const c = clock();
    const transcribe = vi.fn().mockResolvedValue(rejected429(null));
    const [row] = await runSweepPrompt("letters", 14, [sttConfigByName("silero-700")!], {
      record: async () => speech,
      transcribe,
      now: c.now,
      sleep: c.sleep,
    });
    expect(transcribe).toHaveBeenCalledTimes(2);
    expect(c.sleeps).toEqual([DEFAULT_RATE_LIMIT_WAIT_MS]);
    expect(row).toMatchObject({
      config: "silero-700",
      verdict: "technical",
      failureClass: "provider_rejected",
      httpStatus: 429,
      providerError: "rate_limit_exceeded",
      providerMessage: "Rate limit reached ... Please try again in 2.5s.",
      rateLimitWaitMs: DEFAULT_RATE_LIMIT_WAIT_MS,
    });
  });

  it("when Groq says no requests are left, the NEXT call waits for the reset", async () => {
    const c = clock();
    const waits: [string, number][] = [];
    const transcribe = vi
      .fn()
      .mockResolvedValueOnce(
        reply("A.", {
          rateLimit: { "x-ratelimit-remaining-requests": "0", "x-ratelimit-reset-requests": "4s" },
        }),
      )
      .mockResolvedValueOnce(reply("A."));
    const rows = await runSweepPrompt("letters", 0, three.slice(0, 2), {
      record: async () => speech,
      transcribe,
      now: c.now,
      sleep: c.sleep,
      gapMs: 1000,
      onWait: (reason, ms) => waits.push([reason, ms]),
    });
    expect(waits).toEqual([["rate_limit", 4000]]);
    expect(rows.map((r) => r.rateLimitWaitMs)).toEqual([null, 4000]);
  });

  it("a reply that never comes is a client_timeout row after the client limit, not a hang", async () => {
    const started = Date.now();
    const [row] = await runSweepPrompt("letters", 0, [three[0]], {
      record: async () => speech,
      transcribe: () => new Promise<VoiceTranscription>(() => undefined),
      clientTimeoutMs: 80,
    });
    expect(Date.now() - started).toBeLessThan(1000);
    expect(row).toMatchObject({ verdict: "technical", failureClass: "client_timeout", heard: null });
  });

  it("a thrown network error stays a network row", async () => {
    const [row] = await runSweepPrompt("letters", 0, [three[0]], {
      record: async () => speech,
      transcribe: async () => {
        throw new TypeError("Failed to fetch");
      },
    });
    expect(row).toMatchObject({ verdict: "technical", failureClass: "network" });
  });

  it("rows carry server time, attempt times, model and take", async () => {
    const [row] = await runSweepPrompt(
      "letters",
      0,
      [sttConfigByName("model-v3")!],
      {
        record: async () => speech,
        transcribe: async () =>
          reply("A.", { model: "whisper-large-v3", serverTotalMs: 7900, attemptMs: [5000, 2650] }),
      },
      3,
    );
    expect(row).toMatchObject({
      take: 3,
      model: "whisper-large-v3",
      serverMs: 7900,
      attemptMs: "5000+2650",
    });
  });

  it("Groq durations and Retry-After are read correctly and capped", () => {
    expect(parseDurationMs("2m59.56s")).toBe(179560);
    expect(parseDurationMs("7.66s")).toBe(7660);
    expect(parseDurationMs("120ms")).toBe(120);
    expect(parseDurationMs("1h2m3s")).toBe(3723000);
    expect(parseDurationMs("3")).toBe(3000);
    expect(parseDurationMs("soon")).toBeNull();
    expect(parseDurationMs("")).toBeNull();
    expect(rateLimitWaitMs({ "x-ratelimit-reset-requests": "2m59.56s" })).toBe(
      MAX_RATE_LIMIT_WAIT_MS,
    );
    expect(rateLimitWaitMs({ "retry-after": "2", "x-ratelimit-reset-requests": "9s" })).toBe(2000);
    expect(rateLimitWaitMs(null)).toBeNull();
  });
});

describe("T1 rounds: every configuration in every round, bigger control rounds", () => {
  it.each<SweepRound>(["letters", "silence", "noise"])(
    "all %s rows: every configuration runs",
    async (round) => {
      const rows = await runSweepPrompt(round, 0, STT_CONFIGS, {
        record: async () => speech,
        transcribe: async (r) => reply("A.", { model: r.model }),
      });
      expect(rows.map((r) => r.config).sort()).toEqual(STT_CONFIGS.map((c) => c.name).sort());
      expect(new Set(rows.map((r) => r.round))).toEqual(new Set([round]));
    },
  );

  it("silence and noise default to 10 attempts each; under 20 is too small to trust", () => {
    expect(SILENCE_ROUND_SIZE).toBe(10);
    expect(NOISE_ROUND_SIZE).toBe(10);
    expect(MIN_TRUSTED_CONTROLS).toBe(20);
    expect(SILENCE_ROUND_SIZE + NOISE_ROUND_SIZE).toBeGreaterThanOrEqual(MIN_TRUSTED_CONTROLS);
  });

  it("the CSV carries the new columns", async () => {
    const rows = await runSweepPrompt("letters", 0, [sttConfigByName("safe-default")!], {
      record: async () => speech,
      transcribe: async () => rejected429({ "x-ratelimit-remaining-requests": "0" }),
      sleep: async () => undefined,
    });
    const [header, line] = rowsToCsv(rows).split("\n");
    for (const col of [
      "take",
      "model",
      "httpStatus",
      "providerError",
      "providerMessage",
      "rateLimitRemaining",
      "rateLimitReset",
      "serverMs",
      "attemptMs",
      "rateLimitWaitMs",
    ]) {
      expect(header.split(",")).toContain(col);
    }
    expect(line).toContain(",429,rate_limit_exceeded,");
  });
});
