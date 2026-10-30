// Listen-and-repeat: hear a word, say it back. The first reusable game built
// on LearnerScene, and a CONTROLLED component on purpose — it renders the
// phase its caller derives and reports every learner action back through
// callbacks. It never evaluates speech, records attempts, or advances the
// curriculum itself; routes/reading.tsx keeps doing all of that with its
// existing, tested logic. Nothing here is hardcoded to a word: pass any
// letter, word, or (later) sentence as `content`.

import { useEffect, useMemo } from "react";
import { eduArtworkSrc } from "@/components/eduArtwork";
import { eduStateForPhase, type EduState } from "@/modules/eduTutor";
import type { EduPersonalMessages } from "@/modules/edu/personalization";
import type { DialogueLine, EduBehaviorState } from "@/modules/edu/dialogue";
import { EduCharacter } from "./EduCharacter";
import { EDU_CUTOUTS } from "./eduCutouts";
import { FeedbackLayer } from "./FeedbackLayer";
import { illustrationSrc } from "./illustrations";
import { LearnerScene } from "./LearnerScene";
import { LearningObject } from "./LearningObject";
import { MinimalHUD } from "./MinimalHUD";
import { PrimaryInteractionArea } from "./PrimaryInteractionArea";
import { RewardEffects } from "./RewardEffects";
import { READING_ROOM } from "./scenes";
import { useSpokenHighlight, type TokenTiming } from "./tokens";
import {
  LISTEN_ISSUE_COPY,
  PRACTICE_COPY,
  WRONG_ANSWER_COPY,
} from "@/modules/voiceTutor/listenIssue";
import { LADDER_COPY } from "@/modules/lessonFlow/copy";
import type { LearnerPhase, LessonProgress, SceneDefinition } from "./types";

export interface LessonSummaryData {
  /** What the learner read in this lesson, in order. */
  items: string[];
  /** One plain-language line of overall progress, e.g. "12 of 26 letters". */
  overall?: string;
}

export interface ListenAndRepeatGameProps {
  /** What's on the board: a letter, a word, or later a sentence. */
  content: string;
  /** What the learner is expected to say (announced to screen readers). */
  expectedAnswer: string;
  skillId: string;
  /** Audio clip id for `content`, handed back to `onListen`. */
  audio: string;
  /** Illustration key, e.g. "cat" → public/illustrations/cat.webp if supplied. */
  illustration?: string;
  mascotPrompt?: string;
  /** "Quick review" while the lesson is in its review block, so going back
   *  over earlier items is never a silent jump backwards. */
  reviewLabel?: string | null;

  phase: LearnerPhase;
  /** Caller-supplied line for correct / technical-failure / remediation
   *  (e.g. a varied celebration), overriding the default copy. */
  feedbackText?: string | null;
  /** Semantic state supplied by the teacher controller. The static renderer
   * maps it to today's pose; a future renderer can consume it unchanged. */
  eduBehavior?: EduBehaviorState;
  teacherDialogue?: DialogueLine | null;
  /** True while `audio` is playing — drives the follow-along highlight. */
  audioPlaying: boolean;
  /** Per-token timing, once it exists. Without it the whole content is
   *  highlighted while audio plays; nothing is ever faked. */
  audioTimings?: TokenTiming[];
  progress: LessonProgress;
  summary?: LessonSummaryData;
  micSupported: boolean;
  offerPractice: boolean;
  /** The mic is recording or transcribing; replay is inert while true. */
  micBusy?: boolean;
  /** Tap practice: the choices on screen and whether the right one was tapped. */
  practiceChoices?: readonly string[];
  practiceDone?: boolean;
  scene?: SceneDefinition;
  /** Bubble text for the learner's name moments (greeting, milestone). Visual
   *  only — the teacher audio is unchanged. */
  personal?: EduPersonalMessages;

  onListen: (audio: string) => unknown;
  onAttempt: (attempt: { expectedAnswer: string; skillId: string }) => unknown;
  /** Continue after a measured success or the remediation fallback. */
  onContinue: () => unknown;
  /** Continue from the lesson-complete summary. */
  onComplete: () => unknown;
  onPractice: () => unknown;
  onChoose: (choice: string) => unknown;
  /** "Skip for now", after the third supported try (re-queues the item). */
  onSkip?: () => unknown;
  onExit: () => void;
}

function messageFor(
  phase: LearnerPhase,
  mascotPrompt: string,
  feedbackText: string | null | undefined,
  personal?: EduPersonalMessages,
): string | null {
  switch (phase) {
    case "intro":
      return personal?.greeting ?? mascotPrompt;
    case "listen":
      return "Listen carefully!";
    case "ready":
      // T4: a close try's "Very close! Say the whole letter: ..." line.
      return feedbackText ?? "Your turn!";
    case "listening":
      return null;
    case "processing":
      return null;
    case "correct":
      return null;
    case "incorrect":
      // Heard, but not the answer: encouraging, never "wrong". A targeted
      // hint (T5) or a close-try line (T4) replaces the generic line.
      return feedbackText ?? WRONG_ANSWER_COPY;
    case "technical-failure":
      // The caller's line says WHICH problem (microphone blocked / didn't hear
      // you / our side), each short and never framed as the child's mistake.
      return feedbackText ?? LISTEN_ISSUE_COPY.not_heard.bubble;
    case "remediation":
      return feedbackText ?? LADDER_COPY.demonstrating;
    case "later":
      return feedbackText ?? LADDER_COPY.later;
    case "practice":
      return feedbackText ?? PRACTICE_COPY.prompt;
    case "complete":
      return personal?.milestone ?? null;
  }
}

const ALL_EDU_STATES: EduState[] = [
  "talking",
  "idle",
  "pointing",
  "encouraging",
  "listening",
  "thinking",
  "celebrating",
  "helping",
];

/** Warm the remaining pose images in idle time so a phase change never waits
 *  on a download (the intro pose is preloaded by the route). */
function useWarmEduPoses() {
  useEffect(() => {
    if (typeof window === "undefined" || typeof Image === "undefined") return;
    const warm = () => {
      for (const state of ALL_EDU_STATES) {
        const img = new Image();
        img.decoding = "async";
        img.src = EDU_CUTOUTS[state] ?? eduArtworkSrc(state);
      }
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(warm, { timeout: 2500 });
      return () => window.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(warm, 800);
    return () => window.clearTimeout(id);
  }, []);
}

function LessonSummary({ summary }: { summary?: LessonSummaryData }) {
  const items = summary?.items ?? [];
  return (
    <div className="learning-object" data-layout="text-only" data-glow="true">
      <div className="learning-object__frame">
        <span className="learning-object__clip" style={{ left: "18%" }} aria-hidden="true" />
        <span className="learning-object__clip" style={{ right: "18%" }} aria-hidden="true" />
        <div className="learning-object__paper" style={{ alignContent: "center", gap: "4cqh" }}>
          <p className="font-semibold" style={{ fontSize: "min(11cqh, 8cqw)" }}>
            Lesson complete!
          </p>
          {items.length > 0 && (
            <ul className="flex flex-wrap justify-center gap-[2.5cqmin]" aria-label="You read">
              {items.map((item, i) => (
                <li
                  key={`${item}-${i}`}
                  className="rounded-[3cqmin] bg-white px-[3cqmin] py-[1cqmin] font-semibold shadow-sm"
                  style={{ fontSize: "min(9cqh, 6cqw)", boxShadow: "inset 0 -0.6cqmin 0 #f3d48a" }}
                >
                  {item}
                </li>
              ))}
            </ul>
          )}
          {summary?.overall && (
            <p className="font-medium" style={{ fontSize: "min(6.5cqh, 4.2cqw)" }}>
              {summary.overall}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** The "Quick review" badge over the board. Inline styles: this badge is the
 *  only place it appears, and styles.css is shared with every other screen. */
export function ReviewBlockLabel({ label }: { label: string }) {
  return (
    <p
      data-review-label={label}
      style={{
        margin: "0 auto 1cqh",
        padding: "0.4em 0.9em",
        borderRadius: "999px",
        background: "rgba(15, 118, 110, 0.12)",
        color: "#0f766e",
        font: "600 clamp(12px, 2.2cqh, 16px)/1.2 system-ui, sans-serif",
        letterSpacing: "0.02em",
        textAlign: "center",
        width: "fit-content",
      }}
    >
      {label}
    </p>
  );
}

export function ListenAndRepeatGame({
  content,
  expectedAnswer,
  skillId,
  audio,
  illustration,
  mascotPrompt = "Let's read this together!",
  reviewLabel,
  phase,
  feedbackText,
  eduBehavior,
  teacherDialogue,
  audioPlaying,
  audioTimings,
  progress,
  summary,
  micSupported,
  offerPractice,
  micBusy,
  practiceChoices,
  practiceDone,
  scene = READING_ROOM,
  personal,
  onListen,
  onAttempt,
  onContinue,
  onComplete,
  onPractice,
  onChoose,
  onSkip,
  onExit,
}: ListenAndRepeatGameProps) {
  useWarmEduPoses();
  const highlight = useSpokenHighlight(audioPlaying, audioTimings);
  const illustrationPath = useMemo(() => illustrationSrc(illustration), [illustration]);
  const complete = phase === "complete";
  const succeeded = phase === "correct";
  const visualMessage = messageFor(phase, mascotPrompt, feedbackText, personal);

  return (
    <LearnerScene
      scene={scene}
      label="Reading practice"
      hud={
        <MinimalHUD
          progress={complete ? { completed: progress.total, total: progress.total } : progress}
          currentDone={succeeded}
          onBack={onExit}
        />
      }
      feedback={
        <FeedbackLayer
          message={visualMessage}
          announcement={
            visualMessage && (personal?.greeting || personal?.milestone)
              ? visualMessage
              : (teacherDialogue?.text ?? visualMessage)
          }
        />
      }
      character={<EduCharacter eduState={eduBehavior ?? eduStateForPhase(phase)} />}
      object={
        <>
          {complete ? (
            <LessonSummary summary={summary} />
          ) : reviewLabel ? (
            <div data-skill-id={skillId} className="contents">
              <ReviewBlockLabel label={reviewLabel} />
              <LearningObject
                itemKey={`${skillId}:${content}`}
                content={content}
                illustrationSrc={illustrationPath}
                highlight={highlight}
                glow={succeeded}
              />
            </div>
          ) : (
            <div data-skill-id={skillId} className="contents">
              <LearningObject
                itemKey={`${skillId}:${content}`}
                content={content}
                illustrationSrc={illustrationPath}
                highlight={highlight}
                glow={succeeded}
              />
            </div>
          )}
          <RewardEffects
            burstKey={succeeded ? `${skillId}-correct` : complete ? "lesson-complete" : null}
            big={complete}
          />
          <p className="sr-only">Say: {expectedAnswer}</p>
        </>
      }
      actions={
        <PrimaryInteractionArea
          phase={phase}
          micSupported={micSupported}
          offerPractice={offerPractice}
          micBusy={micBusy}
          practiceChoices={practiceChoices}
          practiceDone={practiceDone}
          continueLabel={complete ? "Keep reading" : "Continue"}
          onListen={() => onListen(audio)}
          onAttempt={() => onAttempt({ expectedAnswer, skillId })}
          onContinue={complete ? onComplete : onContinue}
          onPractice={onPractice}
          onChoose={onChoose}
          onSkip={onSkip}
        />
      }
    />
  );
}
