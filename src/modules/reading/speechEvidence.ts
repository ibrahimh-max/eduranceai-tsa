// Reading-specific speech evaluation: turns a raw transcript into a
// match/no-match verdict against one ReadingItem. `withSpeechTimeout` used
// to live here too but was domain-agnostic — it moved to
// modules/voiceTutor/speechTimeout.ts as part of the Voice Tutor
// consolidation; this file keeps only the part that actually knows about
// ReadingItem.

import { matchTranscript } from "./matching";
import type { ReadingItem } from "./types";
export function evaluateSpeech(item: ReadingItem, transcript: unknown) {
  if (typeof transcript !== "string" || !/[\p{L}\p{N}]/u.test(transcript))
    return { kind: "technical_failure" as const, transcript: null };
  const match = matchTranscript(item, transcript.trim());
  return {
    kind: match === "no_match" ? ("incorrect" as const) : ("success" as const),
    match,
    transcript: transcript.trim(),
  };
}
