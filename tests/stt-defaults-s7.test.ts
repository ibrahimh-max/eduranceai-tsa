import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_STT_CONFIG_NAME,
  STT_CONFIGS,
  activeSttConfig,
  sttConfigByName,
} from "../src/modules/voiceTutor/sttConfig";
import { safestConfig, type ConfigSummary } from "../src/modules/voiceTutor/sweep/sweepModel";

afterEach(() => vi.unstubAllEnvs());

describe("S7 the default is the safest known configuration", () => {
  it("no prompt, loudness capture, browser-default mic, turbo model, you-for-U on", () => {
    expect(DEFAULT_STT_CONFIG_NAME).toBe("safe-default");
    expect(activeSttConfig(undefined)).toEqual({
      name: "safe-default",
      description: "No hint, temperature 0, loudness capture, turbo model",
      model: "whisper-large-v3-turbo",
      sendHint: false,
      capture: "loudness",
      mic: null,
      acceptYouForU: true,
    });
  });
  it("every other option is off by default: only an explicit name switches it", () => {
    for (const c of STT_CONFIGS.slice(1)) expect(c.name).not.toBe(DEFAULT_STT_CONFIG_NAME);
    expect(activeSttConfig("").name).toBe("safe-default");
    expect(activeSttConfig("not-a-config").name).toBe("safe-default");
  });
  it("one place to switch: VITE_STT_CONFIG (or DEFAULT_STT_CONFIG_NAME)", () => {
    vi.stubEnv("VITE_STT_CONFIG", "silero-700");
    expect(activeSttConfig().name).toBe("silero-700");
    vi.stubEnv("VITE_STT_CONFIG", "typo");
    expect(activeSttConfig().name).toBe("safe-default");
  });
  it("configuration names are unique", () => {
    const names = STT_CONFIGS.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
    expect(sttConfigByName("hint-on")?.sendHint).toBe(true);
  });
});

describe("S7 the sweep marks the safest configuration only from data", () => {
  const s = (config: string, acceptedPct: number | null, falseAcceptPct: number | null) =>
    ({ config, acceptedPct, falseAcceptPct }) as ConfigSummary;
  it("fewest false accepts first, then most accepted; null without data", () => {
    expect(safestConfig([])).toBeNull();
    expect(safestConfig([s("a", 95, null)])).toBeNull();
    expect(
      safestConfig([s("loud-but-leaky", 98, 10), s("careful", 88, 0), s("best", 93, 0)])?.config,
    ).toBe("best");
  });
});
