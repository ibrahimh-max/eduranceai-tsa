import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cancelAudioChannel, playAudioFile } from "./playFile";

class FakeAudio {
  static instances: FakeAudio[] = [];
  volume = 1;
  currentTime = 0;
  paused = false;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(readonly src: string) {
    FakeAudio.instances.push(this);
  }

  play() {
    return Promise.resolve();
  }

  pause() {
    this.paused = true;
  }
}

const originalAudio = globalThis.Audio;

describe("cancellable audio channels", () => {
  beforeEach(() => {
    FakeAudio.instances = [];
    globalThis.Audio = FakeAudio as unknown as typeof Audio;
  });

  afterEach(() => {
    cancelAudioChannel("voice");
    globalThis.Audio = originalAudio;
  });

  it("replaces and settles the old voice clip before the new one plays", async () => {
    const first = playAudioFile("/first.mp3", { channel: "voice" });
    const second = playAudioFile("/second.mp3", { channel: "voice" });
    expect(FakeAudio.instances[0]?.paused).toBe(true);
    expect(await first).toBe(false);
    FakeAudio.instances[1]?.onended?.();
    expect(await second).toBe(true);
  });

  it("explicit cancellation stops and settles active playback", async () => {
    const playback = playAudioFile("/teacher.mp3", { channel: "voice" });
    cancelAudioChannel("voice");
    expect(FakeAudio.instances[0]?.paused).toBe(true);
    expect(FakeAudio.instances[0]?.currentTime).toBe(0);
    expect(await playback).toBe(false);
  });
});
