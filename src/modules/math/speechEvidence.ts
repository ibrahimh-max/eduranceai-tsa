// Math-specific speech evaluation: turns a raw transcript into a
// match/no-match verdict against one MathItem. Same shape as
// modules/reading/speechEvidence.ts — content matching is domain-specific
// and stays in the domain module; voice I/O orchestration (recording,
// timeout racing, playback) is what modules/voiceTutor/ owns instead.

import { matchMathTranscript } from "./matching";
import { assessHeard, type HeardOptions, type HeardSignals } from "@/modules/voiceTutor/heardCheck";
import type { MathItem } from "./types";

/** `signals` (Whisper confidence, recording level and length) are only used
 *  to recognise an invented filler ("Thank you.") as not_heard -- never to
 *  mark an answer right or wrong. Without them the verdict is unchanged. */
export function evaluateMathSpeech(
  item: MathItem,
  transcript: unknown,
  signals?: HeardSignals,
  options: HeardOptions = {},
) {
  if (typeof transcript !== "string" || !/[\p{L}\p{N}]/u.test(transcript))
    return { kind: "technical_failure" as const, transcript: null };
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
  const match = matchMathTranscript(item, transcript.trim());
  return {
    kind: match === "no_match" ? ("incorrect" as const) : ("success" as const),
    match,
    transcript: transcript.trim(),
  };
}
