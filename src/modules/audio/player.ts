// Runtime audio playback — plays pre-generated ElevenLabs clips shipped
// as static files under public/audio/, falling back to the browser's
// speechSynthesis when a clip hasn't been generated yet (or fails to
// load). Same "enhancement, never a dependency" contract as
// modules/reading's Groq STT integration (see
// src/lib/readingSpeech.functions.ts's header comment): the app works
// identically with zero MP3s present, and gets quietly better the moment
// scripts/generate-audio.ts has produced them.
//
// This module never calls the ElevenLabs API itself and never needs an
// API key — only scripts/generate-audio.ts does that, offline.

import { getAudioClip } from "@/data/audio/manifest";
import { speak } from "@/modules/voiceTutor/speak";

/** Plays the clip registered under `id` in the audio manifest: the
 *  pre-generated MP3 if `public/audio/<file>` exists, otherwise
 *  speechSynthesis reading the manifest's `text` for that id. No-ops
 *  silently for an id the manifest doesn't know — nothing to play, and
 *  nothing meaningful to fall back to either.
 *
 *  The returned promise settles when playback (or its TTS fallback)
 *  finishes, and never rejects. It carries no timing data — a caller that
 *  wants to highlight along with the audio gets "started"/"finished" only. */
export function playClip(id: string): Promise<void> {
  const clip = getAudioClip(id);
  if (!clip) return Promise.resolve();

  return new Promise((resolve) => {
    let fellBack = false;
    const fallback = () => {
      if (fellBack) return;
      fellBack = true;
      void speak(clip.text).then(resolve);
    };
    try {
      const audio = new Audio(`/audio/${clip.file}`);
      audio.onended = () => resolve();
      audio.onerror = fallback;
      void audio.play().catch(fallback);
    } catch {
      fallback();
    }
  });
}
