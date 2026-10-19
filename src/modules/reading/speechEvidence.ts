// Reading-specific speech evaluation: turns a raw transcript into a
// match/no-match verdict against one ReadingItem. `withSpeechTimeout` used
// to live here too but was domain-agnostic — it moved to
// modules/voiceTutor/speechTimeout.ts as part of the Voice Tutor
// consolidation; this file keeps only the part that actually knows about
// ReadingItem.

import { matchTranscript } from "./matching";
import {
  assessHeard,
  detectEcho,
  echoBlocks,
  type HeardOptions,
  type HeardSignals,
} from "@/modules/voiceTutor/heardCheck";
import type { ReadingItem } from "./types";
/** `signals` (Whisper confidence, recording level and length) are only used
 *  to recognise an invented filler ("Thank you.") as not_heard -- never to
 *  mark an answer right or wrong. Without them the verdict is unchanged. */
export function evaluateSpeech(
  item: ReadingItem,
  transcript: unknown,
  signals?: HeardSignals,
  options: HeardOptions = {},
) {
  if (typeof transcript !== "string" || !/[\p{L}\p{N}]/u.test(transcript))
    return { kind: "technical_failure" as const, transcript: null };
  // An echo of the prompt (or of the hint we sent) is not the child's answer:
  // "not heard", never scored. Decided by shape, not confidence.
  const echo = detectEcho(transcript, options.hint);
  if (echo && echoBlocks(echo, matchTranscript(item, transcript.trim()) !== "no_match")) {
    return {
      kind: "not_heard" as const,
      transcript: transcript.trim(),
      reason: "hint_echo" as const,
      echo,
      filler: null,
      weakSignals: [],
    };
  }
  const heard = assessHeard(transcript, signals, options);
  if (!heard.heard) {
    // Not a wrong answer: we did not hear the child. Never scored.
    return {
      kind: "not_heard" as const,
      transcript: transcript.trim(),
      reason: heard.reason,
      filler: heard.filler,
      weakSignals: heard.weakSignals,
    };
  }
  const match = matchTranscript(item, transcript.trim());
  return {
    kind: match === "no_match" ? ("incorrect" as const) : ("success" as const),
    match,
    transcript: transcript.trim(),
  };
}
