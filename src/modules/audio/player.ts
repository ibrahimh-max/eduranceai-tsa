// Runtime audio playback — plays pre-generated ElevenLabs clips shipped
// as static files under public/audio/, falling back to the browser's
// speechSynthesis when a clip hasn't been generated yet (or fails to
// load). Same "enhancement, never a dependency" contract as
// modules/reading's Sarvam STT integration (see
// src/lib/readingSpeech.functions.ts's header comment): the app works
// identically with zero MP3s present, and gets quietly better the moment
// scripts/generate-audio.ts has produced them.
//
// This module never calls the ElevenLabs API itself and never needs an
// API key — only scripts/generate-audio.ts does that, offline.

import { getAudioClip } from "@/data/audio/manifest";

function speak(text: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
    // Deferred by a tick — an immediate speak() right after cancel() can be
    // silently dropped in Chromium, same race reading.tsx's own speak()
    // already works around.
    window.setTimeout(() => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "en-IN";
      u.rate = 0.85;
      u.pitch = 1.05;
      window.speechSynthesis?.speak(u);
    }, 0);
  } catch {
    /* no-op */
  }
}

/** Plays the clip registered under `id` in the audio manifest: the
 *  pre-generated MP3 if `public/audio/<file>` exists, otherwise
 *  speechSynthesis reading the manifest's `text` for that id. No-ops
 *  silently for an id the manifest doesn't know — nothing to play, and
 *  nothing meaningful to fall back to either. */
export function playClip(id: string): void {
  const clip = getAudioClip(id);
  if (!clip) return;

  try {
    const audio = new Audio(`/audio/${clip.file}`);
    audio.onerror = () => speak(clip.text);
    void audio.play().catch(() => speak(clip.text));
  } catch {
    speak(clip.text);
  }
}
