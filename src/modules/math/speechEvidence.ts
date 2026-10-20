// Math-specific speech evaluation: turns a raw transcript into a
// match/no-match verdict against one MathItem. Same shape as
// modules/reading/speechEvidence.ts — content matching is domain-specific
// and stays in the domain module; voice I/O orchestration (recording,
// timeout racing, playback) is what modules/voiceTutor/ owns instead.

import { matchMathTranscript } from "./matching";
import { containsSpokenForm, isTooLongForOneAnswer } from "@/data/speech/spokenForms";
import {
  assessHeard,
  detectEcho,
  echoBlocks,
  type HeardOptions,
  type HeardSignals,
} from "@/modules/voiceTutor/heardCheck";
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
  // An echo of the prompt (or of the hint we sent) is not the child's answer:
  // "not heard", never scored. Decided by shape, not confidence.
  const forms = { repeats: options.acceptRepeats === true };
  const echo = detectEcho(transcript, options.hint);
  if (
    echo &&
    echoBlocks(echo, matchMathTranscript(item, transcript.trim(), forms) !== "no_match")
  ) {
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
  const match = matchMathTranscript(item, transcript.trim(), forms);
  // T3: more than 3 words for one number is background speech: not heard.
  if (match === "no_match" && isTooLongForOneAnswer(transcript)) {
    return {
      kind: "not_heard" as const,
      transcript: transcript.trim(),
      reason: "too_many_words" as const,
      filler: null,
      weakSignals: [],
    };
  }
  // Whole-answer matching only. A longer transcript that merely CONTAINS the
  // answer ("A. Thank you.", "okay K", "B is for ball") is never accepted; it
  // is "not heard" (asked again) rather than wrong, because it is often
  // Whisper adding words to a real answer.
  if (match === "no_match" && containsSpokenForm("number", item.label, transcript)) {
    return {
      kind: "not_heard" as const,
      transcript: transcript.trim(),
      reason: "not_whole_answer" as const,
      filler: null,
      weakSignals: [],
    };
  }
  return {
    kind: match === "no_match" ? ("incorrect" as const) : ("success" as const),
    match,
    transcript: transcript.trim(),
  };
}
