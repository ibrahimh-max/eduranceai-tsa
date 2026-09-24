import { afterEach, describe, expect, it, vi } from "vitest";

const playAudioFile = vi.hoisted(() => vi.fn(async () => true));
vi.mock("./playFile", () => ({ playAudioFile }));

import { SFX } from "@/data/audio/sfx";
import { effectForPhase } from "@/modules/learnerScene/effectForPhase";
import { isSfxEnabled, playSfx, setSfxEnabled } from "./sfx";

const original = { ...SFX.correct };

afterEach(() => {
  SFX.correct = { ...original };
  setSfxEnabled(true);
  playAudioFile.mockClear();
});

describe("interaction sound effects", () => {
  it("skips an effect whose file hasn't been supplied — no request at all", () => {
    SFX.correct = { ...original, file: null };
    playSfx("correct");
    expect(playAudioFile).not.toHaveBeenCalled();
  });

  it("plays a supplied effect well below spoken-word volume", () => {
    SFX.correct = { file: "sfx/correct.mp3", volume: 0.35, source: "confirmation_001.ogg" };
    playSfx("correct");
    expect(playAudioFile).toHaveBeenCalledWith("/audio/sfx/correct.mp3", { volume: 0.35 });
    for (const effect of Object.values(SFX)) expect(effect.volume).toBeLessThan(0.5);
  });

  it("is silent while the learner has effects switched off", () => {
    SFX.correct = { file: "sfx/correct.mp3", volume: 0.35, source: "confirmation_001.ogg" };
    setSfxEnabled(false);
    expect(isSfxEnabled()).toBe(false);
    playSfx("correct");
    expect(playAudioFile).not.toHaveBeenCalled();
  });

  it("never throws when a file fails to load", async () => {
    SFX.correct = { file: "sfx/missing.mp3", volume: 0.35, source: "confirmation_001.ogg" };
    playAudioFile.mockResolvedValueOnce(false);
    expect(() => playSfx("correct")).not.toThrow();
  });
});

describe("effectForPhase", () => {
  it("maps each reinforced moment to its effect", () => {
    expect(effectForPhase("processing", "correct")).toBe("correct");
    expect(effectForPhase("processing", "incorrect")).toBe("gentle");
    expect(effectForPhase("processing", "technical-failure")).toBe("gentle");
    expect(effectForPhase("correct", "complete")).toBe("milestone");
  });

  it("never plays on first render or without a transition", () => {
    expect(effectForPhase(null, "correct")).toBeNull();
    expect(effectForPhase("correct", "correct")).toBeNull();
  });

  it("stays silent for every other phase — no ambient or automatic sound", () => {
    for (const phase of [
      "intro",
      "listen",
      "ready",
      "listening",
      "processing",
      "remediation",
    ] as const) {
      expect(effectForPhase("intro", phase)).toBeNull();
    }
  });
});
