import { ArrowRight, Hand, Mic, SkipForward, Volume2 } from "lucide-react";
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
import { mathControlsFor } from "../actionTable";
import { ReviewBlockLabel } from "@/modules/learnerScene/ListenAndRepeatGame";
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
  onPractice,
  onPracticeChoose,
  onChoose,
  onNext,
  onSkip = () => {},
  onExit,
  scene = MATH_LAB,
  personal,
  offerPractice = false,
  practiceChoices,
  practiceDone = false,
  reviewLabel,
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
  /** Start tap practice (spoken items). */
  onPractice: () => void;
  /** A tap-practice choice was tapped (recorded as practice, not a pass). */
  onPracticeChoose: (choice: string) => void;
  onChoose: (choice: string) => void;
  onNext: () => void;
  /** "Skip for now", after the third supported try (re-queues the item). */
  onSkip?: () => void;
  onExit: () => void;
  /** The screen's scene, e.g. with the learner's chosen background. */
  scene?: SceneDefinition;
  /** Bubble text for the learner's name moments; visual only. */
  personal?: EduPersonalMessages;
  offerPractice?: boolean;
  practiceChoices?: readonly string[];
  practiceDone?: boolean;
  /** "Quick review" while the lesson is in its review block. */
  reviewLabel?: string | null;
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
  // Which controls exist and whether they are live comes from the action table;
  // the route's handlers gate on the same table.
  const controls = mathControlsFor(state, {
    busy,
    recording,
    voiceSupported,
    responseMode: item.responseMode,
    offerPractice,
    practiceChoices,
    practiceDone,
  });
  const control = (id: string) => controls.find((c) => c.id === id);
  const listen = control("listen");
  const yourTurn = control("yourTurn");
  const practice = control("practice");
  const practiceChoice = control("practiceChoice");
  const next = control("next");
  const choice = control("choice");
  const skip = control("skip");
  // Shown only when the action table draws them: Next after a success, Skip
  // for now after the third supported try.
  const afterTry = (
    <>
      {skip && (
        <button
          type="button"
          className="math-action math-action--secondary"
          onClick={onSkip}
          disabled={!skip.enabled}
          aria-label={skip.label}
        >
          <SkipForward aria-hidden="true" />
          <span>{skip.label}</span>
        </button>
      )}
      {next && (
        <button
          type="button"
          className="math-action math-action--secondary"
          onClick={onNext}
          disabled={!next.enabled}
          aria-label={next.label}
        >
          <ArrowRight aria-hidden="true" />
          <span>Next</span>
        </button>
      )}
    </>
  );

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
          {reviewLabel ? <ReviewBlockLabel label={reviewLabel} /> : null}
          <MathLearningObject item={item} state={state} />
          <RewardEffects
            burstKey={succeeded ? `${item.id}-${state}` : null}
            big={state === "complete"}
          />
        </div>
      }
      actions={
        practiceChoice ? (
          <div className="math-actions" aria-label="Number controls">
            <TapChoices
              choices={[...(practiceChoice.choices ?? [])]}
              disabled={!practiceChoice.enabled}
              state={state}
              onChoose={onPracticeChoose}
            />
            <button
              type="button"
              className="math-action math-action--secondary"
              onClick={onListen}
              disabled={!listen?.enabled}
              aria-label={listen?.label ?? "Listen"}
            >
              <Volume2 aria-hidden="true" />
              <span>Listen</span>
            </button>
          </div>
        ) : item.responseMode === "tap" ? (
          skip || next ? (
            <div className="math-actions" aria-label="Number controls">
              <TapChoices
                choices={item.choices ?? []}
                disabled={!(choice?.enabled ?? !busy)}
                selectedChoice={selectedChoice}
                state={state}
                onChoose={onChoose}
              />
              {afterTry}
            </div>
          ) : (
            <TapChoices
              choices={item.choices ?? []}
              disabled={!(choice?.enabled ?? !busy)}
              selectedChoice={selectedChoice}
              state={state}
              onChoose={onChoose}
            />
          )
        ) : (
          <div className="math-actions" aria-label="Number controls">
            <button
              type="button"
              className="math-action math-action--secondary"
              onClick={onListen}
              disabled={!listen?.enabled}
              aria-label={listen?.label ?? "Listen"}
            >
              <Volume2 aria-hidden="true" />
              <span>Listen</span>
            </button>
            {yourTurn ? (
              <button
                type="button"
                className="math-action math-action--primary"
                onClick={onYourTurn}
                disabled={!yourTurn.enabled}
                aria-label={yourTurn.label}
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
                onClick={onPractice}
                disabled={!practice?.enabled}
                aria-label={practice?.label}
              >
                <Hand aria-hidden="true" />
                <span>{practice?.label}</span>
              </button>
            )}
            {yourTurn && practice && (
              <button
                type="button"
                className="math-action math-action--secondary"
                onClick={onPractice}
                disabled={!practice.enabled}
                aria-label={practice.label}
              >
                <Hand aria-hidden="true" />
                <span>{practice.label}</span>
              </button>
            )}
            {afterTry}
          </div>
        )
      }
    />
  );
}
