// A spoken clip of the learner's first name, made once and reused. The pure
// core of lib/nameClip.functions.ts: the store and the voice service are
// injected, so every step is testable without the network.
//
// Privacy: the child's first name is sent to the voice service (ElevenLabs)
// to make the clip. Nothing here ever logs a name or a key; failures are
// reported as a status only. See docs/LAUNCH_FIXES.md ("Edu says the name").

import { nameClipKey, spokenFormOfName } from "@/modules/edu/personalization/nameRespelling";

export type NameClipStatus = "stored" | "generated" | "unavailable" | "invalid" | "failed";

export interface NameClipResult {
  status: NameClipStatus;
  /** base64 MP3, when there is a clip. */
  audioBase64: string | null;
  mimeType: string | null;
}

export interface NameClipStore {
  get(key: string): Promise<string | null>;
  put(key: string, audioBase64: string): Promise<void>;
}

/** Turns text into MP3 bytes, or null when no voice service is configured. */
export type NameSynthesizer = (text: string) => Promise<Uint8Array>;

export interface NameClipDeps {
  store: NameClipStore;
  synthesize: NameSynthesizer | null;
}

const MP3 = "audio/mpeg";

/** Stored clip if there is one; otherwise make it with the voice service (when
 *  its key is set), store it, and return it. Never throws. */
export async function getNameClip(rawName: unknown, deps: NameClipDeps): Promise<NameClipResult> {
  const key = nameClipKey(rawName);
  const spoken = spokenFormOfName(rawName);
  if (!key || !spoken) return { status: "invalid", audioBase64: null, mimeType: null };
  try {
    const stored = await deps.store.get(key);
    if (stored) return { status: "stored", audioBase64: stored, mimeType: MP3 };
  } catch {
    /* a store that fails is treated as empty */
  }
  if (!deps.synthesize) return { status: "unavailable", audioBase64: null, mimeType: null };
  try {
    const bytes = await deps.synthesize(spoken);
    if (!bytes.length) return { status: "failed", audioBase64: null, mimeType: null };
    const audioBase64 = Buffer.from(bytes).toString("base64");
    await deps.store.put(key, audioBase64).catch(() => {});
    return { status: "generated", audioBase64, mimeType: MP3 };
  } catch {
    return { status: "failed", audioBase64: null, mimeType: null };
  }
}

/** A bounded in-memory store: reused for as long as the server instance lives.
 *  (A durable store needs a storage bucket; see the docs.) */
export function memoryNameClipStore(limit = 500): NameClipStore {
  const clips = new Map<string, string>();
  return {
    async get(key) {
      return clips.get(key) ?? null;
    },
    async put(key, audio) {
      clips.delete(key);
      clips.set(key, audio);
      while (clips.size > limit) clips.delete(clips.keys().next().value as string);
    },
  };
}

/** ElevenLabs text-to-speech with the same voice and settings as the
 *  prerecorded clips (scripts/generate-audio.ts). */
export function elevenLabsSynthesizer(
  apiKey: string,
  voiceId: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 8000,
): NameSynthesizer {
  return async (text) => {
    const res = await fetchImpl(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: "POST",
      headers: { "xi-api-key": apiKey, "Content-Type": "application/json", Accept: MP3 },
      body: JSON.stringify({
        text,
        model_id: "eleven_multilingual_v2",
        voice_settings: { stability: 0.5, similarity_boost: 0.75 },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`voice service ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  };
}

/** Accepts only a short string; anything else is "invalid". */
export function parseNameClipInput(data: unknown): { name: string } {
  const name =
    data && typeof data === "object" && typeof (data as { name?: unknown }).name === "string"
      ? (data as { name: string }).name.slice(0, 60)
      : "";
  return { name };
}
