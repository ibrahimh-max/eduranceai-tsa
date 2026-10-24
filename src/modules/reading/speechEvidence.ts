// Reading-specific speech evaluation: turns a raw transcript into a
// match/no-match verdict against one ReadingItem. `withSpeechTimeout` used
// to live here too but was domain-agnostic — it moved to
// modules/voiceTutor/speechTimeout.ts as part of the Voice Tutor
// consolidation; this file keeps only the part that actually knows about
// ReadingItem.

import { matchTranscript } from "./matching";
import { vowelFamilyFor } from "./letterTries";
import {
  accentAliasFor,
  containsSpokenForm,
  experimentalAliasFor,
  isTooLongForOneAnswer,
} from "@/data/speech/spokenForms";
import {
  assessHeard,
  detectEcho,
  echoBlocks,
  normalizeForFiller,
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
  const forms = { repeats: options.acceptRepeats === true, sameLetter: options.sameLetterRepeats === true };
  const echo = detectEcho(transcript, options.hint);
  if (echo && echoBlocks(echo, matchTranscript(item, transcript.trim(), forms) !== "no_match")) {
    return {
      kind: "not_heard" as const,
      transcript: transcript.trim(),
      reason: "hint_echo" as const,
      echo,
      filler: null,
      weakSignals: [],
    };
  }
  // "you" is the letter U's name but also Whisper's favourite invention. With
  // acceptYouForU off (a configuration switch), it is never accepted as U:
  // the child is asked again ("not heard"), never marked wrong.
  if (
    options.acceptYouForU === false &&
    item.type === "letter" &&
    item.label.toUpperCase() === "U" &&
    /^you( you)*$/.test(normalizeForFiller(transcript))
  ) {
    return {
      kind: "not_heard" as const,
      transcript: transcript.trim(),
      reason: "you_for_u_off" as const,
      filler: "you",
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
  const match = matchTranscript(item, transcript.trim(), forms);
  // A1: an accent spelling of THIS letter's name ("hatch" for H), as the
  // whole answer. Recorded as accentAlias so telemetry can count it.
  const accentAlias =
    match === "no_match" && item.type === "letter" && options.accentAliases
      ? accentAliasFor(item.label, transcript)
      : null;
  if (accentAlias) {
    return { kind: "success" as const, match: "match" as const, transcript: transcript.trim(), accentAlias };
  }
  // G3: an experimental error-alias ("two" for O). Accepted only with the
  // switch on; either way it is reported, so telemetry shows how often it
  // would fire.
  const experimentalAlias =
    match === "no_match" && item.type === "letter" ? experimentalAliasFor(item.label, transcript) : null;
  if (experimentalAlias && options.experimentalAliases) {
    return {
      kind: "success" as const,
      match: "match" as const,
      transcript: transcript.trim(),
      experimentalAlias,
    };
  }
  // T4: only a bare vowel ("ee") for a letter whose name is consonant + that
  // vowel (G, T, V, ...): a dropped consonant onset, so "close", not wrong.
  // The very next try on the same item that is again that bare vowel is
  // accepted leniently (recorded as a close match, not a full one).
  const vowelFamily =
    match === "no_match" && item.type === "letter" && options.lenientVowelRetry
      ? vowelFamilyFor(item.label, transcript)
      : null;
  if (vowelFamily) {
    if (options.previousCloseFamily === vowelFamily) {
      return {
        kind: "success" as const,
        match: "close" as const,
        transcript: transcript.trim(),
        acceptedLenient: true as const,
        leniencyReason: "vowel_only_second_try" as const,
        vowelFamily,
      };
    }
    return { kind: "close" as const, transcript: transcript.trim(), vowelFamily };
  }
  // T3: more than 3 words on a single letter or number is someone else
  // talking (a background conversation), never an answer: not heard.
  if (
    match === "no_match" &&
    (item.type === "letter" || item.type === "number") &&
    isTooLongForOneAnswer(transcript)
  ) {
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
  if (
    match === "no_match" &&
    (item.type === "letter" || item.type === "number") &&
    containsSpokenForm(item.type, item.label, transcript)
  ) {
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
    experimentalAlias,
  };
}
