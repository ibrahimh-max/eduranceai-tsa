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
import { cancelSpeech, speak } from "@/modules/voiceTutor/speak";
import { cancelAudioChannel, playAudioFile } from "./playFile";

let playbackGeneration = 0;

/** Stops the shared spoken-audio channel. Effects use a separate channel and
 * are intentionally unaffected. Settling the old request prevents a stale
 * controller from remaining in its talking state. */
export function cancelClipPlayback(): void {
  playbackGeneration += 1;
  cancelAudioChannel("voice");
  cancelSpeech();
}

/** Plays the clip registered under `id` in the audio manifest: the
 *  pre-generated MP3 if `public/audio/<file>` exists, otherwise
 *  speechSynthesis reading the manifest's `text` for that id. No-ops
 *  silently for an id the manifest doesn't know — nothing to play, and
 *  nothing meaningful to fall back to either.
 *
 *  The returned promise settles when playback (or its TTS fallback)
 *  finishes, and never rejects. It carries no timing data — a caller that
 *  wants to highlight along with the audio gets "started"/"finished" only.
 *
 *  `speechFallback: false` never uses the browser voice: a missing or failing
 *  clip is simply silent. Edu's dialogue always passes it, so Edu never switches
 *  to a robotic voice mid-lesson. */
export async function playClip(
  id: string,
  { speechFallback = true }: { speechFallback?: boolean } = {},
): Promise<void> {
  const clip = getAudioClip(id);
  if (!clip) return;
  cancelClipPlayback();
  const generation = playbackGeneration;
  if (clip.available === false) {
    if (speechFallback) await speak(clip.text);
    return;
  }
  const played = await playAudioFile(`/audio/${clip.file}`, { channel: "voice" });
  if (!played && speechFallback && generation === playbackGeneration) await speak(clip.text);
}
