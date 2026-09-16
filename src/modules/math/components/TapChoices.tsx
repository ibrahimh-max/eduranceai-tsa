// The tap-response primitive — a small fixed set of tappable numeral
// choices, one correct answer. The one genuinely new interaction
// primitive this feature adds; every other Math interaction reuses
// useVoiceTutor() (see routes/math.tsx). A mis-tap is never framed as
// failure here — this component only renders the choices and reports the
// tap; the caller (routes/math.tsx) owns the neutral-failure/retry logic,
// same separation as ReadingCard never rendering a "wrong" state itself.

export function TapChoices({
  choices,
  disabled,
  onChoose,
}: {
  choices: string[];
  disabled: boolean;
  onChoose: (choice: string) => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center justify-center gap-4"
      role="group"
      aria-label="Number choices"
    >
      {choices.map((choice) => (
        <button
          key={choice}
          type="button"
          onClick={() => onChoose(choice)}
          disabled={disabled}
          className="flex h-20 w-20 items-center justify-center rounded-3xl bg-white/80 font-display text-4xl font-extrabold text-foreground shadow-md transition-transform hover:scale-105 disabled:opacity-50 disabled:hover:scale-100 sm:h-24 sm:w-24 sm:text-5xl"
        >
          {choice}
        </button>
      ))}
    </div>
  );
}
