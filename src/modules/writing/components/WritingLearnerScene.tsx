import type { RefObject } from "react";
import { ReviewBlockLabel } from "@/modules/learnerScene/ListenAndRepeatGame";
import { ArrowRight, Eraser, SkipForward, Sparkles } from "lucide-react";
import {
  EduCharacter,
  FeedbackLayer,
  LearnerScene,
  MinimalHUD,
  RewardEffects,
  WRITING_STUDIO,
  type SceneDefinition,
} from "@/modules/learnerScene";
import type { DialogueLine, EduBehaviorState } from "@/modules/edu/dialogue";
import { personalBubble, type EduPersonalMessages } from "@/modules/edu/personalization";
import type { WritingItem } from "../types";
import { eduStateForWriting, writingMessage, type WritingPresentationState } from "../presentation";
import {
  WritingCanvas,
  type WritingCanvasAttempt,
  type WritingCanvasHandle,
} from "./WritingCanvas";

export function WritingLearnerScene({
  item,
  completed,
  total,
  state,
  feedback,
  eduBehavior,
  teacherDialogue,
  busy,
  canvasRef,
  onAttempt,
  onTraceStart,
  onClear,
  onShowMe,
  onNext,
  onSkip = () => {},
  canNext = false,
  canSkip = false,
  onExit,
  scene = WRITING_STUDIO,
  personal,
  reviewLabel,
}: {
  item: WritingItem;
  completed: number;
  total: number;
  state: WritingPresentationState;
  feedback?: string | null;
  eduBehavior?: EduBehaviorState;
  teacherDialogue?: DialogueLine | null;
  busy: boolean;
  canvasRef: RefObject<WritingCanvasHandle | null>;
  onAttempt: (result: WritingCanvasAttempt) => void;
  onTraceStart: () => void;
  onClear: () => void;
  onShowMe: () => void;
  onNext: () => void;
  /** "Skip for now" after the third supported try (re-queues the item). */
  onSkip?: () => void;
  /** Next is drawn only after a success: it never skips an unlearned item. */
  canNext?: boolean;
  /** Skip for now is drawn only after the third supported try. */
  canSkip?: boolean;
  onExit: () => void;
  /** The screen's scene, e.g. with the learner's chosen background. */
  scene?: SceneDefinition;
  /** Bubble text for the learner's name moments; visual only. */
  personal?: EduPersonalMessages;
  /** "Quick review" when the lesson is revisiting an earlier item. */
  reviewLabel?: string | null;
}) {
  const succeeded = state === "success" || state === "complete";
  const demonstrating = state === "demonstration";
  const controlsDisabled = busy || state === "evaluating";
  const message =
    personalBubble(
      state === "intro" ? "intro" : state === "complete" ? "complete" : null,
      personal,
      feedback,
    ) ?? writingMessage(state, item.label, feedback);

  return (
    <LearnerScene
      scene={scene}
      activity="writing"
      label="Writing practice"
      hud={
        <MinimalHUD
          progress={{ completed, total }}
          currentDone={succeeded}
          label={`${item.kind === "letter" ? "Letter" : "Number"} tracing`}
          onBack={onExit}
        />
      }
      feedback={
        <FeedbackLayer
          message={message}
          announcement={
            message !== writingMessage(state, item.label, feedback)
              ? message
              : (teacherDialogue?.text ?? message)
          }
        />
      }
      character={<EduCharacter eduState={eduBehavior ?? eduStateForWriting(state)} />}
      object={
        <div className="writing-object">
          {reviewLabel ? <ReviewBlockLabel label={reviewLabel} /> : null}
          <section
            className="writing-board"
            data-writing-state={state}
            data-skill-id={item.skillId}
            aria-label={`Tracing board for ${item.label}`}
          >
            <div className="writing-board__target" aria-hidden="true">
              <small>{item.kind}</small>
              <strong>{item.label}</strong>
            </div>
            <WritingCanvas
              key={item.id}
              ref={canvasRef}
              item={item}
              disabled={controlsDisabled || demonstrating}
              onAttempt={onAttempt}
              onTraceStart={onTraceStart}
            />
            {state === "evaluating" && (
              <div className="writing-board__status" role="status">
                Checking…
              </div>
            )}
          </section>
          <RewardEffects
            burstKey={succeeded ? `${item.id}-${state}` : null}
            big={state === "complete"}
          />
        </div>
      }
      actions={
        <div className="writing-actions" aria-label="Writing controls">
          <button
            type="button"
            className="writing-action writing-action--secondary"
            onClick={onClear}
            disabled={controlsDisabled}
            aria-label="Clear"
          >
            <Eraser aria-hidden="true" />
            <span>Clear</span>
          </button>
          <button
            type="button"
            className="writing-action writing-action--primary"
            onClick={onShowMe}
            disabled={controlsDisabled || demonstrating}
            aria-label="Show me"
          >
            <Sparkles aria-hidden="true" />
            <span>{demonstrating ? "Watch…" : "Watch me"}</span>
          </button>
          {canSkip && (
            <button
              type="button"
              className="writing-action writing-action--secondary"
              onClick={onSkip}
              disabled={controlsDisabled}
              aria-label="Skip for now"
            >
              <SkipForward aria-hidden="true" />
              <span>Skip for now</span>
            </button>
          )}
          {canNext && (
            <button
              type="button"
              className="writing-action writing-action--secondary"
              onClick={onNext}
              aria-label="Next"
            >
              <ArrowRight aria-hidden="true" />
              <span>Next</span>
            </button>
          )}
        </div>
      }
    />
  );
}
