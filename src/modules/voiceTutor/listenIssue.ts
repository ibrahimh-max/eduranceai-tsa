// Why a spoken attempt could not be scored, in the three ways a child (or the
// grown-up helping) can act on, plus the words Edu uses for each. Shared by
// Reading and Math so the same problem always sounds the same.
//
//   mic_blocked  the microphone is off, not allowed, missing or busy:
//                speaking louder will not help, a grown-up has to fix it.
//   not_heard    we got nothing usable: silence, too short, or an invented
//                filler ("Thank you.") on a weak recording.
//   technical    our side failed: network, server, provider.
//
// None of these is ever a wrong answer. A wrong answer ("heard but wrong") is
// the separate "incorrect" state with its own line (WRONG_ANSWER_COPY).

import type { VoiceFailureClass } from "./voiceErrors";
import { HEARD_THRESHOLDS } from "./heardCheck";

export type ListenIssue = "mic_blocked" | "not_heard" | "too_quiet" | "technical";

const MIC_BLOCKED: ReadonlySet<VoiceFailureClass> = new Set([
  "permission_denied",
  "permission_timeout",
  "insecure_context",
  "no_device",
  "device_busy",
  "recorder_unsupported",
]);
const NOT_HEARD: ReadonlySet<VoiceFailureClass> = new Set([
  "silence",
  "too_short",
  "no_speech",
  "not_heard",
]);

/** A failure class (from the recorder or the classifiers) as a listen issue. */
export function listenIssueFor(failure: VoiceFailureClass | null | undefined): ListenIssue {
  if (failure && MIC_BLOCKED.has(failure)) return "mic_blocked";
  if (failure === "too_quiet") return "too_quiet";
  if (failure && NOT_HEARD.has(failure)) return "not_heard";
  return "technical";
}

/**
 * A3: "not heard" from a recording that was itself very quiet (the
 * recorder's raw loudest frame below HEARD_THRESHOLDS.weakPeakRms, 0.02, e.g.
 * a soft voice at 0.008) is shown as "too quiet": the child is asked to speak
 * louder or come closer. Message routing only: no gain, no threshold
 * changes, nothing more is sent. A level the analyser did not measure
 * (null, or 0) changes nothing.
 */
export function quietAware(issue: ListenIssue, signalPeakRms: number | null | undefined): ListenIssue {
  return issue === "not_heard" &&
    typeof signalPeakRms === "number" &&
    Number.isFinite(signalPeakRms) &&
    signalPeakRms > 0 &&
    signalPeakRms < HEARD_THRESHOLDS.weakPeakRms
    ? "too_quiet"
    : issue;
}

/** The server function's errorCategory as a listen issue. */
export function listenIssueForTranscription(errorCategory: string | null | undefined): ListenIssue {
  // An empty transcript means the provider heard no words.
  if (
    errorCategory === "empty_transcript" ||
    errorCategory === "empty_audio" ||
    errorCategory === "no_speech_guard"
  ) {
    return "not_heard";
  }
  return "technical";
}

export interface IssueCopy {
  /** The short bubble on screen. */
  bubble: string;
  /** What Edu says. null = use the recorded technical_retry dialogue lines
   *  ("I didn't catch that. Let's try once more."), which fit "not heard". */
  spoken: string | null;
}

export const LISTEN_ISSUE_COPY: Readonly<Record<ListenIssue, IssueCopy>> = {
  mic_blocked: {
    bubble: "I can't hear the microphone.",
    spoken: "I can't hear the microphone. Ask a grown-up to help turn it on.",
  },
  not_heard: {
    bubble: "I didn't hear you. Say it a bit louder!",
    spoken: null,
  },
  too_quiet: {
    bubble: "Say it a bit louder, or come closer!",
    spoken: null,
  },
  technical: {
    bubble: "Oops! Let's try that again.",
    spoken: "Oops, something went wrong on my side. Let's try that again.",
  },
};

/** Heard, but not the answer. Encouraging, never "wrong". */
export const WRONG_ANSWER_COPY = "Good try! Listen, then say it again.";

/** Tap practice: offered after repeated "not heard"/technical problems, or at
 *  once when the microphone is blocked. It is practice, never a spoken pass:
 *  the attempt is recorded as unmeasured (no mastery effect). */
export const PRACTICE_COPY = {
  button: "Practice by tapping",
  prompt: "Practice time! Tap the right one.",
  wrongChoice: "Not that one. Have another look!",
  done: "Nice practice! Next time, let's say it out loud.",
} as const;

/** Spoken forms of a few choices around the answer, for tap practice:
 *  the answer plus up to two neighbours from the same pool, answer position
 *  varied by the answer itself so it is not always first. Deterministic. */
export function practiceChoices(answer: string, pool: readonly string[], count = 3): string[] {
  const unique = [...new Set(pool)];
  const index = unique.indexOf(answer);
  const others: string[] = [];
  for (let step = 1; others.length < count - 1 && step < unique.length; step++) {
    for (const i of [index + step, index - step]) {
      const v = unique[(i + unique.length) % unique.length];
      if (v !== undefined && v !== answer && !others.includes(v) && others.length < count - 1) {
        others.push(v);
      }
    }
  }
  const choices = [...others];
  const at = [...answer].reduce((n, ch) => n + ch.charCodeAt(0), 0) % (others.length + 1);
  choices.splice(at, 0, answer);
  return choices;
}
