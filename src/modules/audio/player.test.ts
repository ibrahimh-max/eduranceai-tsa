// playClip's precedence: the pre-generated ElevenLabs MP3 whenever the clip
// is registered, speechSynthesis only when playback genuinely fails. The
// regression these cover is an unregistered id, which returns early and
// plays nothing at all — not the MP3, and not the spoken fallback either.

import { afterEach, describe, expect, it, vi } from "vitest";

const playAudioFile = vi.hoisted(() => vi.fn(async () => true));
const speak = vi.hoisted(() => vi.fn(async () => {}));
const cancelSpeech = vi.hoisted(() => vi.fn());
const cancelAudioChannel = vi.hoisted(() => vi.fn());
vi.mock("./playFile", () => ({ playAudioFile, cancelAudioChannel }));
vi.mock("@/modules/voiceTutor/speak", () => ({ speak, cancelSpeech }));

import { playClip } from "./player";

afterEach(() => {
  playAudioFile.mockReset();
  playAudioFile.mockResolvedValue(true);
  speak.mockReset();
});

describe("playClip", () => {
  it("plays the pre-generated sentence MP3 and never speaks over it", async () => {
    await playClip("sentence-a-pig-is-big");
    expect(playAudioFile).toHaveBeenCalledWith("/audio/sentence-a-pig-is-big.mp3", {
      channel: "voice",
    });
    expect(speak).not.toHaveBeenCalled();
  });

  it("falls back to speech for a sentence only when its file fails to play", async () => {
    playAudioFile.mockResolvedValueOnce(false);
    await playClip("sentence-a-pig-is-big");
    expect(playAudioFile).toHaveBeenCalledWith("/audio/sentence-a-pig-is-big.mp3", {
      channel: "voice",
    });
    expect(speak).toHaveBeenCalledWith("A pig is big.");
  });

  it("still prefers the file for letters and words", async () => {
    await playClip("letter-a");
    await playClip("word-cat");
    expect(playAudioFile).toHaveBeenNthCalledWith(1, "/audio/letter-a.mp3", {
      channel: "voice",
    });
    expect(playAudioFile).toHaveBeenNthCalledWith(2, "/audio/word-cat.mp3", {
      channel: "voice",
    });
    expect(speak).not.toHaveBeenCalled();
  });

  it("plays the shared file for items that are read aloud identically", async () => {
    await playClip("lowercase-a");
    await playClip("blend-cat");
    expect(playAudioFile).toHaveBeenNthCalledWith(1, "/audio/letter-a.mp3", {
      channel: "voice",
    });
    expect(playAudioFile).toHaveBeenNthCalledWith(2, "/audio/word-cat.mp3", {
      channel: "voice",
    });
  });

  it("attempts every reading stage rather than silently skipping one", async () => {
    // The shipped bug: an unregistered id resolved to null, so playClip
    // returned before requesting anything AND before speaking.
    for (const id of ["letter-a", "lowercase-a", "sound-a", "blend-cat", "word-cat"]) {
      playAudioFile.mockClear();
      await playClip(id);
      expect(playAudioFile, `${id} requested no audio`).toHaveBeenCalledTimes(1);
    }
  });

  it("stays silent for an id the manifest genuinely does not know", async () => {
    await playClip("not-a-real-clip");
    expect(playAudioFile).not.toHaveBeenCalled();
    expect(speak).not.toHaveBeenCalled();
  });
});
