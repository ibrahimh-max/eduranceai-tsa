// Math-specific speech evaluation: turns a raw transcript into a
// match/no-match verdict against one MathItem. Same shape as
// modules/reading/speechEvidence.ts — content matching is domain-specific
// and stays in the domain module; voice I/O orchestration (recording,
// timeout racing, playback) is what modules/voiceTutor/ owns instead.

import { matchMathTranscript } from "./matching";
import type { MathItem } from "./types";

export function evaluateMathSpeech(item: MathItem, transcript: unknown) {
  if (typeof transcript !== "string" || !/[\p{L}\p{N}]/u.test(transcript))
    return { kind: "technical_failure" as const, transcript: null };
  const match = matchMathTranscript(item, transcript.trim());
  return {
    kind: match === "no_match" ? ("incorrect" as const) : ("success" as const),
    match,
    transcript: transcript.trim(),
  };
}
