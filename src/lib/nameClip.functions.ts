// Server function: a spoken clip of the learner's first name (see
// lib/nameClip/core.ts). ELEVENLABS_API_KEY is read here, server-side only;
// without it the result is "unavailable" and the browser voice says the name.
// Names and keys are never logged.

import { createServerFn } from "@tanstack/react-start";
import {
  elevenLabsSynthesizer,
  getNameClip,
  memoryNameClipStore,
  parseNameClipInput,
  type NameClipResult,
} from "./nameClip/core";

const DEFAULT_VOICE_ID = "21m00Tcm4TlvDq8ikWAM"; // the voice of the prerecorded clips
const store = memoryNameClipStore();

export async function runNameClip(input: { name: string }): Promise<NameClipResult> {
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  return getNameClip(input.name, {
    store,
    synthesize: key
      ? elevenLabsSynthesizer(key, process.env.ELEVENLABS_VOICE_ID?.trim() || DEFAULT_VOICE_ID)
      : null,
  });
}

export const fetchNameClip = createServerFn({ method: "POST" })
  .validator((data: unknown) => parseNameClipInput(data))
  .handler(({ data }) => runNameClip(data));
