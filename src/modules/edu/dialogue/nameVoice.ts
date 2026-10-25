// Edu says the learner's name: "Welcome back," + the name + the rest of the
// greeting (the recorded line, played by the teacher controller after this).
//
// Where the name's sound comes from, in order:
//   1. a stored clip: this device's copy, or the server's stored one
//   2. a clip made by the voice service (when its key is set on the server)
//   3. the browser's speech voice (an en-IN voice when the device has one)
//   4. text only (the bubble already shows the name)
// The greeting is never held up more than NAME_CLIP_WAIT_MS waiting for 1-2:
// a clip that arrives later is kept for next time.

import type { NameClipResult } from "@/lib/nameClip/core";
import { nameClipKey, spokenFormOfName } from "@/modules/edu/personalization/nameRespelling";

export const NAME_CLIP_WAIT_MS = 1000;

export type NameVoiceSource = "stored" | "generated" | "browser" | "text";

/** The words before the name. "Welcome back," for a returning learner. */
export function namePrefix(returning: boolean): string {
  return returning ? "Welcome back," : "Hi,";
}
/** Manifest ids of the recorded prefixes (scripts/regenerate-clips makes them). */
export const NAME_PREFIX_CLIP = { returning: "phrase-welcome-back", new: "phrase-hi" } as const;

export interface NameVoiceDeps {
  fetchClip: (name: string) => Promise<NameClipResult>;
  /** Plays an audio URL to the end; false if it could not play. */
  playSrc: (src: string) => Promise<boolean>;
  /** Plays a recorded prefix clip; false when it isn't available. */
  playPrefix: (returning: boolean) => Promise<boolean>;
  /** The browser voice; false when the device has none. */
  speak: (text: string) => Promise<boolean>;
  cache: { get(key: string): string | null; set(key: string, audioBase64: string): void };
}

function settleWithin<T>(work: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    work.catch(() => null),
    new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

export async function sayLearnerName(
  rawName: string,
  returning: boolean,
  deps: NameVoiceDeps,
  waitMs = NAME_CLIP_WAIT_MS,
): Promise<NameVoiceSource> {
  const key = nameClipKey(rawName);
  const spoken = spokenFormOfName(rawName);
  if (!key || !spoken) return "text";
  const prefix = namePrefix(returning);

  let clip = deps.cache.get(key);
  let source: NameVoiceSource = "stored";
  if (!clip) {
    const request = deps.fetchClip(rawName).then((result) => {
      if (result.audioBase64) deps.cache.set(key, result.audioBase64);
      return result;
    });
    const result = await settleWithin(request, waitMs);
    if (result?.audioBase64) {
      clip = result.audioBase64;
      source = result.status === "generated" ? "generated" : "stored";
    }
  }

  if (clip) {
    if (!(await deps.playPrefix(returning))) await deps.speak(prefix);
    if (await deps.playSrc(`data:audio/mpeg;base64,${clip}`)) return source;
  }
  // No clip (or it would not play): the browser voice says the prefix and the
  // name together, so the greeting still reads in order.
  if (await deps.speak(`${prefix} ${spoken}`)) return "browser";
  return "text";
}

const CACHE_PREFIX = "edurance.nameClip.v1:";

/** This device's copy of name clips (localStorage; never sent anywhere). */
export const browserNameClipCache: NameVoiceDeps["cache"] = {
  get(key) {
    try {
      return typeof window !== "undefined" ? window.localStorage.getItem(CACHE_PREFIX + key) : null;
    } catch {
      return null;
    }
  },
  set(key, audio) {
    try {
      if (typeof window !== "undefined") window.localStorage.setItem(CACHE_PREFIX + key, audio);
    } catch {
      /* storage full or blocked: the clip is fetched again next time */
    }
  },
};
