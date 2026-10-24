// T7: nova-3 readiness, and why the sweep's "deepgram-nova-3" rows ran as
// nova-2. The whole path is exercised: sweep configuration -> request ->
// the server function's own input parser -> runTranscription.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseTranscriptionInput, runTranscription } from "../src/lib/readingSpeech.functions";
import { DEEPGRAM_BOOST_TERMS } from "../src/lib/stt/deepgram";
import { sttConfigByName } from "../src/modules/voiceTutor/sttConfig";
import { runSweepPrompt, type TranscribeRequest } from "../src/modules/voiceTutor/sweep/sweepRunner";
import { rowsToCsv } from "../src/modules/voiceTutor/sweep/sweepModel";

const DG_KEY = "0123456789abcdef0123456789abcdef01234567";
const listen = (transcript: string) =>
  new Response(JSON.stringify({ results: { channels: [{ alternatives: [{ transcript, confidence: 0.9 }] }] } }), { status: 200 });

const pcm = new Float32Array(32000);
for (let i = 0; i < 6400; i++) pcm[9600 + i] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / 16000);

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  process.env.DEEPGRAM_API_KEY = DG_KEY;
  fetchMock = vi.fn().mockImplementation(async () => listen("tee"));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const k of ["DEEPGRAM_API_KEY", "DEEPGRAM_MODEL", "STT_ALLOW_OVERRIDE"]) delete process.env[k];
});
const sentUrl = (i = 0) => new URL(String(fetchMock.mock.calls[i][0]));

describe("T7 DEEPGRAM_MODEL=nova-3", () => {
  it("sends keyterm (the spoken forms, no weights) and never keywords", async () => {
    process.env.DEEPGRAM_MODEL = "nova-3";
    const r = await runTranscription({ audioBase64: Buffer.from("RIFFxxxxWAVE").toString("base64"), mimeType: "audio/wav", itemKind: "letter" } as never);
    const u = sentUrl();
    expect(u.searchParams.get("model")).toBe("nova-3");
    expect(u.searchParams.getAll("keywords")).toEqual([]);
    expect(u.searchParams.getAll("keyterm")).toEqual([...DEEPGRAM_BOOST_TERMS]);
    expect(u.searchParams.getAll("keyterm").some((t) => t.includes(":"))).toBe(false);
    expect(u.searchParams.getAll("keyterm").every((t) => t.length > 1)).toBe(true); // no bare letters
    expect(r.diagnostics).toMatchObject({ model: "nova-3", boosting: true });
    expect(r.diagnostics!.providerQuery).not.toContain("keywords=");
  });
});

/** The sweep, with its requests sent through the real server path. */
async function sweepThroughServer(configName: string) {
  const requests: TranscribeRequest[] = [];
  const rows = await runSweepPrompt("letters", 19, [sttConfigByName(configName)!], {
    record: async () => ({ pcm, sampleRate: 16000 }),
    transcribe: async (request) => {
      requests.push(request);
      // What the server function does with the client's data.
      return runTranscription(parseTranscriptionInput(JSON.parse(JSON.stringify(request)))) as never;
    },
  });
  return { requests, row: rows[0] };
}

describe("T7 why deepgram-nova-3 rows ran as nova-2", () => {
  it("the sweep sends the override and the server receives it intact (no bug in sending)", async () => {
    const { requests } = await sweepThroughServer("deepgram-nova-3");
    expect(requests[0].override).toEqual({ provider: "deepgram", model: "nova-3", boosting: true });
    expect(parseTranscriptionInput(JSON.parse(JSON.stringify(requests[0]))).override).toEqual({
      provider: "deepgram",
      model: "nova-3",
      boosting: true,
    });
  });

  it("with STT_ALLOW_OVERRIDE off (the default) the server ignores it: exactly the observed nova-2 + overrideApplied=false", async () => {
    const { row } = await sweepThroughServer("deepgram-nova-3");
    expect(sentUrl().searchParams.get("model")).toBe("nova-2");
    expect(row).toMatchObject({
      config: "deepgram-nova-3",
      model: "nova-2",
      overrideApplied: false,
      overrideRequested: true,
      overrideReceived: true,
    });
    expect(row.overrideWarning).toMatch(/^OVERRIDE NOT APPLIED: the server has STT_ALLOW_OVERRIDE off; this row ran as deepgram nova-2/);
  });

  it("with STT_ALLOW_OVERRIDE=true it runs as nova-3 with keyterm, and no warning", async () => {
    process.env.STT_ALLOW_OVERRIDE = "true";
    const { row } = await sweepThroughServer("deepgram-nova-3");
    expect(sentUrl().searchParams.get("model")).toBe("nova-3");
    expect(sentUrl().searchParams.getAll("keyterm").length).toBeGreaterThan(10);
    expect(row).toMatchObject({ model: "nova-3", overrideApplied: true, overrideRequested: true, overrideWarning: null });
  });

  it("an override the server never received (an older deployment) gets its own warning", async () => {
    const rows = await runSweepPrompt("letters", 19, [sttConfigByName("deepgram-nova-3")!], {
      record: async () => ({ pcm, sampleRate: 16000 }),
      transcribe: async () => ({ transcript: "tee", errorCategory: null, diagnostics: { provider: "deepgram", model: "nova-2" } as never }),
    });
    expect(rows[0]).toMatchObject({ overrideRequested: true, overrideReceived: false });
    expect(rows[0].overrideWarning).toMatch(/^OVERRIDE NOT RECEIVED by the server/);
  });

  it("configurations without an override never warn", async () => {
    const { row } = await sweepThroughServer("safe-default");
    expect(row).toMatchObject({ overrideRequested: false, overrideWarning: null });
  });

  it("the panel CSV carries the warning in its own column", async () => {
    const { row } = await sweepThroughServer("deepgram-nova-3");
    const [header, line] = rowsToCsv([row], true, true).split("\n");
    expect(header.split(",")).toContain("overrideWarning");
    expect(line).toContain("OVERRIDE NOT APPLIED");
  });
});
