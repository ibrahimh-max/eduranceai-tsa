// Generates every clip in the audio manifest (src/data/audio/manifest.ts)
// once, offline, via the ElevenLabs Text-to-Speech API, and writes them
// as static MP3s to public/audio/.
//
// This is the ONLY thing in the whole app that ever calls ElevenLabs.
// The API key is read from the environment here and never touches the
// browser — see src/modules/audio/player.ts, which only ever plays the
// MP3 files this script produces (or falls back to speechSynthesis if a
// file is missing). Running this script is a one-off/occasional build
// step, not something the running app does for itself.
//
// Usage:
//   ELEVENLABS_API_KEY=... node scripts/generate-audio.ts
//   ELEVENLABS_API_KEY=... node scripts/generate-audio.ts --force   (regenerate every clip)
//   ELEVENLABS_API_KEY=... node scripts/generate-audio.ts --category=edu_dialogue
//
// Optional: ELEVENLABS_VOICE_ID to pick a different voice (defaults to
// ElevenLabs' stock "Rachel" voice).

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { AUDIO_MANIFEST, type AudioClip } from "../src/data/audio/manifest.ts";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const AUDIO_DIR = join(SCRIPT_DIR, "..", "public", "audio");

const FORCE = process.argv.includes("--force");
const CATEGORY = process.argv
  .find((argument) => argument.startsWith("--category="))
  ?.slice("--category=".length);
const API_KEY = process.env.ELEVENLABS_API_KEY;
const VOICE_ID = process.env.ELEVENLABS_VOICE_ID || "21m00Tcm4TlvDq8ikWAM"; // ElevenLabs stock "Rachel"

async function generateClip(clip: AudioClip): Promise<void> {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}`, {
    method: "POST",
    headers: {
      "xi-api-key": API_KEY!,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text: clip.text,
      model_id: "eleven_multilingual_v2",
      voice_settings: { stability: 0.5, similarity_boost: 0.75 },
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`${res.status} ${res.statusText}${detail ? ` — ${detail.slice(0, 200)}` : ""}`);
  }

  const buffer = Buffer.from(await res.arrayBuffer());
  writeFileSync(join(AUDIO_DIR, clip.file), buffer);
}

async function main() {
  if (!API_KEY) {
    console.error(
      "ELEVENLABS_API_KEY is not set. This script is the only place that key is used — " +
        "see .env.example. Nothing was generated.",
    );
    process.exit(1);
  }

  if (!existsSync(AUDIO_DIR)) mkdirSync(AUDIO_DIR, { recursive: true });

  const generated: string[] = [];
  const skipped: string[] = [];
  const failed: Array<{ id: string; reason: string }> = [];
  // Several clips deliberately share one file when they are read aloud
  // identically (see manifest.ts) — generate each file once, not once per
  // clip that points at it, so --force doesn't pay for the same audio twice.
  const done = new Set<string>();

  const clips = CATEGORY
    ? AUDIO_MANIFEST.filter((clip) => clip.category === CATEGORY)
    : AUDIO_MANIFEST;
  if (CATEGORY && clips.length === 0) {
    console.error(`No audio manifest entries found for category: ${CATEGORY}`);
    process.exit(1);
  }

  for (const clip of clips) {
    const path = join(AUDIO_DIR, clip.file);
    if (done.has(clip.file) || (!FORCE && existsSync(path))) {
      skipped.push(clip.id);
      continue;
    }
    done.add(clip.file);

    try {
      await generateClip(clip);
      generated.push(clip.id);
      console.log(`generated  ${clip.id}`);
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      failed.push({ id: clip.id, reason });
      console.error(`failed     ${clip.id} — ${reason}`);
    }
  }

  console.log("");
  console.log(`Generated: ${generated.length}`);
  console.log(`Skipped (already exist): ${skipped.length}`);
  console.log(`Failed: ${failed.length}`);
  if (failed.length > 0) {
    console.log("");
    console.log("Failed clips:");
    for (const f of failed) console.log(`  ${f.id}: ${f.reason}`);
    process.exit(1);
  }
}

void main();
