// The tap-response primitive — a small fixed set of tappable numeral
// choices, one correct answer. The one genuinely new interaction
// primitive this feature adds; every other Math interaction reuses
// useVoiceTutor() (see routes/math.tsx). A mis-tap is never framed as
// failure here — this component only renders the choices and reports the
// tap; the caller (routes/math.tsx) owns the neutral-failure/retry logic,
// same separation as ReadingCard never rendering a "wrong" state itself.

import type { MathPresentationState } from "../presentation";

export function TapChoices({
  choices,
  disabled,
  selectedChoice,
  state,
  onChoose,
}: {
  choices: string[];
  disabled: boolean;
  selectedChoice?: string | null;
  state?: MathPresentationState;
  onChoose: (choice: string) => void;
}) {
  return (
    <div className="math-choices" role="group" aria-label="Number choices">
      {choices.map((choice) => (
        <button
          key={choice}
          type="button"
          onClick={() => onChoose(choice)}
          disabled={disabled}
          aria-pressed={selectedChoice === choice}
          className="math-choice"
          data-selected={selectedChoice === choice || undefined}
          data-result={selectedChoice === choice ? state : undefined}
        >
          {choice}
        </button>
      ))}
    </div>
  );
}
