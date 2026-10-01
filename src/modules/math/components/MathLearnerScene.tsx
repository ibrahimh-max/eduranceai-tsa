import { ArrowRight, Check, Mic, Volume2 } from "lucide-react";
import {
  EduCharacter,
  FeedbackLayer,
  LearnerScene,
  MATH_LAB,
  MinimalHUD,
  RewardEffects,
  type SceneDefinition,
} from "@/modules/learnerScene";
import type { DialogueLine, EduBehaviorState } from "@/modules/edu/dialogue";
import { personalBubble, type EduPersonalMessages } from "@/modules/edu/personalization";
import type { MathItem } from "../types";
import {
  eduStateForMath,
  mathPresentationMessage,
  type MathPresentationState,
} from "../presentation";
import { MathLearningObject } from "./MathLearningObject";
import { TapChoices } from "./TapChoices";

export function MathLearnerScene({
  item,
  completed,
  total,
  state,
  feedback,
  selectedChoice,
  busy,
  recording,
  voiceSupported,
  eduBehavior,
  teacherDialogue,
  onListen,
  onYourTurn,
  onManualContinue,
  onChoose,
  onNext,
  onExit,
  scene = MATH_LAB,
  personal,
}: {
  item: MathItem;
  completed: number;
  total: number;
  state: MathPresentationState;
  feedback?: string | null;
  selectedChoice?: string | null;
  busy: boolean;
  recording: boolean;
  voiceSupported: boolean;
  eduBehavior?: EduBehaviorState;
  teacherDialogue?: DialogueLine | null;
  onListen: () => void;
  onYourTurn: () => void;
  onManualContinue: () => void;
  onChoose: (choice: string) => void;
  onNext: () => void;
  onExit: () => void;
  /** The screen's scene, e.g. with the learner's chosen background. */
  scene?: SceneDefinition;
  /** Bubble text for the learner's name moments; visual only. */
  personal?: EduPersonalMessages;
}) {
  const defaultMessage = mathPresentationMessage(state, item, feedback);
  const message =
    personalBubble(
      state === "intro"
        ? "intro"
        : state === "complete" || state === "milestone"
          ? "complete"
          : null,
      personal,
      feedback,
    ) ?? defaultMessage;
  const succeeded = state === "success" || state === "milestone" || state === "complete";
  const checking = state === "evaluating";

  return (
    <LearnerScene
      scene={scene}
      activity="math"
      label="Number practice"
      hud={
        <MinimalHUD
          progress={{ completed, total }}
          currentDone={succeeded}
          label={item.kind === "count" ? "Counting" : "Number recognition"}
          onBack={onExit}
        />
      }
      feedback={
        <FeedbackLayer
          message={message}
          announcement={message !== defaultMessage ? message : (teacherDialogue?.text ?? message)}
        />
      }
      character={<EduCharacter eduState={eduBehavior ?? eduStateForMath(state)} />}
      object={
        <div className="math-object-wrap">
          <MathLearningObject item={item} state={state} />
          <RewardEffects
            burstKey={succeeded ? `${item.id}-${state}` : null}
            big={state === "complete"}
          />
        </div>
      }
      actions={
        item.responseMode === "tap" ? (
          <TapChoices
            choices={item.choices ?? []}
            disabled={busy}
            selectedChoice={selectedChoice}
            state={state}
            onChoose={onChoose}
          />
        ) : (
          <div className="math-actions" aria-label="Number controls">
            <button
              type="button"
              className="math-action math-action--secondary"
              onClick={onListen}
              disabled={busy || recording}
              aria-label="Listen"
            >
              <Volume2 aria-hidden="true" />
              <span>Listen</span>
            </button>
            {voiceSupported ? (
              <button
                type="button"
                className="math-action math-action--primary"
                onClick={onYourTurn}
                disabled={busy || recording}
                aria-label="Your turn"
              >
                {recording || checking ? (
                  <span className="ls-bars" data-label={checking ? "processing" : "listening"}>
                    <span />
                    <span />
                    <span />
                    <span />
                  </span>
                ) : (
                  <Mic aria-hidden="true" />
                )}
                <span>{recording ? "Listening…" : checking ? "Checking…" : "Your turn"}</span>
              </button>
            ) : (
              <button
                type="button"
                className="math-action math-action--primary"
                onClick={onManualContinue}
                disabled={busy}
                aria-label="Continue without speech check"
              >
                <Check aria-hidden="true" />
                <span>Continue</span>
              </button>
            )}
            <button
              type="button"
              className="math-action math-action--secondary"
              onClick={onNext}
              disabled={busy || recording}
              aria-label="Next"
            >
              <ArrowRight aria-hidden="true" />
              <span>Next</span>
            </button>
          </div>
        )
      }
    />
  );
}
