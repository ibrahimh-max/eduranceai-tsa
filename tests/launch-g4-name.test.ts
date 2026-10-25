// G4 (launch fixes): Edu says the learner's name. The server function (a clip
// for the normalised name, made once and stored) with a mocked voice service,
// the browser fallback chain (stored clip, generated clip, browser voice, text
// only), the 1-second limit, the greeting order, and that names never reach
// the logs.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  elevenLabsSynthesizer,
  getNameClip,
  memoryNameClipStore,
  type NameClipResult,
} from "../src/lib/nameClip/core";
import { runNameClip } from "../src/lib/nameClip.functions";
import {
  NAME_RESPELLINGS,
  nameClipKey,
  spokenFormOfName,
} from "../src/modules/edu/personalization/nameRespelling";
import { NAME_CLIP_WAIT_MS, sayLearnerName, type NameVoiceDeps } from "../src/modules/edu/dialogue/nameVoice";
import { TeacherDialogueController } from "../src/modules/edu/dialogue/teacherController";
import { preferredVoice } from "../src/modules/voiceTutor/speak";

const MP3 = new Uint8Array([0xff, 0xfb, 0x90, 0x44, 1, 2, 3]);
const B64 = Buffer.from(MP3).toString("base64");
let logs: string[] = [];

beforeEach(() => {
  logs = [];
  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      logs.push(args.map(String).join(" "));
    });
  }
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  delete process.env.ELEVENLABS_API_KEY;
});

describe("G4 the name and its spoken form", () => {
  it("one clip per normalised first name; a respelling table for pronunciation", () => {
    expect(nameClipKey("  asha Singh")).toBe("asha");
    expect(nameClipKey("ASHA")).toBe("asha");
    expect(nameClipKey("123")).toBeNull();
    expect(spokenFormOfName("aarav")).toBe(NAME_RESPELLINGS.aarav);
    expect(spokenFormOfName("Ishaan Rao")).toBe("Ee-shaan");
    expect(spokenFormOfName("Meera")).toBe("Meera"); // not in the table: as typed
    expect(Object.keys(NAME_RESPELLINGS).length).toBeGreaterThanOrEqual(8);
  });
});

describe("G4 the server function (mocked voice service)", () => {
  it("stored clip first; otherwise made once with the voice service, then stored", async () => {
    const store = memoryNameClipStore();
    const synthesize = vi.fn(async () => MP3);
    expect(await getNameClip("Asha", { store, synthesize })).toEqual({
      status: "generated",
      audioBase64: B64,
      mimeType: "audio/mpeg",
    });
    expect(await getNameClip("asha", { store, synthesize })).toMatchObject({ status: "stored", audioBase64: B64 });
    expect(synthesize).toHaveBeenCalledTimes(1);
    expect(synthesize).toHaveBeenCalledWith("Asha");
  });

  it("no voice service: unavailable; not a name: invalid; a failing service: failed", async () => {
    const store = memoryNameClipStore();
    expect(await getNameClip("Asha", { store, synthesize: null })).toMatchObject({ status: "unavailable" });
    expect(await getNameClip("", { store, synthesize: null })).toMatchObject({ status: "invalid" });
    const failing = vi.fn(async () => {
      throw new Error("voice service 500");
    });
    expect(await getNameClip("Asha", { store, synthesize: failing })).toMatchObject({ status: "failed" });
  });

  it("the voice service is asked with the respelled name and the shipped voice settings", async () => {
    const fetchImpl = vi.fn(async () => new Response(MP3, { status: 200 }));
    const bytes = await elevenLabsSynthesizer("test-key", "voice-1", fetchImpl as never)("Aa-ruv");
    expect(bytes).toEqual(MP3);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.elevenlabs.io/v1/text-to-speech/voice-1");
    expect(JSON.parse(String(init.body))).toMatchObject({ text: "Aa-ruv", model_id: "eleven_multilingual_v2" });
  });

  it("runNameClip: without ELEVENLABS_API_KEY nothing is called; with it, once per name", async () => {
    const fetchMock = vi.fn(async () => new Response(MP3, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await runNameClip({ name: "Kabir" })).toMatchObject({ status: "unavailable" });
    expect(fetchMock).not.toHaveBeenCalled();
    process.env.ELEVENLABS_API_KEY = "test-key-not-real";
    expect(await runNameClip({ name: "Kabir" })).toMatchObject({ status: "generated" });
    expect(await runNameClip({ name: "kabir " })).toMatchObject({ status: "stored" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("never writes a name (or the key) to the logs, even when the service fails", async () => {
    process.env.ELEVENLABS_API_KEY = "test-key-not-real";
    vi.stubGlobal("fetch", vi.fn(async () => new Response("boom", { status: 500 })));
    expect(await runNameClip({ name: "Zoravar" })).toMatchObject({ status: "failed" });
    expect(logs.join("\n")).not.toMatch(/zoravar|test-key/i);
  });
});

function deps(over: Partial<NameVoiceDeps> = {}) {
  const calls: string[] = [];
  const cache = new Map<string, string>();
  const d: NameVoiceDeps = {
    fetchClip: vi.fn(async (): Promise<NameClipResult> => ({ status: "unavailable", audioBase64: null, mimeType: null })),
    playSrc: vi.fn(async (src: string) => (calls.push(`clip:${src.slice(0, 22)}`), true)),
    playPrefix: vi.fn(async () => false),
    speak: vi.fn(async (text: string) => (calls.push(`voice:${text}`), true)),
    cache: { get: (k) => cache.get(k) ?? null, set: (k, v) => void cache.set(k, v) },
    ...over,
  };
  return { d, calls, cache };
}

describe("G4 the fallback chain in the browser", () => {
  it("1. a stored clip on this device: no request; 'Welcome back,' then the name's clip", async () => {
    const { d, calls, cache } = deps();
    cache.set("asha", B64);
    expect(await sayLearnerName("Asha", true, d)).toBe("stored");
    expect(d.fetchClip).not.toHaveBeenCalled();
    expect(calls).toEqual(["voice:Welcome back,", "clip:data:audio/mpeg;base64"]);
  });

  it("1b. the server's stored clip, kept on this device for next time", async () => {
    const { d, cache } = deps({
      fetchClip: vi.fn(async () => ({ status: "stored" as const, audioBase64: B64, mimeType: "audio/mpeg" })),
    });
    expect(await sayLearnerName("Asha", true, d)).toBe("stored");
    expect(cache.get("asha")).toBe(B64);
  });

  it("2. made by the voice service when its key is set", async () => {
    const { d } = deps({
      fetchClip: vi.fn(async () => ({ status: "generated" as const, audioBase64: B64, mimeType: "audio/mpeg" })),
    });
    expect(await sayLearnerName("Asha", false, d)).toBe("generated");
  });

  it("the recorded prefix clip is used when it exists", async () => {
    const { d, calls } = deps({ playPrefix: vi.fn(async () => true) });
    d.cache.set("asha", B64);
    await sayLearnerName("Asha", true, d);
    expect(d.playPrefix).toHaveBeenCalledWith(true);
    expect(calls).toEqual(["clip:data:audio/mpeg;base64"]);
  });

  it("3. no key: the browser voice says 'Welcome back, <name>' (respelled)", async () => {
    const { d, calls } = deps();
    expect(await sayLearnerName("Aarav", true, d)).toBe("browser");
    expect(calls).toEqual([`voice:Welcome back, ${NAME_RESPELLINGS.aarav}`]);
    const fresh = deps();
    await sayLearnerName("Meera", false, fresh.d);
    expect(fresh.calls).toEqual(["voice:Hi, Meera"]);
  });

  it("4. no voice at all: text only (the bubble already shows the name)", async () => {
    const { d } = deps({ speak: vi.fn(async () => false) });
    expect(await sayLearnerName("Asha", true, d)).toBe("text");
  });

  it("never waits more than 1 second for the server; a late clip is kept for next time", async () => {
    vi.useFakeTimers();
    let answer!: (r: NameClipResult) => void;
    const { d, calls, cache } = deps({
      fetchClip: vi.fn(() => new Promise<NameClipResult>((resolve) => (answer = resolve))),
    });
    const said = sayLearnerName("Asha", true, d);
    await vi.advanceTimersByTimeAsync(NAME_CLIP_WAIT_MS - 1);
    expect(calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(await said).toBe("browser");
    expect(NAME_CLIP_WAIT_MS).toBeLessThanOrEqual(1000);
    answer({ status: "generated", audioBase64: B64, mimeType: "audio/mpeg" });
    await vi.advanceTimersByTimeAsync(0);
    expect(cache.get("asha")).toBe(B64);
  });

  it("prefers an en-IN device voice, else any English voice", () => {
    const v = (lang: string) => ({ lang, name: lang }) as SpeechSynthesisVoice;
    expect(preferredVoice([v("en-US"), v("en-IN"), v("hi-IN")])?.lang).toBe("en-IN");
    expect(preferredVoice([v("hi-IN"), v("en-GB")])?.lang).toBe("en-GB");
    expect(preferredVoice([v("hi-IN")])).toBeNull();
  });
});

describe("G4 the greeting plays name, clips and text in order", () => {
  it("'Welcome back,' + name first, then the recorded line; the bubble shows the sentence", async () => {
    const order: string[] = [];
    const controller = new TeacherDialogueController({
      play: async (line) => void order.push(`line:${line.id}`),
      cancel: () => {},
      sayName: async (name, returning) => void order.push(`name:${returning ? "Welcome back," : "Hi,"} ${name}`),
    });
    const line = await controller.handle({
      type: "lesson_started",
      context: "letter",
      spokenText: "Welcome back, Asha! Let's keep going with letters.",
      spokenName: "Asha",
      returningLearner: true,
    });
    expect(order[0]).toBe("name:Welcome back, Asha");
    expect(order[1]).toMatch(/^line:edu\.lesson_started\./);
    expect(line?.text).toBe("Welcome back, Asha! Let's keep going with letters.");
  });

  it("no name: only the recorded line (as before); other events never say the name", async () => {
    const sayName = vi.fn(async () => {});
    const controller = new TeacherDialogueController({ play: async () => {}, cancel: () => {}, sayName });
    await controller.handle({ type: "lesson_started", context: "letter" });
    await controller.handle({ type: "milestone", spokenName: "Asha" });
    expect(sayName).not.toHaveBeenCalled();
  });

  it("cancelling during the name stops the line too", async () => {
    let release!: () => void;
    const play = vi.fn(async () => {});
    const controller = new TeacherDialogueController({
      play,
      cancel: () => {},
      sayName: () => new Promise<void>((r) => (release = r)),
    });
    const pending = controller.handle({ type: "lesson_started", spokenName: "Asha" });
    controller.cancel();
    release();
    await pending;
    expect(play).not.toHaveBeenCalled();
  });
});
